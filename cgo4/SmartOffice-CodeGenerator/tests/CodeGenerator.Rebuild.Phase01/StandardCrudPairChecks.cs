using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

// SCR-B02 native fixture entry point, prepared in B01. Only writes a new output
// directory. Existing target is read-only; no legacy renderer or business tests.
internal static class StandardCrudPairChecks
{
    internal static async Task RunAsync(string serverPath, string targetPath, string outputPath, bool includeState = false, bool contact = false, bool departmentOnly = false)
    {
        var server = Path.GetFullPath(serverPath);
        var generator = Directory.GetParent(server)!.FullName;
        var target = Path.GetFullPath(targetPath);
        var output = Path.GetFullPath(outputPath);
        if (!File.Exists(Path.Combine(server, "CodeGenerator.Api.csproj")) || !Directory.Exists(target))
            throw new ArgumentException("Supply the current generator Server and an existing read-only comparison target.");
        if (Directory.Exists(output) || File.Exists(output) || WorkspacePathValidator.IsWithin(output, generator) ||
            WorkspacePathValidator.IsWithin(output, target) || WorkspacePathValidator.IsWithin(generator, output) ||
            WorkspacePathValidator.IsWithin(target, output) ||
            string.Equals(output, generator, StringComparison.OrdinalIgnoreCase) || string.Equals(output, target, StringComparison.OrdinalIgnoreCase))
            throw new ArgumentException("Choose a new staging directory outside both source trees.");
        WorkspacePathValidator.CheckAncestors(output);
        using var host = new HostBuilder().UseContentRoot(server).Build();
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        { ["Workspaces:ApprovedRoots:0"] = Directory.GetParent(target)!.FullName }).Build();
        var paths = new WorkspacePathValidator(config, host.Services.GetRequiredService<IHostEnvironment>());
        var reader = new WorkspaceSourceReader(paths);
        var workspace = new WorkspaceContext(Guid.NewGuid().ToString("N"), 1, "Standard CRUD pilot", target, "Existing",
            WorkspaceTargetContract.BaseProject, "DefaultConnection", new(new(), new()));
        var engine = new ModuleCodeGenerator(server);
        var production = Directory.EnumerateFiles(Path.Combine(server,"CodeGeneration"),"*.cs",SearchOption.AllDirectories)
            .Concat(Directory.EnumerateFiles(Path.Combine(server,"Templates","StandardCrud"),"*.sbn",SearchOption.AllDirectories)).OrderBy(x=>x,StringComparer.Ordinal).ToArray();
        string[] HashSources() => production.Select(p=>WorkspaceSourceReader.Hash(File.ReadAllBytes(p))).ToArray();
        var before = HashSources();
        var expectedIds = TemplateCatalog.StandardCrud.Select(x=>x.Id).OrderBy(x=>x,StringComparer.Ordinal).ToArray();
        var allPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var blocked = false;
        var jsonOptions = new JsonSerializerOptions { WriteIndented = true };
        foreach (var fixture in contact ? new[] { "contact-native-fixture" } : departmentOnly ? new[] { "departments" } : includeState ? new[] { "departments", "countries", "states" } : new[] { "departments", "countries" })
        {
            var snapshot = JsonSerializer.Deserialize<AppGenerationSnapshot>(await File.ReadAllTextAsync(Path.Combine(generator,"tests","fixtures",contact ? "contact-v1" : "ar02-reverse",fixture+".json")))
                ?? throw new InvalidOperationException("Missing pilot metadata snapshot.");
            var page = snapshot.Layout.Document.AppPages.Single();
            if (snapshot.Layout.Document.Revisions.GetValueOrDefault(page.PageID.ToString(System.Globalization.CultureInfo.InvariantCulture)) != (contact ? "offline-basic-scaffold-not-db-revision" : "offline-reverse-fixture-not-db-revision"))
                throw new InvalidOperationException("Use only the saved-shaped offline pilot fixture.");
            if (contact)
            {
                var validator = new CodeGenerator.Api.Services.Designer.DesignerSchemaValidator();
                validator.Validate(snapshot.Layout.Document);
                var draft = JsonSerializer.Deserialize<CodeGenerator.Api.Models.Designer.DesignerDocument>(await File.ReadAllTextAsync(Path.Combine(generator,"tests","fixtures","contact-v1","contact-designer-draft.json")))
                    ?? throw new InvalidOperationException("Contact draft missing.");
                validator.Validate(draft);
            }
            var model = GenerationMetadataBuilder.Build(snapshot,page.PageID);
            if (departmentOnly)
            {
                Require(model.Fields.Length == 8, "All eight reviewed physical fields are registered in the offline pilot");
                var version = model.Fields.Single(f => f.SqlIsRowVersion == true);
                Require(version.WireName == "rowVersion" && version.CSharpType == "byte[]" && version.TypeScriptType == "string" && !version.FormCandidate && version.FormSchema is null,
                    "Version is a binary record field, not a form/create input");
                Require(model.Fields.Single(f => f.WireName == "category").Length == 30 && model.Fields.Single(f => f.WireName == "createdUtc").SqlScale == 3,
                    "Reviewed physical SQL facts");
            }
            if (contact)
            {
                var writable = model.Fields.Where(f=>f.FormCandidate).ToArray();
                var auditFields = model.Fields.Where(f=>f.AuditRole is not null).ToArray();
                Require(auditFields.Length == 4 && auditFields.All(f=>!f.FormCandidate && f.FormReadOnly) &&
                    auditFields.Select(f=>f.AuditRole).ToHashSet().SetEquals(new[] { "CreatedUtc", "CreatedByUserId", "ModifiedUtc", "ModifiedByUserId" }), "Explicit four audit roles, not writable");
                var auditColumn = snapshot.Layout.Columns.Single(c=>c.ColumnId==89008);
                var originalSettings = auditColumn.ValidationSettingsJson;
                var originalReadOnly = auditColumn.IsReadOnly;
                void Reject(Action action, string reason)
                {
                    try { action(); }
                    catch (InvalidOperationException ex) when (ex.Message.Contains("AuditRole", StringComparison.Ordinal)) { return; }
                    throw new InvalidOperationException("AuditRole negative test was not rejected: " + reason);
                }
                try
                {
                    auditColumn.ValidationSettingsJson = "{\"AuditRole\":\"Unknown\"}";
                    Reject(()=>GenerationMetadataBuilder.Build(snapshot,page.PageID), "unknown role");
                    auditColumn.ValidationSettingsJson = "{\"AuditRole\":\"CreatedUtc\",\"AuditRole\":\"CreatedUtc\"}";
                    Reject(()=>GenerationMetadataBuilder.Build(snapshot,page.PageID), "duplicate property");
                    auditColumn.ValidationSettingsJson = "{\"AuditRole\":\"CreatedUtc\",\"WritePolicy\":{}}";
                    Reject(()=>GenerationMetadataBuilder.Build(snapshot,page.PageID), "competing policy");
                    auditColumn.ValidationSettingsJson = originalSettings;
                    auditColumn.IsReadOnly = false;
                    Reject(()=>GenerationMetadataBuilder.Build(snapshot,page.PageID), "client-writable audit role");
                }
                finally { auditColumn.ValidationSettingsJson = originalSettings; auditColumn.IsReadOnly = originalReadOnly; }
                var modifiedColumn = snapshot.Layout.Columns.Single(c=>c.ColumnId==89010);
                var modifiedSettings = modifiedColumn.ValidationSettingsJson;
                var modifiedNullable = modifiedColumn.SqlIsNullable;
                try
                {
                    modifiedColumn.SqlIsNullable = false;
                    Reject(()=>GenerationMetadataBuilder.Build(snapshot,page.PageID), "modified role not nullable");
                    modifiedColumn.ValidationSettingsJson = originalSettings;
                    Reject(()=>GenerationMetadataBuilder.Build(snapshot,page.PageID), "duplicate role across columns");
                }
                finally { modifiedColumn.ValidationSettingsJson=modifiedSettings; modifiedColumn.SqlIsNullable=modifiedNullable; }
                Require(writable.Length==6 && writable.Select(f=>f.WireName).ToHashSet().SetEquals(new[] { "fullName", "email", "phone", "birthDate", "description", "isActive" }), "Contact exactly six editable fields");
                Require(model.Fields.Length==11 && !model.Fields.Any(f=>f.SqlIsRowVersion==true), "Contact audit and identity fields, RowVersion hold");
                Require(writable.Select(f=>f.FormSchema!.GetValueOrDefault("ControlType") as string).ToHashSet().SetEquals(new[] { "TXT", "EML", "TEL", "DAT", "TXA", "CHK" }), "Contact six distinct controls");
            }

            Require(!model.IndependentOnly && model.SectionPlans is not { Length: > 0 },"Standard CRUD only");
            var files = await engine.RenderAsync(model);
            VerifyRepositorySqlLocals(files.Single(f => f.TemplateId == "B05").Content, departmentOnly);
            if (departmentOnly)
            {
                string Artifact(string id) => files.Single(f => f.TemplateId == id).Content;
                Require(Artifact("R03").Contains("rowVersion: string") && Artifact("R03").Contains("isActive: true") && Artifact("R03").Contains("category: null") && Artifact("R03").Contains("cityName: null"), "Version wire and explicit create defaults");
                Require(Artifact("R09").Contains("context.expectedVersion") && Artifact("R09").Contains("rowVersion: revision"), "Captured edit revision used for sparse patch");
                Require(Artifact("B05").Contains("[RowVersion]") && Artifact("B07").Contains("ROW_VERSION_CONFLICT"), "Native repository and service version contract");
                Require(Artifact("B08").Contains("operations") && Artifact("B08").Contains("support") && Artifact("B08").Contains("management"), "Static category validation");
                Require(Artifact("R05").Contains("<BsPageColumn xl={6}>") && !Artifact("R05").Contains("<style>") && !Artifact("R05").Contains("cg-departments-"), "Department native half-width with no generated CSS or wrapper");
                Require(Artifact("R02").Contains("label: \"Department\"") && Artifact("R02").Contains("gridTitle: \"Departments\""), "Separate saved parent and page captions");
                // Same committed-shaped snapshot, only move two controls and add a right section.
                var doc = snapshot.Layout.Document;
                var left = doc.AppLayoutMappings.Single(x => x.LayoutType == "Section");
                var section = doc.AppSections.Single();
                const int rightId = 940001, rightSectionId = 110202;
                Require(!doc.AppLayoutMappings.Any(x=>x.LayoutID==rightId) && !doc.AppSections.Any(x=>x.SectionID==rightSectionId), "Unused fixture IDs");
                var move = new[] { 83807, 83805 };
                var two = doc with {
                    AppSections = doc.AppSections.Append(section with { SectionID=rightSectionId, SectionName="department-extra", SectionTitle="Additional details", SortOrder=2 }).ToArray(),
                    AppLayoutMappings = doc.AppLayoutMappings.Select(x => x.ColumnID is int cid && Array.IndexOf(move,cid) >= 0
                        ? x with { ParentLayoutID=rightId, RowNo=Array.IndexOf(move,cid)+1, PositionIndex=Array.IndexOf(move,cid)+1 } : x)
                        .Append(left with { LayoutID=rightId, SectionID=rightSectionId, ColumnNo=7, PositionIndex=2, ClientKey="department-comparison-right" }).ToArray(),
                    AppLayoutProperties = doc.AppLayoutProperties.Append(new(rightId, JsonSerializer.SerializeToElement(new { SectionColumns=6, AutoHeight=true }))).ToArray()
                };
                var twoModel = GenerationMetadataBuilder.Build(snapshot with { Layout = snapshot.Layout with { Document=two } }, page.PageID);
                var twoFiles = await engine.RenderAsync(twoModel);
                var twoForm = twoFiles.Single(x=>x.TemplateId=="R05").Content;
                Require(Regex.Matches(twoForm, @"<BsPageColumn xl=\{6\}>").Count==2 && !twoForm.Contains("<style>") && !twoForm.Contains("cg-departments-"), "Two native half-width sections, no custom CSS");
                Require(twoForm.Contains("appSectionId={110202}") && twoFiles.Single(x=>x.TemplateId=="R09").Content.Contains("department-extra"), "Right form and hook membership connected");
                var changedIds = twoFiles.Where(x=>x.Content!=Artifact(x.TemplateId)).Select(x=>x.TemplateId).ToHashSet();
                Require(changedIds.SetEquals(new[]{"R05","R09"}), "Layout-only move changes form and binding; all other artifacts unchanged");
                foreach (var item in twoFiles)
                {
                    var path = Path.Combine(output, "department-two-sections", item.RelativePath);
                    Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                    await File.WriteAllTextAsync(path, item.Content);
                }

            }
            Require(files.Count==23 && files.Select(f=>f.TemplateId).OrderBy(x=>x,StringComparer.Ordinal).SequenceEqual(expectedIds),"Complete standard artifact set");
            Require(files.All(f=>allPaths.Add(f.RelativePath)),"Unique output paths across pilot modules");
            Require(files.SequenceEqual(await engine.RenderAsync(model)),"Deterministic output");
            Require(!files.Single(f=>f.TemplateId=="B05").Content.Contains("Repository write preview blocked",StringComparison.Ordinal),"Writable scalar repository contract");
            foreach(var file in files.Where(f=>f.RelativePath.EndsWith(".cs",StringComparison.Ordinal)))
                Require(!CSharpSyntaxTree.ParseText(file.Content,new CSharpParseOptions(LanguageVersion.CSharp12)).GetDiagnostics().Any(d=>d.Severity==DiagnosticSeverity.Error),"C# syntax: "+file.RelativePath);
            var expectedFields = model.FormLayout.Sections.Where(s=>s.Visible).SelectMany(s=>s.Controls)
                .Select(c=>model.Fields.Single(f=>f.ColumnId==c.ColumnId)).Where(f=>f.VisibleFormControl).Select(f=>f.WireName).ToArray();
            var actualFields = Regex.Matches(files.Single(f=>f.TemplateId=="R05").Content,"fieldName=\\{\\\"([^\\\"]+)\\\"\\}").Select(m=>m.Groups[1].Value).ToArray();
            Require(expectedFields.SequenceEqual(actualFields),"Form controls match metadata order, not handwritten file");
            if (contact)
            {
                var form = files.Single(f=>f.TemplateId=="R05").Content;
                Require(form.Contains("<BsPageColumns layout=\"grid\" responsive=\"container\">") &&
                    form.Contains("<BsPageColumn span={12}>") && !form.Contains("-f29000") &&
                    !form.Contains("layoutId=") && !form.Contains("getSectionMetadata"), "AR03 Contact grouped control column and direct resource identity");
                var repo = files.Single(f=>f.TemplateId=="B05").Content;
                var readerSource = files.Single(f=>f.TemplateId=="B09").Content;
                var requestSource = files.Single(f=>f.TemplateId=="B03").Content;
                Require(repo.Contains("CONVERT(date, @v89005, 23)",StringComparison.Ordinal), "Date-only SQL conversion");
                Require(readerSource.Contains("PhoneNumberText.Normalize",StringComparison.Ordinal), "Phone normalization");
                Require(requestSource.Contains("[EmailAddress]",StringComparison.Ordinal), "Email validation");
                var auditSql = CSharpSyntaxTree.ParseText(repo).GetRoot().DescendantTokens()
                    .Where(t=>t.IsKind(SyntaxKind.StringLiteralToken) || t.IsKind(SyntaxKind.MultiLineRawStringLiteralToken))
                    .Select(t=>Regex.Replace(t.ValueText, @"\s+", " ")).ToArray();
                var insert = auditSql.Single(s=>s.StartsWith("INSERT ",StringComparison.Ordinal));
                var update = auditSql.Single(s=>s.StartsWith("UPDATE ",StringComparison.Ordinal));
                Require(insert.Contains("[CreatedUtc], [CreatedByUserId], [ModifiedUtc], [ModifiedByUserId]",StringComparison.Ordinal) &&
                    insert.EndsWith("SYSUTCDATETIME(), @AuditActorId, NULL, NULL)",StringComparison.Ordinal), "Create audit values and NULL modification fields");
                Require(update.Contains("[ModifiedUtc]=SYSUTCDATETIME(), [ModifiedByUserId]=@AuditActorId",StringComparison.Ordinal) &&
                    !update.Contains("[CreatedUtc]=",StringComparison.Ordinal) && !update.Contains("[CreatedByUserId]=",StringComparison.Ordinal), "Update preserves creation identity");
                Require(repo.Contains("AuthSession.TryRead(auditContext.HttpContext?.User",StringComparison.Ordinal) &&
                    repo.Contains("AUDIT_ACTOR_REQUIRED",StringComparison.Ordinal) && repo.Contains("AuditActorId = auditActorId",StringComparison.Ordinal), "Actor from authenticated session, never request values");
                Require(auditSql.Any(s=>s.Contains("CONVERT(nvarchar(48), [CreatedUtc], 126) + N'Z'",StringComparison.Ordinal)), "UTC audit wire projection");
                foreach (var f in model.Fields.Where(f=>f.AuditRole is not null))
                    Require(!requestSource.Contains(f.PropertyName,StringComparison.Ordinal) && !readerSource.Contains("\""+f.WireName+"\"",StringComparison.Ordinal), "Audit excluded from request and accepted fields");
                var renamed = model with { Fields=model.Fields.Select(f=>f.AuditRole=="CreatedUtc" ? f with { PropertyName="InitialTimestamp", WireName="initialTimestamp" } : f).ToArray() };
                var renamedRepo = (await engine.RenderAsync(renamed)).Single(f=>f.TemplateId=="B05").Content;
                Require(renamedRepo.Contains("[InitialTimestamp]",StringComparison.Ordinal) && !renamedRepo.Contains("[CreatedUtc]",StringComparison.Ordinal) && renamedRepo.Contains("SYSUTCDATETIME()",StringComparison.Ordinal), "Audit role independent of column name");
                foreach (var field in model.Fields.Where(f=>!f.FormCandidate))
                    Require(!repo.Contains("v"+field.ColumnId+" = values."+field.PropertyName,StringComparison.Ordinal), "Excluded technical field in write projection");
            }
            if (!contact)
            {
                var repo = files.Single(f=>f.TemplateId=="B05").Content;
                Require(!repo.Contains("auditContext",StringComparison.Ordinal) && !repo.Contains("@AuditActorId",StringComparison.Ordinal), "No implicit audit roles in prior modules");
            }
            var sql = CommittedMetadataSql.Build(snapshot,model);
            var shared = SharedRegistrationComposer.Compose(model,workspace,reader,files,server);
            var candidates = files.Concat(shared.Files).Append(sql).ToArray();
            var comparison = WorkspaceModelPreview.Compare(workspace,reader,candidates);
            var folder = Path.Combine(output,fixture);
            foreach(var file in candidates)
            {
                var path=Path.GetFullPath(Path.Combine(folder,file.RelativePath));
                Require(WorkspacePathValidator.IsWithin(path,folder),"Safe staging path");
                WorkspacePathValidator.CheckAncestors(path);
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                await File.WriteAllTextAsync(path,file.Content,new UTF8Encoding(false));
            }
            await File.WriteAllTextAsync(Path.Combine(folder,"generation-review.json"),JsonSerializer.Serialize(new
            {
                model.PageId, model.TableId, model.GridId, model.ModuleKey, ExpectedFields=expectedFields, ActualFields=actualFields,
                model.ReviewNotes, RegistrationDecisions=shared.Decisions,
                Files=comparison.Select(c=>new {c.TemplateId,c.RelativePath,c.Status,c.OriginalHash,c.GeneratedHash,
                    StagedSha256=WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(c.GeneratedContent))})
            },jsonOptions));
            blocked |= shared.Decisions.Any(d=>d.Status is "Blocked" or "Conflict");
            Require(before.SequenceEqual(HashSources()),"Generator and templates unchanged between modules");
            Console.WriteLine($"Native pilot generated {files.Count} individual artifacts + {shared.Files.Length} shared candidates + SQL01: {model.ModuleKey}");
        }
        Require(!blocked,"Read generation-review.json: existing registration conflicts/blockers need review. No Apply performed.");
        Console.WriteLine("PASS native Standard CRUD pair fixture; target semantic compile and live DB/Apply not executed.");
    }
    // Verify actual rendered C# structure and decoded SQL, not just template text.
    private static void VerifyRepositorySqlLocals(string source, bool departmentOnly)
    {
        var tree = CSharpSyntaxTree.ParseText(source, new CSharpParseOptions(LanguageVersion.CSharp12));
        Require(!tree.GetDiagnostics().Any(d => d.Severity == DiagnosticSeverity.Error), "Repository syntax");
        var methods = tree.GetRoot().DescendantNodes().OfType<MethodDeclarationSyntax>()
            .ToDictionary(m => m.Identifier.ValueText, StringComparer.Ordinal);
        string Sql(string method, string name)
        {
            var local = methods[method].DescendantNodes().OfType<LocalDeclarationStatementSyntax>()
                .Single(s => s.Declaration.Variables.Any(v => v.Identifier.ValueText == name));
            Require(local.Modifiers.Any(t => t.IsKind(SyntaxKind.ConstKeyword)), method + " local constant");
            var initializer = local.Declaration.Variables.Single(v => v.Identifier.ValueText == name).Initializer!.Value;
            Require(initializer is LiteralExpressionSyntax, method + " direct literal");
            return Regex.Replace(((LiteralExpressionSyntax)initializer).Token.ValueText, @"\s+", " ");
        }
        var select = Sql("GetAsync", "sql");
        var locked = Sql("GetForUpdateAsync", "sql");
        var insert = Sql("Save", "insertSql");
        var update = Sql("Save", "updateSql");
        var delete = Sql("DeleteAsync", "sql");
        Require(select.StartsWith("SELECT ") && locked.Replace(" WITH (UPDLOCK)", "", StringComparison.Ordinal) == select && locked.Contains(" WITH (UPDLOCK)"), "Independent read queries retain locking semantics");
        Require(insert.StartsWith("INSERT ") && insert.Contains(" OUTPUT ") && insert.Contains(" VALUES ") && update.StartsWith("UPDATE ") && update.Contains(" OUTPUT ") && update.Contains(" WHERE ") && delete.StartsWith("DELETE FROM "), "Independent write SQL operations");
        Require(methods["CreateAsync"].ToString().Contains("Save(null, values, ct)") && methods["PatchAsync"].ToString().Contains("Save(id, values, ct)"), "Shared Save routing");
        Require(methods["Save"].ToString().Contains("var sql = id.HasValue ? updateSql : insertSql;") && methods["Save"].ToString().Contains("QuerySingleAsync") && methods["Save"].ToString().Contains("(sql, args, ct)"), "One save executor, selects update only when ID supplied");
        Require(methods["GetAsync"].ToString().Contains("(sql, new { KeyValue = id }, ct)") && methods["GetForUpdateAsync"].ToString().Contains("(sql, new { KeyValue = id }, ct)") && methods["DeleteAsync"].ToString().Contains("(sql, new { KeyValue = id }, ct)"), "Local query executed with unchanged parameters");
        Require(!tree.GetRoot().DescendantNodes().OfType<FieldDeclarationSyntax>().Any(f => f.Declaration.Variables.Any(v => v.Identifier.ValueText is "Projection" or "Output")), "No shared generated projection constant");
        if (departmentOnly)
        {
            // Fixed fixture oracle: compare the decoded local SQL with the previous
            // compact SQL (only whitespace is permitted to differ).
            const string projection = "[Id], [Name], [Code], [CityName], [IsActive], CONVERT(nvarchar(48), [CreatedUtc], 126) AS [CreatedUtc], [Category], [RowVersion]";
            const string output = "INSERTED.[Id], INSERTED.[Name], INSERTED.[Code], INSERTED.[CityName], INSERTED.[IsActive], CONVERT(nvarchar(48), INSERTED.[CreatedUtc], 126) AS [CreatedUtc], INSERTED.[Category], INSERTED.[RowVersion]";
            Require(select == "SELECT " + projection + " FROM [dbo].[Department] WHERE [Id]=@KeyValue", "Department exact prior read projection");
            Require(locked == "SELECT " + projection + " FROM [dbo].[Department] WITH (UPDLOCK) WHERE [Id]=@KeyValue", "Department exact prior locked projection");
            Require(insert == "INSERT [dbo].[Department] ([Name], [Code], [CityName], [IsActive], [Category]) OUTPUT " + output + " VALUES (@v83802, @v83803, @v83804, @v83805, @v83807)", "Department exact prior insert");
            Require(update == "UPDATE [dbo].[Department] SET [Name]=@v83802, [Code]=@v83803, [CityName]=@v83804, [IsActive]=@v83805, [Category]=@v83807 OUTPUT " + output + " WHERE [Id]=@KeyValue", "Department exact prior update");
            Require(delete == "DELETE FROM [dbo].[Department] WHERE [Id]=@KeyValue", "Department exact prior delete");
            Require(methods["Save"].ToString().Contains("new { KeyValue = id, v83802 = values.Name, v83803 = values.Code, v83804 = values.CityName, v83805 = values.IsActive, v83807 = values.Category }"), "Department parameter binding");
        }
        if (methods.TryGetValue("ValidateReferencesAsync", out var policy))
        {
            var calls = policy.DescendantNodes().OfType<InvocationExpressionSyntax>().Where(i => i.Expression.ToString().StartsWith("db.ExecuteScalarAsync", StringComparison.Ordinal));
            foreach (var call in calls)
            {
                Require(call.ArgumentList.Arguments[0].Expression is IdentifierNameSyntax, "Policy uses named local SQL");
                var query = Sql("ValidateReferencesAsync", call.ArgumentList.Arguments[0].Expression.ToString());
                Require(query.StartsWith("SELECT CONVERT(bit, CASE WHEN EXISTS") && query.Contains("HOLDLOCK"), "Policy SQL/locks retained");
            }
        }
    }
    private static void Require(bool condition,string message)
    {
        if(!condition) throw new InvalidOperationException("Standard CRUD pilot: "+message);
    }
}
