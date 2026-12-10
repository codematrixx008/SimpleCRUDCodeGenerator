using CodeGenerator.Api.Designer.Metadata;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Services;
using Microsoft.CodeAnalysis.CSharp;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Deliberately independent of the old planner, resolver, target registry and baseline packs.
// Unsupported contracts fail explicitly rather than producing guessed source.
public static class GenerationMetadataBuilder
{
    public static GenerationMetadata Build(AppGenerationSnapshot snapshot, int pageId)
    {
        // Fail closed until the shared renderer, registration and ownership lifecycle are implemented.
        // A registered module must never be rendered by the legacy PageKey-derived CRUD path.
        var designs = (snapshot.LinkedDesigns ?? []).Append(new LinkedDesignSnapshot(pageId, snapshot.Layout, snapshot.Table))
            .Concat(snapshot.CommittedModuleMembers ?? []).GroupBy(d => d.PageId).Select(g => g.First()).OrderBy(d => d.PageId);
        var registered = new List<(ModuleContract Module, PagePresentation Page)>();
        foreach (var design in designs)
        {
            var page = design.Layout.Document.AppPages.Single();
            if (page.CrudModuleID is not int moduleId) continue;
            var identity = (snapshot.CrudModules ?? []).SingleOrDefault(m => m.CrudModuleID == moduleId)
                ?? throw Invalid($"Missing registered MPM module {moduleId} for PageID {page.PageID}.");
            var contract = ModuleContract.Build(identity, design.Table, design.Layout.Columns);
            registered.Add((contract, PagePresentation.Build(design.Layout, contract)));
        }
        if (registered.Count > 0)
        {
            var plan = ModuleGenerationPlan.Build(registered);
            throw Invalid($"MPM identity plan contains {plan.Modules.Length} module(s), {plan.Pages.Length} page(s) and {plan.Artifacts.Length} planned ordinary artifacts. Shared renderer/publication phases are pending; legacy generation is disabled for these bindings.");
        }
        return BuildProjectDesign(snapshot, pageId);
    }

    // The project orchestrator verifies the full registered membership and renders its CRUD separately.
    internal static GenerationMetadata BuildProjectDesign(AppGenerationSnapshot snapshot, int pageId)
    {
        var root = snapshot.Layout.Document.AppLayoutMappings.SingleOrDefault(p => p.PageID == pageId && p.ParentLayoutID is null);
        if (root?.LayoutType == "Component")
        {
            var definition = SectionGridMetadata.ReadDefinition(snapshot, pageId);
            var plan = BuildSectionPlan(snapshot, definition);
            return plan.OwnerModel with { PageId = pageId, Revision = definition.Revision, GridId = definition.GridId, IndependentOnly = true, RelatedSections = null, SectionPlans = CollectSectionPlans(snapshot, [], [plan]), ReviewNotes = plan.OwnerModel.ReviewNotes.Concat(plan.FormModel?.ReviewNotes ?? []).Distinct().ToArray() };
        }
        if (root?.LayoutType == "Popup")
        {
            var definitions=(snapshot.LinkedDesigns ?? []).Where(d=>SectionGridMetadata.LinksForm(d.Layout.Document,pageId)).Select(d=>SectionGridMetadata.ReadDefinition(snapshot,d.PageId)).OrderBy(d=>d.DesignPageId).ToArray();
            if(definitions.Select(d=>d.OwningModulePageId).Distinct().Count()>1)throw Invalid("Link the independent Add/Edit design to compatible SectionList definitions of one owning module before generation.");
            SectionGenerationPlan plan;
            if (definitions.Length > 0)
            {
                var chosen = definitions[0];
                // The same form artifact cannot have two different dependency/owner contracts.
                if (definitions.Skip(1).Any(d => !(d.Dependencies ?? []).SequenceEqual(chosen.Dependencies ?? [])))
                    throw Invalid("Independent Add/Edit is linked to incompatible declared dependency contracts.");
                plan=BuildSectionPlan(snapshot,chosen);
            }
            else
            {
                var owner=(snapshot.LinkedDesigns ?? []).SingleOrDefault(d=>d.Table.TableId==snapshot.Table.TableId && d.Layout.Document.AppLayoutMappings.Any(l=>l.PageID==d.PageId && l.ParentLayoutID is null && l.LayoutType=="Page"))
                    ?? throw Invalid("Independent Add/Edit requires an unambiguous owning Page.");
                var formDoc=snapshot.Layout.Document;
                var purpose=formDoc.AppLayoutProperties.SingleOrDefault(p=>p.LayoutID==root.LayoutID)?.Settings;
                if (purpose is not { ValueKind: JsonValueKind.Object } settings || !settings.TryGetProperty("DesignPurpose",out var value) || value.GetString()!="AddEdit") throw Invalid("Only independent Add/Edit Popup generation is supported.");
                // Authored forms require an explicitly linked definition, never infer a contract from grid identity.
                var ownerModel=BuildOwnerModel(snapshot,owner);
                var definition=new SectionGridDefinition(pageId,formDoc.Revisions[pageId.ToString(CultureInfo.InvariantCulture)],owner.PageId,ownerModel.ModuleKey,"",ownerModel.TableId,ownerModel.GridId,ownerModel.PrimaryKeyColumnId,pageId);
                plan=BuildFormPlan(snapshot,definition,ownerModel);
            }
            var form=plan.FormModel ?? throw Invalid("Saved Add/Edit design is required.");
            return plan.OwnerModel with {PageId=pageId,Revision=form.Revision,GridId=plan.Definition.GridId,IndependentOnly=true,IndependentFormOnly=true,RelatedSections=null,SectionPlans=CollectSectionPlans(snapshot, [], [plan]),ReviewNotes=plan.OwnerModel.ReviewNotes.Concat(form.ReviewNotes).Distinct().ToArray()};
        }
        if (root?.LayoutType != "Page" || snapshot.Layout.Document.AppPages.Single().CrudModuleID.HasValue)
            throw Invalid("Project: registered Main must use the shared module renderer; unsupported design root.");
        var model = BuildCore(snapshot, pageId);
        var plans = CollectSectionPlans(snapshot, model.RelatedSections ?? [], []);
        return plans.Length == 0 ? model : model with { SectionPlans = plans };
    }

