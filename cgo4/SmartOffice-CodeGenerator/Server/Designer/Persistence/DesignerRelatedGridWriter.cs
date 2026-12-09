using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Repositories;

/// <summary>Resolves request-local popup references and validates placement relationships in the same save transaction.</summary>
internal static class DesignerRelatedGridWriter
{
    public static JsonElement Resolve(JsonElement settings, DesignerIdentityAllocator pages)
    {
        // Optional V2 references use the same request-local PageID allocator as legacy Add/Edit.
        var node = JsonNode.Parse(settings.GetRawText())!.AsObject();
        var changed = false;
        void ResolveId(JsonObject container, string key)
        {
            if (!container.ContainsKey(key)) return;
            if (container[key] is not JsonValue value || !value.TryGetValue<int>(out var id) || id == 0)
                throw new MetadataValidationException($"Invalid {key} identity.");
            try { container[key] = pages.Resolve(id); }
            catch (KeyNotFoundException) { throw new MetadataValidationException($"Unknown temporary {key} design."); }
            changed = true;
        }
        if (node.ContainsKey("ComponentName") || node.ContainsKey("OwningModulePageID"))
        {
            ResolveId(node, "OwningModulePageID");
            ResolveId(node, "AddEditDesignPageID");
        }
        if (node.ContainsKey("RelatedGrid"))
        {
            if (node["RelatedGrid"] is not JsonObject binding)
                throw new MetadataValidationException("Invalid related grid settings.");
            ResolveId(binding, "AddEditDesignPageID");
            ResolveId(binding, "ComponentDesignPageID");
        }
        return changed ? JsonSerializer.SerializeToElement(node) : settings;
    }