    // One plan per independent design. Follow ordinary owner dependencies once, including cycles/back-links.
    private static SectionGenerationPlan[] CollectSectionPlans(AppGenerationSnapshot snapshot, SectionGridPlacement[] placements, SectionGenerationPlan[] initial)
    {
        var plans = initial.ToDictionary(p => p.Definition.DesignPageId);
        var pending = new Queue<SectionGridPlacement>(placements.Concat(initial.SelectMany(p=>p.OwnerModel.RelatedSections ?? [])));
        while (pending.TryDequeue(out var placement))
        {
            if (!plans.TryGetValue(placement.Definition.DesignPageId, out var plan))
            {
                plan = BuildSectionPlan(snapshot, placement.Definition);
                plans.Add(plan.Definition.DesignPageId, plan);
                foreach (var child in plan.OwnerModel.RelatedSections ?? []) pending.Enqueue(child);
            }
            if(placement.Definition.Dependencies is not {Length:>0}) SectionGridMetadata.ValidateStandardOwnerFields(placement, plan.OwnerModel, plan.FormModel);
        }
        return plans.Values.OrderBy(p=>p.Definition.DesignPageId).ToArray();
    }

    private static SectionGenerationPlan BuildSectionPlan(AppGenerationSnapshot snapshot, SectionGridDefinition definition)
    {
        var child = SectionGridMetadata.ResolveDesign(snapshot, definition.DesignPageId);
        var grid = child.Layout.Document.AppGrids.Single(g => g.GridID == definition.GridId);
        if(definition.Dependencies is {Length:>0})
        {
            var ownerDesign=SectionGridMetadata.ResolveDesign(snapshot,definition.OwningModulePageId);
            if (ownerDesign.Layout.Document.AppPages.Single().CrudModuleID is not null)
                throw Invalid("MPM: declared authored section dependencies require an explicitly reviewed authored owner contract, not generated shared CRUD.");
            return BuildFormPlan(snapshot,definition,BuildDeclaredOwnerModel(ownerDesign,definition));
        }
        if ((grid.ExecutionMode != "Standard" && definition.ContextBindings is not {Length:>0}) || !child.Table.IsStandardGridSource)
            throw Invalid("Specialized SectionGrid requires a declared compatible context/dependency contract; no Standard substitute.");
        var source = child.Layout.Document.AppGridSources.Where(s => s.GridID == grid.GridID).ToArray();
        if (source.Length != 1 || source[0].TableID != grid.TableID || source[0].ParentSourceId is not null || source[0].RelationId is not null)
            throw Invalid("SectionGrid requires an eligible single Standard root source.");
        var owner = SectionGridMetadata.ResolveDesign(snapshot, definition.OwningModulePageId);
        var ownerModel = BuildOwnerModel(snapshot,owner);
        return BuildFormPlan(snapshot,definition,ownerModel);
    }

    private static GenerationMetadata BuildOwnerModel(AppGenerationSnapshot snapshot, LinkedDesignSnapshot owner)
    {
        var ownerLinks = (snapshot.LinkedDesigns ?? []).Append(new LinkedDesignSnapshot(snapshot.Layout.Document.AppPages.Single().PageID,snapshot.Layout,snapshot.Table))
            .Where(d=>d.PageId!=owner.PageId).DistinctBy(d=>d.PageId).OrderBy(d=>d.PageId).ToArray();
        var ownerSnapshot = snapshot with { Layout = owner.Layout, Table = owner.Table, LinkedDesigns = ownerLinks };
        if (owner.Layout.Document.AppPages.Single().CrudModuleID is not int moduleId)
            return BuildCore(ownerSnapshot,owner.PageId);
        var identity = (snapshot.CrudModules ?? []).SingleOrDefault(m => m.CrudModuleID == moduleId)
            ?? throw Invalid("MPM: registered section owner missing from committed snapshot.");
        var contract = ModuleContract.Build(identity, owner.Table, owner.Layout.Columns);
        var page = BuildCore(ownerSnapshot, owner.PageId, contract);
        var shared = BuildSharedBackend(ownerSnapshot, moduleId);
        // Independent components bind the shared data contract, not the selected
        // owner's visible controls or Page-specific projectCreate/projectPatch hooks.
        return shared with { PageId = page.PageId, ParentTabId = page.ParentTabId, ListTabId = page.ListTabId,
            DetailTabId = page.DetailTabId, GridId = page.GridId, PageTitle = page.PageTitle, PageLabelKey = page.PageLabelKey,
            ParentTabTitle = page.ParentTabTitle, RelatedSections = page.RelatedSections, ReviewNotes = shared.ReviewNotes.Concat(page.ReviewNotes).Distinct().ToArray() };
    }

    // Existing protected child APIs are authored. Only UI metadata is normalized here; no ordinary CRUD model is emitted.
    private static GenerationMetadata BuildDeclaredOwnerModel(LinkedDesignSnapshot owner,SectionGridDefinition definition) => BuildExistingOwnerModel(owner,definition,Identifier(owner.Table.TableName));
    private static GenerationMetadata BuildExistingOwnerModel(LinkedDesignSnapshot owner,SectionGridDefinition definition,string entityName)
    {
        var doc = owner.Layout.Document;
        var page = doc.AppPages.Single();
        var notes = new SortedSet<string>(StringComparer.Ordinal);
        var fields = owner.Layout.Columns.Select(c => {
            var wire = Identifier(string.IsNullOrWhiteSpace(c.FieldName) ? char.ToLowerInvariant(c.ColumnName[0]) + c.ColumnName[1..] : c.FieldName);
            var auditRole = AuditRoleMetadata.Read(c);
            if (auditRole is not null && c.ColumnId == owner.Table.PrimaryKeyColumnId) throw Invalid("Primary key cannot have an AuditRole.");
            var editable = c.ColumnId!=owner.Table.PrimaryKeyColumnId && c.SqlIsIdentity!=true && c.SqlIsComputed!=true && c.SqlIsRowVersion!=true && c.IsHidden!=true && c.IncludedInForm!=false;
            // No owner schema is emitted for declared dependencies. Validate only the
            // controls selected by the independent form in BuildFormPlan below.
            IReadOnlyDictionary<string, object>? schema = null;
            var scalar = c.DataType == "boolean" ? ("bool", "boolean") : ("string", "string");
            return new GenerationField(c.ColumnId, Identifier(c.ColumnName), wire, c.DataType, scalar.Item1, scalar.Item2,
                editable && c.IsReadOnly != true && c.IsDisabled != true, c.IsRequired, c.Length, c.Precision,
                c.SqlDataType, c.SqlIsNullable, c.SqlIsIdentity, c.SqlDefaultExpression, c.SqlIsComputed, c.SqlComputedExpression, c.SqlIsRowVersion, c.SqlScale,
                null, schema, false, c.IsReadOnly == true, c.IsDisabled == true, c.ValueAdapterKey, AuditRole: auditRole);
        }).ToArray();
        var auditRoles = fields.Select(f => f.AuditRole).OfType<string>().ToArray();
        if (auditRoles.Distinct(StringComparer.Ordinal).Count() != auditRoles.Length) throw Invalid("Duplicate AuditRole in owning table.");
        var list = doc.AppTabs.ChildTabs.SingleOrDefault(t => t.TabType == "List");
        var detail = doc.AppTabs.ChildTabs.SingleOrDefault(t => t.TabType == "Detail");
        return new(owner.PageId, doc.Revisions[owner.PageId.ToString(CultureInfo.InvariantCulture)], owner.Table.TableId, owner.Table.PrimaryKeyColumnId,
            entityName, definition.ModuleKey, char.ToUpperInvariant(definition.ModuleKey[0]) + definition.ModuleKey[1..],
            doc.AppTabs.Tabs.FirstOrDefault()?.TabID ?? 0, list?.TabID ?? 0, detail?.TabID ?? 0, list?.GridID ?? definition.GridId,
            page.PageTitle, page.PageName, [], fields, notes.ToArray(), new FormLayoutMetadata(12, []), false, null, owner.Table.SoftDeleteColumnName, IndependentOnly:true);
    }

    private static SectionGenerationPlan BuildFormPlan(AppGenerationSnapshot snapshot, SectionGridDefinition definition, GenerationMetadata ownerModel)
    {
        // Render only the independent form's own selected controls. Existing ordinary CRUD remains the API contract.
        GenerationMetadata? formModel = null;
        string? formName = null;
        SectionPopupPresentation? popup = null;
        if (definition.AddEditDesignPageId is int formId)
        {
            var form = SectionGridMetadata.ResolveDesign(snapshot,formId);
            var doc = form.Layout.Document;
            var root = doc.AppLayoutMappings.Single(l => l.PageID == formId && l.ParentLayoutID is null && l.LayoutType == "Popup");
            popup = SectionPopupPresentation.Read(doc.AppLayoutProperties.SingleOrDefault(p=>p.LayoutID==root.LayoutID)?.Settings ?? default);
            var notes = new SortedSet<string>(StringComparer.Ordinal);
            var layout = FormLayoutMetadata.Build(doc,root.LayoutID,root.LayoutID,notes);
            var controls = layout.Sections.Where(s=>s.Visible).SelectMany(s=>s.Controls).ToArray();
            if (controls.Length == 0 || controls.Select(c=>c.ColumnId).Distinct().Count()!=controls.Length) throw Invalid("Add/Edit requires distinct registered form controls.");
            var fields = ownerModel.Fields.Select(f => {
                var placement = controls.SingleOrDefault(c=>c.ColumnId==f.ColumnId);
                if (placement is null) return f with { FormSchema=null, FormCandidate=false, VisibleFormControl=false, FormOrder=null };
                var column = form.Layout.Columns.Single(c=>c.ColumnId==f.ColumnId);
                var presentation = column.IsHidden != true && column.IncludedInForm != false &&
                    ((column.ControlType == "ROV" && (f.ColumnId == ownerModel.PrimaryKeyColumnId || f.FormReadOnly)) ||
                     (f.FormReadOnly && column.ControlType is ("DAT" or "TIM" or "DTM")));
                if (definition.Dependencies is {Length:>0} && !presentation &&
                    (column.IsHidden == true || column.IncludedInForm == false || f.ColumnId == ownerModel.PrimaryKeyColumnId ||
                     f.SqlIsIdentity == true || f.SqlIsComputed == true || f.SqlIsRowVersion == true))
                    throw Invalid("Add/Edit field is not supported by the owning module CRUD contract: " + f.WireName);
                if (definition.Dependencies is not {Length:>0} && f.FormSchema is null && !presentation) throw Invalid("Add/Edit field is not supported by the owning module CRUD contract: " + f.WireName);
                if (presentation && definition.Dependencies is {Length:>0} && f.ColumnId != ownerModel.PrimaryKeyColumnId)
                    throw Invalid("Declared form hook does not expose a persisted presentation field: " + f.WireName);
                var schema = FormSchemaMetadata.Build(column,f.WireName,notes,f.FormReadOnly || presentation,f.FormDisabled,placement.Label, schemaIsReused: definition.Dependencies is {Length:>0})
                    ?? throw Invalid("Unsupported Add/Edit field: " + f.WireName);
                return f with { FormSchema=schema, FormCandidate=f.FormCandidate && !presentation, FormReadOnly=f.FormReadOnly || presentation, VisibleFormControl=true, FormOrder=Array.IndexOf(controls,placement) };
            }).ToArray();
            if (controls.Any(c=>!fields.Any(f=>f.ColumnId==c.ColumnId))) throw Invalid("Add/Edit contains fields outside the owning module.");
            if (fields.Where(f=>f.FormSchema is not null).Any(f=>f.FormSchema!.GetValueOrDefault("OptionDependsOn") is JsonElement dep && dep.EnumerateObject().Any(p=>!fields.Any(x=>x.WireName==p.Value.GetString() && x.FormSchema is not null)))) throw Invalid("Add/Edit option dependencies must also be selected.");
            formName = SectionGridMetadata.FormName(doc.AppPages.Single().PageKey);
            formModel = ownerModel with { PageTitle=definition.Dependencies is {Length:>0} ? doc.AppPages.Single().PageTitle : ownerModel.PageTitle, PageId=formId, Revision=doc.Revisions[formId.ToString(CultureInfo.InvariantCulture)], FormLayout=layout, Fields=fields, ReviewNotes=notes.ToArray(), RelatedSections=null, SectionPlans=null };
        }
        return new(definition,ownerModel,formModel,formName,popup);
    }