    private static int RequiredId(JsonElement binding, string key)
    {
        if (!binding.TryGetProperty(key, out var value) || value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out var id) || id <= 0)
            throw new MetadataValidationException($"Invalid related grid {key}.");
        return id;
    }

    private static bool Flag(JsonElement binding, string key)
    {
        if (!binding.TryGetProperty(key, out var value) || value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            throw new MetadataValidationException($"Invalid related grid {key}.");
        return value.GetBoolean();
    }

    public static async Task ValidateAsync(DesignerWriteContext db, DesignerDocument document)
    {
        var layouts = document.AppLayoutMappings.ToDictionary(row => row.LayoutID);
        foreach (var property in document.AppLayoutProperties)
        {
            var layout = layouts[property.LayoutID];
            var settings = property.Settings;
            if (settings.TryGetProperty("ComponentName", out _) || settings.TryGetProperty("OwningModulePageID", out _))
            {
                var moduleId = RequiredId(settings, "OwningModulePageID");
                if (layout.LayoutType != "Component" || layout.ParentLayoutID is not null || layout.PageID is null || moduleId == layout.PageID ||
                    !settings.TryGetProperty("DesignPurpose", out var purpose) || purpose.ValueKind != JsonValueKind.String || purpose.GetString() != "Custom" ||
                    !settings.TryGetProperty("ComponentName", out var name) || name.ValueKind != JsonValueKind.String ||
                    !Regex.IsMatch(name.GetString()!, @"\A[A-Z][A-Za-z0-9]{0,127}\z", RegexOptions.CultureInvariant) ||
                    Regex.IsMatch(name.GetString()!, @"\A(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant))
                    throw new MetadataValidationException("Invalid reusable SectionList root or component name.");
                if (settings.TryGetProperty("AddEditDesignPageID", out _)) _ = RequiredId(settings, "AddEditDesignPageID");
                var children = layouts.Values.Where(r => r.ParentLayoutID == layout.LayoutID).ToArray();
                if (children.Length != 1 || children[0].LayoutType != "Section" ||
                    layouts.Values.Any(r => r.ParentLayoutID == children[0].LayoutID) ||
                    document.AppLayoutProperties.Any(p => p.LayoutID == children[0].LayoutID && p.Settings.TryGetProperty("RelatedGrid", out _)))
                    throw new MetadataValidationException("Reusable SectionList requires one direct grid without host binding or controls.");
                var componentSection = document.AppSections.Single(s => s.SectionID == children[0].SectionID);
                var definitionPage = document.AppPages.Single(p => p.PageID == layout.PageID);
                SectionContextBinding[] contexts;
                try {
                    contexts = SectionContextBinding.Read(settings);
                    var dependencies = SectionDependency.Read(settings);
                    if(dependencies.Length>0)
                    {
                        if(!contexts.Any(c=>c.ValueSource=="ParentKey") || !settings.TryGetProperty("AddEditDesignPageID",out _)) throw new InvalidOperationException("Declared section requires Add/Edit and named contexts.");
                        var factory=dependencies.Single(d=>d.Role=="EmptyValues");
                        if(contexts.Any(c=>c.ValueSource=="ResolvedOwnerTypeId") != (factory.OwnerTypeColumnID is not null)) throw new InvalidOperationException("Declared context discriminator mismatch.");
                        if(await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns c JOIN dbo.AppTables t ON t.TableID=c.TableID WHERE c.TableID=@TableID AND c.ColumnID=@ColumnID AND c.ColumnID<>t.PrimaryKeyColumnId;",new {TableID=definitionPage.PrimaryTableID,ColumnID=factory.OwnerColumnID})!=1) throw new InvalidOperationException("Invalid declared owner column.");
                        if(factory.OwnerTypeColumnID is int typeId && await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE TableID=@TableID AND ColumnID=@ColumnID AND SqlDataType='int';",new {TableID=definitionPage.PrimaryTableID,ColumnID=typeId})!=1) throw new InvalidOperationException("Invalid declared owner type column.");
                    }
                }
                catch (InvalidOperationException e) { throw new MetadataValidationException(e.Message); }
                if (contexts.Length > 0 && !document.AppGrids.Any(g => g.GridID == componentSection.GridID && g.ExecutionMode == "Specialized"))
                    throw new MetadataValidationException("Named contexts require a specialized execution contract.");
                if (componentSection.SectionType != "Grid" || componentSection.GridID is null ||
                    !document.AppGrids.Any(g => g.GridID == componentSection.GridID && g.TableID == definitionPage.PrimaryTableID))
                    throw new MetadataValidationException("Reusable SectionList grid must match its primary table.");
            }
            if (!settings.TryGetProperty("RelatedGrid", out var binding)) continue;
            if (binding.ValueKind != JsonValueKind.Object || layout.LayoutType != "Section")
                throw new MetadataValidationException("Related grid settings belong to a section placement.");
            var section = document.AppSections.Single(s => s.SectionID == layout.SectionID);
            if (section.SectionType != "Grid" || section.GridID is null || layouts.Values.Any(r => r.ParentLayoutID == layout.LayoutID))
                throw new MetadataValidationException("Related grid requires a GridID and no form controls.");
            var grid = document.AppGrids.Single(g => g.GridID == section.GridID);
            var root = layout;
            while (root.ParentLayoutID is int parent) root = layouts[parent];
            var owner = document.AppPages.Single(p => p.PageID == root.PageID);
            if (binding.TryGetProperty("ComponentDesignPageID", out _) && RequiredId(binding, "ComponentDesignPageID") == owner.PageID)
                throw new MetadataValidationException("A SectionList cannot reference its host design.");
            var parentId = RequiredId(binding, "ParentColumnID");
            var relatedId = RequiredId(binding, "RelatedColumnID");
            if (relatedId == grid.RowIdColumnId) throw new MetadataValidationException($"{section.SectionTitle}: related owner cannot be the grid primary key.");
            if (binding.TryGetProperty("ParentDisplayColumnID", out var display) && display.ValueKind != JsonValueKind.Null)
            {
                var displayId = RequiredId(binding,"ParentDisplayColumnID");
                if (!binding.TryGetProperty("ComponentDesignPageID",out _) || await db.ScalarAsync<int>("""
                    SELECT COUNT(*) FROM dbo.AppColumns c WHERE c.TableID=@TableID AND c.ColumnID=@ColumnID
                    AND c.DataType='text' AND c.SqlDataType IN ('char','nchar','varchar','nvarchar')
                    AND ISNULL(c.SqlIsRowVersion,0)=0 AND ISNULL(c.ControlType,'') NOT IN ('MCB','MSL');
                    """,new {TableID=owner.PrimaryTableID,ColumnID=displayId})!=1)
                    throw new MetadataValidationException("Select a registered parent text display field on a linked SectionList.");
                var componentId=RequiredId(binding,"ComponentDesignPageID");
                if (await db.ScalarAsync<int>("""
                    SELECT COUNT(*) FROM dbo.AppLayoutMappings r JOIN dbo.AppLayoutProperties rp ON rp.LayoutID=r.LayoutID
                    WHERE r.PageID=@PageID AND r.ParentLayoutID IS NULL AND r.LayoutType='Component'
                    AND EXISTS (SELECT 1 FROM OPENJSON(rp.LayoutSettingsJson,'$.Dependencies') WITH (Role nvarchar(64) '$.Role') d WHERE d.Role='EmptyValues');
                    """,new {PageID=componentId})!=1)
                    throw new MetadataValidationException("Parent display field requires a declared SectionList owner contract.");
            }
            if (binding.TryGetProperty("ComponentDesignPageID", out _) && grid.ExecutionMode == "Standard" &&
                (!document.AppGridColumns.Any(c => c.GridID == grid.GridID && c.ColumnID == relatedId) ||
                 (binding.TryGetProperty("OwnerTypeBinding", out var ownerFilter) &&
                  !document.AppGridColumns.Any(c => c.GridID == grid.GridID && c.ColumnID == RequiredId(ownerFilter, "RelatedColumnID")))))
                throw new MetadataValidationException("Register the related filter columns in the GridID result set.");
            if (binding.TryGetProperty("EditorMode", out var editorMode) &&
                (editorMode.ValueKind != JsonValueKind.String || editorMode.GetString() is not ("popup" or "inline" or "inline-outside")))
                throw new MetadataValidationException("Invalid related grid editor mode.");
            if (binding.TryGetProperty("OwnerTypeBinding", out var genericType))
            {
                if (genericType.ValueKind != JsonValueKind.Object || !genericType.TryGetProperty("EntityTypeCode", out var entityCode) ||
                    entityCode.ValueKind != JsonValueKind.String || entityCode.GetString() is not string typeCode ||
                    string.IsNullOrWhiteSpace(typeCode) || typeCode != typeCode.Trim() || typeCode.Length > 30)
                    throw new MetadataValidationException("Select a valid entity type code.");
                var typeColumn = RequiredId(genericType, "RelatedColumnID");
                if (typeColumn == relatedId || typeColumn == grid.RowIdColumnId) throw new MetadataValidationException($"{section.SectionTitle}: owner and owner type must be distinct non-primary-key columns.");
                if (await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE TableID=@TableID AND ColumnID=@ColumnID AND SqlDataType='int';", new { grid.TableID, ColumnID = typeColumn }) != 1)
                    throw new MetadataValidationException($"{section.SectionTitle}: AppColumns TableID {grid.TableID}, ColumnID {typeColumn} requires registered SqlDataType=int.");
                if (await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.EntityTypes WHERE entityTypeCode=@Code AND isActive=1;", new { Code = typeCode }) != 1)
                    throw new MetadataValidationException($"{section.SectionTitle}: entity type {typeCode} is missing or inactive.");
            }
            var add = Flag(binding, "AllowAdd"); var edit = Flag(binding, "AllowEdit"); _ = Flag(binding, "AllowDelete");
            if (!Flag(binding, "RequireSavedParent") || !Flag(binding, "RefreshAfterSave") || !Flag(binding, "RefreshAfterDelete"))
                throw new MetadataValidationException("Related grid requires saved parent and refresh policies.");
            if (await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppTables WHERE TableID=@TableID AND PrimaryKeyColumnId=@ParentId;", new { TableID = owner.PrimaryTableID, ParentId = parentId }) != 1 ||
                await db.ScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppColumns WHERE TableID=@TableID AND ColumnID=@RelatedId;", new { grid.TableID, RelatedId = relatedId }) != 1)
                throw new MetadataValidationException("Invalid parent or related column reference.");
            var parentType = await db.ScalarAsync<string?>("SELECT SqlDataType FROM dbo.AppColumns WHERE TableID=@TableID AND ColumnID=@ColumnID;", new { TableID = owner.PrimaryTableID, ColumnID = parentId });
            var relatedType = await db.ScalarAsync<string?>("SELECT SqlDataType FROM dbo.AppColumns WHERE TableID=@TableID AND ColumnID=@ColumnID;", new { grid.TableID, ColumnID = relatedId });
            if (string.IsNullOrWhiteSpace(parentType) || string.IsNullOrWhiteSpace(relatedType))
                throw new MetadataValidationException($"{section.SectionTitle}: register AppColumns.SqlDataType for parent TableID {owner.PrimaryTableID}, ColumnID {parentId} and related TableID {grid.TableID}, ColumnID {relatedId} before saving.");
            if (!SectionOwnerBindingTypes.IsCompatible(parentType, relatedType, binding.TryGetProperty("OwnerTypeBinding", out _), grid.ExecutionMode == "Specialized"))
                throw new MetadataValidationException("Unsupported owner storage type combination.");
            if (add || edit || binding.TryGetProperty("AddEditDesignPageID", out _))
            {
                var target = RequiredId(binding, "AddEditDesignPageID");
                // All definitions and layouts have been written, but nothing committed yet.
                if (target == owner.PageID || await db.ScalarAsync<int>("""
                    SELECT COUNT(*) FROM dbo.AppPages p
                    JOIN dbo.AppLayoutMappings l ON l.PageID=p.PageID AND l.ParentLayoutID IS NULL AND l.LayoutType='Popup'
                    JOIN dbo.AppLayoutProperties lp ON lp.LayoutID=l.LayoutID
                    WHERE p.PageID=@Target AND p.PrimaryTableID=@TableID AND p.IsActive=1
                      AND JSON_VALUE(lp.LayoutSettingsJson,'$.DesignPurpose')='AddEdit';
                    """, new { Target = target, grid.TableID }) != 1)
                    throw new MetadataValidationException("Add/Edit popup is missing or incompatible with the related grid.");
            }
        }
    }

    public static async Task VerifyReferencesAsync(DesignerWriteContext db)
    {
        if (await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppLayoutProperties lp
            JOIN dbo.AppLayoutMappings r ON r.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID')) AND r.ParentLayoutID IS NULL AND r.LayoutType='Component'
            JOIN dbo.AppLayoutProperties rp ON rp.LayoutID=r.LayoutID
            CROSS APPLY OPENJSON(rp.LayoutSettingsJson,'$.Dependencies') WITH (Role nvarchar(64) '$.Role', OwnerColumnID int '$.OwnerColumnID', OwnerTypeColumnID int '$.OwnerTypeColumnID') d
            WHERE d.Role='EmptyValues' AND (ISNULL(d.OwnerColumnID,-1)<>ISNULL(TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.RelatedColumnID')),-1) OR ISNULL(d.OwnerTypeColumnID,-1)<>ISNULL(TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.RelatedColumnID')),-1));
            """) > 0) throw new MetadataValidationException("Declared owner column mismatch.");
        if (await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppLayoutProperties lp
            JOIN dbo.AppLayoutMappings l ON l.LayoutID=lp.LayoutID
            WHERE JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ParentDisplayColumnID') IS NOT NULL
            AND NOT EXISTS (
                SELECT 1 FROM dbo.AppLayoutMappings r JOIN dbo.AppLayoutProperties rp ON rp.LayoutID=r.LayoutID
                WHERE r.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID'))
                AND r.ParentLayoutID IS NULL AND r.LayoutType='Component'
                AND EXISTS (SELECT 1 FROM OPENJSON(rp.LayoutSettingsJson,'$.Dependencies') WITH (Role nvarchar(64) '$.Role') d WHERE d.Role='EmptyValues'));
            """) > 0) throw new MetadataValidationException("A saved parent display field requires its declared SectionList owner contract.");
        // Reject deletion or rebinding that would invalidate a saved host outside the edited scope.
        if (await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppLayoutProperties lp
            JOIN dbo.AppLayoutMappings l ON l.LayoutID=lp.LayoutID
            JOIN dbo.AppSections s ON s.SectionID=l.SectionID
            JOIN dbo.AppGrids g ON g.GridID=s.GridID
            WHERE JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AddEditDesignPageID') IS NOT NULL
            AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID') IS NULL
            AND NOT EXISTS (
                SELECT 1 FROM dbo.AppPages p
                JOIN dbo.AppLayoutMappings r ON r.PageID=p.PageID AND r.ParentLayoutID IS NULL AND r.LayoutType='Popup'
                JOIN dbo.AppLayoutProperties rp ON rp.LayoutID=r.LayoutID
                WHERE p.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AddEditDesignPageID'))
                  AND p.PrimaryTableID=g.TableID AND p.IsActive=1
                  AND JSON_VALUE(rp.LayoutSettingsJson,'$.DesignPurpose')='AddEdit');
            """) > 0) throw new MetadataValidationException("A saved Section Grid still references an incompatible or deleted popup.");

        // Validate definition ownership and canonical form even when a different page is saved.
        // The existing ownership rules for AppSections remain intact; links use independent PageIDs.
        if (await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppLayoutProperties lp
            JOIN dbo.AppLayoutMappings r ON r.LayoutID=lp.LayoutID
            WHERE JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName') IS NOT NULL
               OR JSON_VALUE(lp.LayoutSettingsJson,'$.OwningModulePageID') IS NOT NULL;
            """) > 0)
        {
            if (await db.ScalarAsync<int>("""
                SELECT COUNT(*) FROM dbo.AppLayoutProperties lp
                JOIN dbo.AppLayoutMappings r ON r.LayoutID=lp.LayoutID
                LEFT JOIN dbo.AppPages definition ON definition.PageID=r.PageID
                WHERE (JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName') IS NOT NULL
                    OR JSON_VALUE(lp.LayoutSettingsJson,'$.OwningModulePageID') IS NOT NULL)
                  AND NOT EXISTS (
                    SELECT 1 FROM dbo.AppPages owner
                    JOIN dbo.AppLayoutMappings ol ON ol.PageID=owner.PageID AND ol.ParentLayoutID IS NULL AND ol.LayoutType='Page'
                    WHERE owner.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.OwningModulePageID'))
                      AND r.LayoutType='Component' AND r.ParentLayoutID IS NULL
                      AND definition.IsActive=1 AND owner.IsActive=1 AND owner.PageID<>definition.PageID
                      AND owner.PrimaryTableID=definition.PrimaryTableID
                      AND JSON_VALUE(lp.LayoutSettingsJson,'$.DesignPurpose')='Custom'
                      AND JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName') IS NOT NULL
                      AND (SELECT COUNT(*) FROM dbo.AppLayoutMappings child WHERE child.ParentLayoutID=r.LayoutID)=1
                      AND EXISTS (SELECT 1 FROM dbo.AppLayoutMappings child
                        JOIN dbo.AppSections s ON s.SectionID=child.SectionID AND s.SectionType='Grid'
                        JOIN dbo.AppGrids g ON g.GridID=s.GridID AND g.TableID=definition.PrimaryTableID
                        WHERE child.ParentLayoutID=r.LayoutID AND child.LayoutType='Section'
                          AND NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings nested WHERE nested.ParentLayoutID=child.LayoutID))
                      AND (JSON_VALUE(lp.LayoutSettingsJson,'$.AddEditDesignPageID') IS NULL OR EXISTS (
                        SELECT 1 FROM dbo.AppPages form
                        JOIN dbo.AppLayoutMappings fl ON fl.PageID=form.PageID AND fl.ParentLayoutID IS NULL AND fl.LayoutType='Popup'
                        JOIN dbo.AppLayoutProperties fp ON fp.LayoutID=fl.LayoutID
                        WHERE form.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.AddEditDesignPageID'))
                          AND form.IsActive=1 AND form.PrimaryTableID=definition.PrimaryTableID
                          AND JSON_VALUE(fp.LayoutSettingsJson,'$.DesignPurpose')='AddEdit')));
                """) > 0) throw new MetadataValidationException("A reusable SectionList has an incompatible owner, grid or Add/Edit design.");
            if (await db.ScalarAsync<int>("""
                SELECT COUNT(*) FROM (
                    SELECT TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.OwningModulePageID')) AS OwnerID,
                           LOWER(JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName')) AS ComponentName
                    FROM dbo.AppLayoutProperties lp
                    JOIN dbo.AppLayoutMappings r ON r.LayoutID=lp.LayoutID AND r.LayoutType='Component' AND r.ParentLayoutID IS NULL
                    WHERE JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName') IS NOT NULL
                    GROUP BY TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.OwningModulePageID')),
                             LOWER(JSON_VALUE(lp.LayoutSettingsJson,'$.ComponentName'))
                    HAVING COUNT(*)>1
                ) duplicates;
                """) > 0) throw new MetadataValidationException("Duplicate SectionList component name in owning module.");
        }
        if (await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppLayoutProperties lp
            JOIN dbo.AppLayoutMappings r ON r.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID'))
                AND r.ParentLayoutID IS NULL AND r.LayoutType='Component'
            JOIN dbo.AppLayoutProperties rp ON rp.LayoutID=r.LayoutID
            CROSS APPLY OPENJSON(rp.LayoutSettingsJson,'$.ContextBindings') WITH (ValueSource nvarchar(64) '$.ValueSource') ctx
            WHERE ctx.ValueSource='ResolvedOwnerTypeId'
              AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.OwnerTypeBinding.RelatedColumnID') IS NULL;
            """) > 0) throw new MetadataValidationException("Named owner type context requires an owner type binding.");
        if (await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppLayoutProperties lp
            JOIN dbo.AppLayoutMappings l ON l.LayoutID=lp.LayoutID
            JOIN dbo.AppSections s ON s.SectionID=l.SectionID
            JOIN dbo.AppGrids g ON g.GridID=s.GridID
            WHERE JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID') IS NOT NULL
              AND NOT EXISTS (
                SELECT 1 FROM dbo.AppPages p
                JOIN dbo.AppLayoutMappings root ON root.PageID=p.PageID AND root.ParentLayoutID IS NULL AND root.LayoutType='Component'
                JOIN dbo.AppLayoutProperties rp ON rp.LayoutID=root.LayoutID
                JOIN dbo.AppLayoutMappings child ON child.ParentLayoutID=root.LayoutID AND child.LayoutType='Section'
                JOIN dbo.AppSections def ON def.SectionID=child.SectionID AND def.SectionType='Grid'
                WHERE p.PageID=TRY_CONVERT(int,JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.ComponentDesignPageID'))
                  AND p.IsActive=1 AND p.PrimaryTableID=g.TableID AND def.GridID=g.GridID
                  AND JSON_VALUE(rp.LayoutSettingsJson,'$.ComponentName') IS NOT NULL
                  AND JSON_VALUE(rp.LayoutSettingsJson,'$.OwningModulePageID') IS NOT NULL
                  AND ((JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AllowAdd') <> 'true' AND JSON_VALUE(lp.LayoutSettingsJson,'$.RelatedGrid.AllowEdit') <> 'true')
                       OR JSON_VALUE(rp.LayoutSettingsJson,'$.AddEditDesignPageID') IS NOT NULL));
            """) > 0) throw new MetadataValidationException("A saved Section Grid references an incompatible or deleted component.");

    }
}