    private static GenerationMetadata BuildCore(AppGenerationSnapshot snapshot, int pageId, ModuleContract? pageContract = null)
    {
        var doc = snapshot.Layout.Document;
        var table = snapshot.Table;
        if (doc.SchemaVersion != 3 || pageId <= 0 ||
            !doc.Revisions.TryGetValue(pageId.ToString(CultureInfo.InvariantCulture), out var revision) || string.IsNullOrWhiteSpace(revision))
            throw Invalid("A committed v3 page and revision are required.");
        var page = doc.AppPages.SingleOrDefault(p => p.PageID == pageId);
        if (page is null || !page.IsActive || page.PrimaryTableID != table.TableId ||
            !table.IsStandardGridSource)
            throw Invalid("Assign an active page to a registered Standard table.");
        var name = pageContract is null ? Identifier(table.TableName) : Identifier(char.ToUpperInvariant(page.PageKey[0]) + page.PageKey[1..]);
        var module = Identifier(pageContract?.Identity.ModuleKey ?? page.PageKey);
        var serverModule = char.ToUpperInvariant(module[0]) + module[1..];
        Identifier(serverModule);
        var root = doc.AppLayoutMappings.SingleOrDefault(p => p.PageID == pageId && p.LayoutType == "Page" && p.ParentLayoutID is null)
            ?? throw Invalid("Page root missing.");
        var rootSettings = doc.AppLayoutProperties.SingleOrDefault(p => p.LayoutID == root.LayoutID)?.Settings;
        if (rootSettings is { ValueKind: JsonValueKind.Object } rs && rs.TryGetProperty("DesignPurpose", out var purpose) &&
            purpose.ValueKind != JsonValueKind.Null && (purpose.ValueKind != JsonValueKind.String || purpose.GetString() is not (null or "" or "Main")))
            throw Invalid("Standard CRUD generation requires a Main Page.");
        var parent = doc.AppLayoutMappings.SingleOrDefault(p => p.ParentLayoutID == root.LayoutID && p.LayoutType == "Tab" && doc.AppTabs.Tabs.Any(t => t.TabID == p.TabID && t.IsActive))
            ?? throw Invalid($"Explicit Parent Tab required; no flat layout fallback. PageID={pageId}, TableID={table.TableId}. Review the saved hierarchy in Designer; legacy layout is not rewritten automatically.");
        var parentId = parent.TabID ?? throw Invalid("Parent Tab ID missing.");
        var properties = doc.AppLayoutProperties.SingleOrDefault(p => p.LayoutID == parent.LayoutID)?.Settings;
        if (properties is { ValueKind: JsonValueKind.Object } settings && settings.TryGetProperty("TableID", out var selected) && selected.ValueKind != JsonValueKind.Null &&
            (selected.ValueKind != JsonValueKind.Number || !selected.TryGetInt32(out var selectedTable) || selectedTable != table.TableId))
            throw Invalid("Parent Tab table differs from Page table.");
        var childMappings = doc.AppLayoutMappings.Where(p => p.ParentLayoutID == parent.LayoutID && p.LayoutType == "Tab").ToArray();
        var children = doc.AppTabs.ChildTabs.Where(t => childMappings.Any(p => p.TabID == t.TabID)).ToArray();
        if (children.Length != childMappings.Length || children.Any(t => !t.IsActive) || children.Count(t => t.TabType == "List") != 1 || children.Any(t => t.TabType is not ("List" or "Detail")))
            throw Invalid("One active List and one or more active Detail tabs are required.");
        var list = children.Single(t => t.TabType == "List");
        var navigationGrid = doc.AppGrids.SingleOrDefault(g => g.GridID == list.GridID);
        var detail = children.SingleOrDefault(t => t.TabType == "Detail" && t.TabID == navigationGrid?.OpenTabId)
            ?? throw Invalid("List grid must identify its active Detail navigation tab.");
        var additional = children.Where(t => t.TabType == "Detail" && t.TabID != detail.TabID).OrderBy(t => t.SortOrder).ThenBy(t => t.TabID).ToArray();
        if (additional.Any(t => t.GridID is not null || t.TabID <= parentId || t.TabID - (long)parentId >= 100))
            throw Invalid("Additional Detail tabs must use the parent's 100-ID block and contain section metadata, not a page GridID.");
        if (parentId < 1000 || parentId % 100 != 0 || list.TabID <= parentId || list.TabID - (long)parentId >= 100 || detail.TabID <= parentId || detail.TabID - (long)parentId >= 100)
            throw Invalid("Parent/List/Detail IDs must follow the host's 100-ID block contract.");
        var grid = doc.AppGrids.SingleOrDefault(g => g.GridID == list.GridID);
        if (grid is null || grid.ExecutionMode != "Standard" || grid.ExecutionRouteKey is not null || grid.TableID != table.TableId ||
            grid.RowIdColumnId != table.PrimaryKeyColumnId || grid.OpenTabId != detail.TabID || detail.GridID is not null)
            throw Invalid("Saved Standard List GridId, row key and Detail navigation must agree.");
        var sources = doc.AppGridSources.Where(g => g.GridID == grid.GridID).ToArray();
        if (sources.Length != 1 || sources[0].TableID != table.TableId || sources[0].ParentSourceId is not null || sources[0].RelationId is not null)
            throw Invalid("Phase 01 supports a single Standard grid source.");
        var detailLayout = childMappings.Single(p => p.TabID == detail.TabID);
        var listLayout = childMappings.Single(p => p.TabID == list.TabID);
        if (doc.AppLayoutMappings.Any(p => p.ParentLayoutID == listLayout.LayoutID)) throw Invalid("Standard List uses its page-level GridId.");
        var detailLayouts = childMappings.Where(p => children.Any(t => t.TabType == "Detail" && t.TabID == p.TabID)).ToArray();
        var sections = doc.AppLayoutMappings.Where(p => detailLayouts.Any(d => p.ParentLayoutID == d.LayoutID)).ToArray();
        var relatedPlacements = SectionGridMetadata.ReadPlacements(snapshot);
        if (relatedPlacements.Any(p=>!sections.Any(s=>s.LayoutID==p.LayoutId))) throw Invalid("SectionList placement must belong to an active Detail tab.");
        var additionalLayouts = detailLayouts.Where(l => l.TabID != detail.TabID).Select(l => l.LayoutID).ToHashSet();
        if (sections.Any(s => s.ParentLayoutID is int id && additionalLayouts.Contains(id) && !relatedPlacements.Any(r => r.LayoutId == s.LayoutID)))
            throw Invalid("Additional Detail tabs support validated reusable SectionList placements only; keep parent form fields in the List grid's Detail tab.");
        if (sections.Length == 0 || sections.Any(p => p.LayoutType != "Section" || !doc.AppSections.Any(s => s.SectionID == p.SectionID && (s.SectionType == "Form" && s.GridID is null || relatedPlacements.Any(r=>r.LayoutId==p.LayoutID && r.SectionId==s.SectionID)))))
            throw Invalid("Detail sections require regular Form metadata or a validated independent SectionList reference.");
        var controls = doc.AppLayoutMappings.Where(p => sections.Any(s => s.LayoutID == p.ParentLayoutID)).ToArray();
        if (controls.Length == 0 && relatedPlacements.Length == 0 || controls.Any(p => p.LayoutType != "Control" || p.ColumnID is null) || controls.Select(p => p.ColumnID).Distinct().Count() != controls.Length)
            throw Invalid("Use uniquely placed registered Detail controls.");
        // Stable section/control ordering follows the committed layout, not the physical column order.
        var orderedControls = sections.OrderBy(s => s.PositionIndex ?? int.MaxValue).ThenBy(s => s.RowNo ?? int.MaxValue).ThenBy(s => s.ColumnNo ?? int.MaxValue).ThenBy(s => s.LayoutID)
            .SelectMany(s => controls.Where(c => c.ParentLayoutID == s.LayoutID).OrderBy(c => c.PositionIndex ?? int.MaxValue).ThenBy(c => c.RowNo ?? int.MaxValue).ThenBy(c => c.ColumnNo ?? int.MaxValue).ThenBy(c => c.LayoutID)).ToArray();
        var columns = snapshot.Layout.Columns.Where(c => c.TableId == table.TableId).ToArray();
        if (columns.Select(c => c.ColumnId).Distinct().Count() != columns.Length || columns.Select(c => c.ColumnName).Distinct(StringComparer.OrdinalIgnoreCase).Count() != columns.Length)
            throw Invalid("Duplicate registered column identity.");
        if (controls.Any(p => !columns.Any(c => c.ColumnId == p.ColumnID)) ||
            doc.AppGridColumns.Count(c => c.GridID == grid.GridID) == 0 ||
            doc.AppGridColumns.Any(c => c.GridID == grid.GridID && !columns.Any(m => m.ColumnId == c.ColumnID)))
            throw Invalid("List and Detail must use registered columns of their assigned table.");
        var key = columns.SingleOrDefault(c => c.ColumnId == table.PrimaryKeyColumnId) ?? throw Invalid("Registered primary key missing.");
        if (key.DataType != "integer") throw Invalid("Phase 01 supports the registered integer key (INT default); other key contracts are deferred.");
        var notes = new SortedSet<string>(StringComparer.Ordinal);
        var formLayout = FormLayoutMetadata.Build(doc, root.LayoutID, detailLayout.LayoutID, notes, relatedPlacements);
        if (additional.Length > 0)
        {
            var allSections = formLayout.Sections.Select(s => s with { ChildTabId = detail.TabID }).ToList();
            foreach (var tab in additional)
            {
                var layout = childMappings.Single(p => p.TabID == tab.TabID);
                allSections.AddRange(FormLayoutMetadata.Build(doc, root.LayoutID, layout.LayoutID, notes, relatedPlacements).Sections.Select(s => s with { ChildTabId = tab.TabID }));
            }
            formLayout = formLayout with { Sections = allSections.ToArray() };
        }
        var visiblePlacements = formLayout.Sections.Where(s => s.Visible).SelectMany(s => s.Controls).ToDictionary(c => c.ColumnId);
        var fields = BuildNormalizedFields(snapshot, columns, key, pageContract?.Identity.GeneratedSymbol ?? name, table, notes, visiblePlacements,
            orderedControls.Select(c => c.ColumnID!.Value).ToArray(), pageContract?.Policy);
        PageModuleBinding? pageBinding = null;
        if (pageContract is not null)
        {
            // Backend normalization validates the complete reviewed contract. Presentation projects
            // only the visible supported controls; omitted fields remain in the entity data shape.
            fields = fields.Select(f =>
            {
                if (!f.VisibleFormControl) return f with { FormCandidate = false, FormSchema = null, FormOrder = null, WritePolicy = null };
                if (f.FormCandidate || f.FormSchema is null) return f;
                var schema = f.FormSchema.ToDictionary(p => p.Key, p => p.Value, StringComparer.Ordinal);
                schema["IsReadOnly"] = true; schema["IsRequired"] = false;
                return f with { FormReadOnly = true, FormSchema = schema, WritePolicy = null };
            }).ToArray();
            foreach (var field in fields.Where(f => f.FormSchema?.GetValueOrDefault("OptionDependsOn") is JsonElement))
                if (((JsonElement)field.FormSchema!["OptionDependsOn"]).EnumerateObject().Any(p => !fields.Any(f => f.FormSchema is not null && f.WireName == p.Value.GetString())))
                    throw Invalid($"MPM: Page {pageId} must include the registered option dependencies of {field.WireName}.");
            var canCreate = pageContract.Policy.RequiredInsertColumnIds.All(id => fields.Any(f => f.ColumnId == id && f.FormCandidate));
            pageBinding = new(pageContract.Identity.CrudModuleID, pageContract.Identity.GeneratedSymbol, page.PageKey,
                pageContract.Policy, canCreate);
        }
        return new(pageId, revision, table.TableId, table.PrimaryKeyColumnId, name, module, serverModule, parentId, list.TabID, detail.TabID, grid.GridID,
            string.IsNullOrWhiteSpace(page.PageTitle) ? page.PageName : page.PageTitle,
            page.PageName, doc.AppGridColumns.Where(c => c.GridID == grid.GridID && c.Searchable).OrderBy(c => c.ColumnOrder).Select(c => c.ColumnID).Distinct().ToArray(),
            fields, notes.ToArray(), formLayout, page.ShowInMenu, page.SortOrder, table.SoftDeleteColumnName, relatedPlacements.Length == 0 ? null : relatedPlacements,
            ParentTabTitle: doc.AppTabs.Tabs.Single(t => t.TabID == parentId).TabTitle,
            AdditionalDetailTabs: additional.Length == 0 ? null : additional.Select(t => new AdditionalDetailTab(t.TabID, t.TabName, t.TabTitle, t.IsVisible)).ToArray(), PageModule: pageBinding);
    }

    // Staged ordinary Page normalization. Related owner/section integration is a separate gate.
    internal static GenerationMetadata BuildModulePage(AppGenerationSnapshot snapshot, int pageId, int moduleId)
    {
        var identity = (snapshot.CrudModules ?? []).SingleOrDefault(m => m.CrudModuleID == moduleId)
            ?? throw Invalid("MPM: registered Page module is missing.");
        var contract = ModuleContract.Build(identity, snapshot.Table, snapshot.Layout.Columns);
        var presentation = PagePresentation.Build(snapshot.Layout, contract);
        if (presentation.PageID != pageId) throw Invalid("MPM: Page identity mismatch.");
        var model = BuildCore(snapshot, pageId, contract);
        var plans = CollectSectionPlans(snapshot, model.RelatedSections ?? [], []);
        return plans.Length == 0 ? model : model with { SectionPlans = plans };
    }

    // Canonical shared backend model: no PageKey, PageID, controls, layout, GridID, or TabID
    // participates in field eligibility or generated symbol selection. Only committed App metadata
    // and the explicitly reviewed module registry policy are inputs.
    internal static GenerationMetadata BuildSharedBackend(AppGenerationSnapshot snapshot, int moduleId)
    {
        var identity = (snapshot.CrudModules ?? []).SingleOrDefault(m => m.CrudModuleID == moduleId)
            ?? throw Invalid("MPM: registered CRUD module missing from committed snapshot.");
        var table = snapshot.Table;
        var columns = snapshot.Layout.Columns.Where(c => c.TableId == table.TableId).ToArray();
        var contract = ModuleContract.Build(identity, table, columns);
        var key = columns.Single(c => c.ColumnId == contract.PrimaryKeyColumnId);
        if (key.DataType != "integer") throw Invalid("MPM: registered INT key required.");
        var name = Identifier(identity.GeneratedSymbol);
        var module = Identifier(identity.ModuleKey);
        var serverModule = Identifier(char.ToUpperInvariant(module[0]) + module[1..]);
        var notes = new SortedSet<string>(StringComparer.Ordinal);
        var fields = BuildNormalizedFields(snapshot, columns, key, name, table, notes,
            new Dictionary<int, FormControlPlacement>(), [], contract.Policy);
        return new GenerationMetadata(0, contract.Fingerprint, table.TableId, key.ColumnId, name,
            module, serverModule, 0, 0, 0, 0, name, name, [], fields, notes.ToArray(), new FormLayoutMetadata(8, []),
            ShowInMenu: false, SoftDeleteColumnName: table.SoftDeleteColumnName,
            SqlTableName: Identifier(contract.PhysicalTableName), SharedWritePolicy: contract.Policy);
    }

    private static GenerationField[] BuildNormalizedFields(AppGenerationSnapshot snapshot, AppColumn[] columns,
        AppColumn key, string name, AppTable table, ISet<string> notes,
        IReadOnlyDictionary<int, FormControlPlacement> visiblePlacements, int[] orderedColumnIds, ModuleWritePolicy? sharedPolicy)
    {
        var fields = new List<GenerationField>();
        if (columns.Count(c => c.SqlIsIdentity == true) > 1 || columns.Count(c => c.SqlIsRowVersion == true) > 1)
            throw Invalid("At most one identity and one RowVersion column per table.");
        // Report all basic column contract failures together, rather than one failed generation per field.
        var columnErrors = new List<string>();
        foreach (var column in columns.OrderBy(c=>c.ColumnId))
        {
            try
            {
                SqlColumnMetadataRules.Validate(column,column.ColumnId==key.ColumnId);
                _ = ExactNumberMetadata.Resolve(column);
                if (string.IsNullOrWhiteSpace(column.ColumnName)) throw Invalid("Missing registered column name.");
                _ = StaticStringArrayMetadata.Resolve(column,string.IsNullOrWhiteSpace(column.FieldName) ? char.ToLowerInvariant(column.ColumnName[0])+column.ColumnName[1..] : column.FieldName);
            }
            catch (Exception ex) when (ex is InvalidOperationException or CodeGenerator.Api.Repositories.MetadataValidationException or JsonException)
            { columnErrors.Add($"TableID={column.TableId}, ColumnID={column.ColumnId}, {column.ColumnName}: {ex.Message}"); }
        }
        if(columnErrors.Count>0) throw Invalid("Column contract review required: " + string.Join(" | ",columnErrors));
        foreach (var column in columns.OrderBy(c => c.ColumnId))
        {
            var property = Identifier(column.ColumnName);
            if (property is "Equals" or "GetHashCode" or "ToString" or "PrintMembers" or "EqualityContract" or "Clone" or "Deconstruct" || property == name + "Dto" || property == name + "Write")
                throw Invalid($"Column {property} conflicts with a generated record member.");
            var wire = Identifier(string.IsNullOrWhiteSpace(column.FieldName) ? char.ToLowerInvariant(property[0]) + property[1..] : column.FieldName);
            var auditRole = AuditRoleMetadata.Read(column);
            var exactNumber = ExactNumberMetadata.Resolve(column);
            if (exactNumber is not null) notes.Add($"D057 Exact-number native acceptance pending: {property}");
            var stringArray = StaticStringArrayMetadata.Resolve(column, wire);
            if (stringArray is not null)
            {
                Identifier(stringArray.LogicalPropertyName);
                if (IsReservedDtoMember(stringArray.LogicalPropertyName, name)) throw Invalid("Logical array member collision: " + wire);
                notes.Add($"D053 Static JSON collection native compatibility/acceptance pending: {property}");
            }
            var writePolicy = FormSchemaMetadata.SupportsValidationSettings(column) ? WritePolicyMetadata.Resolve(column, snapshot) : null;
            var isKey = column.ColumnId == key.ColumnId;
            SqlColumnMetadataRules.Validate(column, isKey);
            if (isKey && auditRole is not null) throw Invalid("Primary key cannot have an AuditRole.");
            if (auditRole is not null && fields.Any(f => f.AuditRole == auditRole)) throw Invalid("Duplicate AuditRole: " + auditRole);
            var (cs, ts) = Scalar(column, exactNumber);
            if (isKey && cs != "int") throw Invalid("Phase 01 supports INT keys only; other key contracts are deferred.");
            var nullable = !isKey && column.SqlIsNullable != false;
            if (column.SqlIsNullable is null || column.SqlIsIdentity is null || column.SqlIsComputed is null ||
                column.SqlIsRowVersion is null || column.SqlDataType is null)
                notes.Add($"D016 Incomplete SQL properties: {property}; unknown non-key nullability stays nullable in preview.");
            if (column.SqlIsComputed == true && column.SqlComputedExpression is null)
                notes.Add($"D016 Missing computed expression: {property}");
            // UI eligibility is only a preview candidate, not database write authorization.
            var visible = visiblePlacements.TryGetValue(column.ColumnId, out var placement) && column.IsHidden != true && column.IncludedInForm != false;
            var readOnly = isKey || column.SqlIsIdentity == true || column.SqlIsComputed == true || column.SqlIsRowVersion == true ||
                column.IsReadOnly == true || column.ControlType == "ROV" || property.Equals(table.SoftDeleteColumnName, StringComparison.OrdinalIgnoreCase);
            var disabled = column.IsDisabled == true;
            var formCandidate = (sharedPolicy is null ? visible : sharedPolicy.CreateColumnIds.Contains(column.ColumnId) || sharedPolicy.UpdateColumnIds.Contains(column.ColumnId)) && !readOnly && !disabled;
            var contractWritable = formCandidate;
            if (formCandidate && (column.ChoiceGroupId is not null || column.SourceKey is not null) && writePolicy?.Parent is null && writePolicy?.Reference is null && writePolicy?.ChoiceGroupId is null && writePolicy?.DatabaseForeignKey != true) notes.Add($"D010 Dynamic option membership requires reviewed service validation: {property}");
            if (!isKey && !formCandidate && column.IsRequired == true) notes.Add($"D011 Required field not editable: {property}");
            // UI requiredness never determines SQL nullability. Unknown legacy facts remain reviewable.
            var formOrder = visible ? Array.IndexOf(orderedColumnIds, column.ColumnId) : (int?)null;
            var schema = visible || sharedPolicy is not null && formCandidate ? FormSchemaMetadata.Build(column, wire, notes, readOnly, disabled, placement?.Label) : null;
            var numericOptionAdapter = FormSchemaMetadata.SupportsNumericOptionAdapter(column);
            // A placeholder must never be bound or written. Unverified adapters are not safe scalar bindings.
            if (schema is not null && ((column.ValueAdapterKey is not null && !numericOptionAdapter) ||
                (column.DataType == "integer" && (column.SourceKey is not null || column.ChoiceGroupId is not null) && !numericOptionAdapter) ||
                column.FormatJson is not null || !FormSchemaMetadata.SupportsControlSettings(column) || !FormSchemaMetadata.SupportsValidationSettings(column)))
            {
                notes.Add($"D029 R09 {property}: unverified adapter/advanced settings; review before binding or writing.");
                schema = null;
            }
            formCandidate = formCandidate && schema is not null;
            if (sharedPolicy is not null && contractWritable && !formCandidate)
                throw Invalid($"MPM: reviewed writable column {column.ColumnId} lacks a supported scalar validation contract.");
            if (schema is not null && (FormSchemaMetadata.SupportsNullableBooleanRadio(column) || column.ControlType == "JSE" || (column.ControlType == "CMB" && column.Creatable == true && column.SourceKey is null && column.ChoiceGroupId is null && column.OptionsJson is null)))
                notes.Add($"D056 New generic control native acceptance pending: {property}");
            if (stringArray is not null && !formCandidate && sharedPolicy is null)
                throw Invalid($"{property}: static JSON collection requires a supported editable form placement.");
            if (formCandidate && (column.DataType is "date" or "time" or "datetime") &&
                !TemporalWriteMetadata.NativeAccepted(column.DataType, column.SqlDataType, column.ValueKind))
                notes.Add(TemporalWriteMetadata.Supports(column.DataType, column.SqlDataType, column.SqlScale, column.ValueKind)
                    ? $"D059 Temporal native acceptance pending: {property}"
                    : $"D034 Unsupported temporal storage/wire policy: {property}; generated rules reject non-null temporal writes.");
            if (schema is not null && (column.OptionColumnsJson is not null || column.OptionDependsOnJson is not null || column.ActionKey is not null || column.ChoiceGroupId is not null))
                notes.Add($"D060 Option binding native acceptance pending: {property}");
            if (formCandidate && column.DataType == "decimal" && (column.SqlDataType is not ("decimal" or "numeric") || column.Precision is not (>= 1 and <= 28) || column.SqlScale is null))
                notes.Add($"D035 Storage precision/scale or exact numeric policy needs review: {property}; no inferred SQL storage bounds.");
            if (formCandidate && column.SqlIsNullable is null) notes.Add($"D034 Unknown SQL nullability: {property}; generated rules reject null until explicitly registered.");
            if (sharedPolicy is null && formCandidate && column.SqlDefaultExpression is not null && (!FormInitialValues.TryLiteral(column.DataType, column.SqlDataType, column.SqlDefaultExpression, out _) || column.ControlType is "RTE" or "TEL" || column.ValueKind == "phone")) notes.Add($"D034 Server/default transformation policy requires review: {property}; omitted create value is rejected by the preview reader.");
            if (sharedPolicy is null && formCandidate && column.SqlDefaultExpression is not null && !FormInitialValues.TryLiteral(column.DataType, column.SqlDataType, column.SqlDefaultExpression, out _))
                notes.Add($"D030 R09 {property}: nonliteral or unverified SQL default omitted from initial state; server policy needs review.");
            if (wire == "recordVersion" && column.SqlIsRowVersion != true)
                throw Invalid("recordVersion is reserved by the framework revision adapter; review the registered wire name.");
            if (visible && schema is null) notes.Add($"D027 R05 {property}: unsupported control shown as review placeholder, not a fabricated binding.");
            if (formCandidate && (property is "IsObject" or "ExpectedRowVersion" or "StructureIssue" or "TokenErrors" || property == "Patch" + name + "Command" || property == "Create" + name + "Request"))
                throw Invalid($"{property}: generated request member collision; review the registered column name.");
            fields.Add(new(column.ColumnId, property, wire, column.DataType, cs + (nullable ? "?" : ""), (stringArray is null ? ts : "string[]") + (nullable || (schema is not null && numericOptionAdapter) ? " | null" : ""), formCandidate, column.IsRequired, column.Length, column.Precision,
                column.SqlDataType, column.SqlIsNullable, column.SqlIsIdentity, column.SqlDefaultExpression,
                column.SqlIsComputed, column.SqlComputedExpression, column.SqlIsRowVersion, column.SqlScale, formOrder, schema, visible, readOnly, disabled, schema is not null && numericOptionAdapter ? column.ValueAdapterKey : null, writePolicy, stringArray, exactNumber, auditRole));
        }
        foreach (var field in fields.Where(f => f.WritePolicy is not null))
        {
            if (!field.FormCandidate) throw Invalid("Write policy requires a writable field: " + field.PropertyName);
            if (field.WritePolicy!.Reference?.LocalColumnId is int localId && !fields.Any(f => f.ColumnId == localId && f.FormCandidate && f.SqlDataType == "int"))
                throw Invalid("Reference match requires a writable registered INT field.");
            if (field.WritePolicy.Reference is not null || field.WritePolicy.ChoiceGroupId is not null)
                notes.Add($"D061 Reference policy native acceptance pending: {field.PropertyName}");
            if (field.WritePolicy.DatabaseForeignKey)
                notes.Add($"D062 Existing database foreign-key contract requires native and isolated SQL acceptance: {field.PropertyName}");
            if (field.WritePolicy!.UniqueScopeColumnIds is not null && field.SqlIsNullable != false) throw Invalid("Unique value requires explicit NOT NULL storage.");
            foreach (var scopeId in field.WritePolicy.UniqueScopeColumnIds ?? [])
                if (!fields.Any(f => f.ColumnId == scopeId && f.FormCandidate && f.SqlIsNullable == false)) throw Invalid("Unique scope must reference a writable nonnullable registered field.");
        }
        // Dependencies are field identities, not SQL relationship declarations.
        var dependencyGraph = fields.Where(f => f.FormSchema?.GetValueOrDefault("OptionDependsOn") is JsonElement)
            .ToDictionary(f => f.WireName, f => ((JsonElement)f.FormSchema!["OptionDependsOn"]).EnumerateObject().Select(p => p.Value.GetString()!).ToArray(), StringComparer.Ordinal);
        foreach (var entry in dependencyGraph)
            foreach (var dependency in entry.Value)
                if (!fields.Any(f => f.WireName == dependency && f.FormSchema is not null)) throw Invalid($"{entry.Key}: option dependency must reference a visible supported field: {dependency}");
        bool HasCycle(string field, HashSet<string> path)
        {
            if (!path.Add(field)) return true;
            var cycle = dependencyGraph.TryGetValue(field, out var parents) && parents.Any(parent => HasCycle(parent, path));
            path.Remove(field);
            return cycle;
        }
        if (dependencyGraph.Keys.Any(field => HasCycle(field, new HashSet<string>(StringComparer.Ordinal)))) throw Invalid("Cyclic option field dependencies.");
        var dtoNames = fields.Select(f => f.PropertyName).Concat(fields.Where(f => f.StringArray is not null).Select(f => f.StringArray!.LogicalPropertyName)).ToArray();
        if (fields.Any(f => f.StringArray is not null) && dtoNames.Distinct(StringComparer.OrdinalIgnoreCase).Count() != dtoNames.Length)
            throw Invalid("Logical array member collides with an existing DTO property.");
        if (fields.Select(f => f.WireName).Distinct(StringComparer.OrdinalIgnoreCase).Count() != fields.Count)
            throw Invalid("Duplicate wire field.");
        if (sharedPolicy is not null)
        {
            // A DB-generated value cannot be prevalidated as a relationship or unique-scope input.
            // Require an explicit reviewed create value for every member of such a policy until a
            // separate post-default validation contract exists. Never skip the existing validation.
            foreach (var field in fields.Where(f => f.WritePolicy is { } p &&
                (p.Parent is not null || p.Reference is not null || p.ChoiceGroupId is not null || p.UniqueScopeColumnIds is not null)))
            {
                var required = new[] { field.ColumnId }.Concat(field.WritePolicy!.UniqueScopeColumnIds ?? []);
                if (field.WritePolicy.Reference?.LocalColumnId is int localId) required = required.Append(localId);
                if (required.Except(sharedPolicy.RequiredInsertColumnIds).Any())
                    throw Invalid($"MPM: reviewed insert values are required for reference/unique validation of {field.WireName}.");
            }
            if (fields.Any(f => f.PropertyName == "SpecifiedColumnIds" || f.RequestPropertyName == "SpecifiedColumnIds"))
                throw Invalid("MPM: SpecifiedColumnIds is reserved for internal request presence tracking.");
        }
        return fields.ToArray();
    }

    private static bool IsReservedDtoMember(string property, string entity) =>
        property is "Equals" or "GetHashCode" or "ToString" or "PrintMembers" or "EqualityContract" or "Clone" or "Deconstruct" or "IsObject" or "ExpectedRowVersion" or "StructureIssue" or "TokenErrors" ||
        property == entity + "Dto" || property == entity + "Write" || property == "Patch" + entity + "Command" || property == "Create" + entity + "Request";

    private static string Identifier(string value)
    {
        if (!Regex.IsMatch(value, "^[A-Za-z_][A-Za-z0-9_]*$", RegexOptions.CultureInvariant) ||
            SyntaxFacts.GetKeywordKind(value) != SyntaxKind.None || value is "__proto__" or "constructor" or "prototype")
            throw Invalid($"Unsupported code identifier: {value}");
        return value;
    }

    private static (string Cs, string Ts) Scalar(AppColumn column, ExactNumberMetadata? exactNumber)
    {
        if (column.SqlIsRowVersion == true) return ("byte[]", "string"); // JSON base64 wire representation.
        if (exactNumber is not null) return (exactNumber.Kind == "bigint" ? "long" : "decimal", "string");
        if (column.SqlDataType == "bigint") throw Invalid($"{column.ColumnName}: BIGINT wire contract deferred (D009).");
        if (column.SqlDataType == "smallint") return ("short", "number");
        if (column.SqlDataType == "tinyint") return ("byte", "number");
        if (column.SqlDataType == "real") return ("float", "number");
        return column.DataType switch
        {
        "text" => ("string", "string"),
        "integer" => ("int", "number"),
        "boolean" => ("bool", "boolean"),
        "decimal" => ("decimal", "number"),
        "float" => ("double", "number"),
        "date" or "time" or "datetime" => ("string", "string"),
        _ => throw Invalid($"{column.ColumnName}: unsupported AppColumns.DataType {column.DataType}; deferred (D009).")
        };
    }

    private static InvalidOperationException Invalid(string message) => new("CG_REBUILD_METADATA: " + message);
}
