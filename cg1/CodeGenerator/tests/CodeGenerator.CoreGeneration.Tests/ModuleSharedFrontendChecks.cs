using System.Text.Json;
using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;

// Actual renderer fixture, run natively when the SDK is available. It must never publish.
internal static class ModuleSharedFrontendChecks
{
    internal static async Task RunAsync(string root)
    {
        static void Require(bool value, string name) { if (!value) throw new InvalidOperationException(name); }
        var fixture = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/departments.json")))!;
        var identity = new ModuleIdentity(101, fixture.Table.TableId, "departmentVariant", "DepartmentVariant", false, true,
            JsonSerializer.Serialize(new ModuleWritePolicy(1, [83802,83803,83804,83805], [83802,83803,83805,83807], [83802,83803])), new byte[8]);
        var original = fixture.Layout.Document;
        LinkedDesignSnapshot Member(int offset)
        {
            var page = original.AppPages.Single();
            var pageId = page.PageID + offset * 100;
            var gridId = original.AppGrids.Single().GridID + offset;
            int? Tab(int? id) => id is null ? null : id.Value + offset * 100;
            int? Layout(int? id) => id is null ? null : id.Value + offset * 10000000;
            var doc = original with {
                Revisions = new Dictionary<string, string> { [pageId.ToString()] = "committed-fixture-" + offset },
                AppPages = [page with { PageID = pageId, PageKey = offset == 0 ? page.PageKey : "department" + (offset + 1), CrudModuleID = identity.CrudModuleID }],
                AppTabs = new(original.AppTabs.Tabs.Select(t => t with { TabID = Tab(t.TabID)!.Value, GridID = t.GridID is null ? null : gridId }).ToArray(),
                    original.AppTabs.ChildTabs.Select(t => t with { TabID = Tab(t.TabID)!.Value, GridID = t.GridID is null ? null : gridId }).ToArray()),
                AppLayoutMappings = original.AppLayoutMappings.Select(l => l with { LayoutID = Layout(l.LayoutID)!.Value, ParentLayoutID = Layout(l.ParentLayoutID), PageID = l.PageID is null ? null : pageId, TabID = Tab(l.TabID) }).ToArray(),
                AppLayoutProperties = original.AppLayoutProperties.Select(p => p with { LayoutID = Layout(p.LayoutID)!.Value }).ToArray(),
                AppGrids = original.AppGrids.Select(g => g with { GridID = gridId, OpenTabId = Tab(g.OpenTabId) }).ToArray(),
                AppGridColumns = original.AppGridColumns.Select(c => c with { GridID = gridId }).ToArray(),
                AppGridSources = original.AppGridSources.Select(s => s with { GridID = gridId }).ToArray(),
                ToolbarActions = original.ToolbarActions.Select(t => t with { ChildTabId = Tab(t.ChildTabId)!.Value }).ToArray()
            };
            return new(pageId, fixture.Layout with { Document = doc }, fixture.Table);
        }
        LinkedDesignSnapshot Omit(LinkedDesignSnapshot member, params int[] columns)
        {
            var document = member.Layout.Document;
            var removed = document.AppLayoutMappings.Where(l => l.ColumnID is int id && columns.Contains(id)).Select(l => l.LayoutID).ToHashSet();
            return member with { Layout = member.Layout with { Document = document with {
                AppLayoutMappings = document.AppLayoutMappings.Where(l => !removed.Contains(l.LayoutID)).ToArray(),
                AppLayoutProperties = document.AppLayoutProperties.Where(p => !removed.Contains(p.LayoutID)).ToArray()
            } } };
        }
        var members = new[] { Member(0), Omit(Member(1), 83805), Omit(Member(2), 83802, 83804) };
        var generator = new ModuleCodeGenerator(Path.Combine(root, "Server"));
        var snapshot = fixture with { Layout = members[0].Layout, CrudModules = [identity], CommittedModuleMembers = members };
        var files = (await generator.RenderSharedFrontendAsync(snapshot, identity.CrudModuleID)).ToArray();
        Require(files.Select(f => f.TemplateId).Order().SequenceEqual(new[] {"R03","R10","R11","R12","R14"}), "five shared data files; navigation belongs to the subsequent aggregate");
        Require(files.SequenceEqual(await generator.RenderSharedFrontendAsync(snapshot with { Layout = members[2].Layout, CommittedModuleMembers = members.Reverse().ToArray() }, identity.CrudModuleID)), "shared data output independent of selected member and input order");
        var model = files.Single(f => f.TemplateId == "R03").Content;
        Require(model.Contains("CreateRequest = Partial<Pick<DepartmentVariantEntity, \"name\" | \"code\" | \"cityName\" | \"isActive\">>") &&
            model.Contains("PatchRequest = Partial<Pick<DepartmentVariantEntity, \"name\" | \"code\" | \"isActive\" | \"category\">> & { rowVersion: string }"), "operation-specific request types");
        Require(model.Contains("return {  };"), "shared empty draft cannot seed Page defaults");
        var query = files.Single(f => f.TemplateId == "R12").Content;
        Require(query.Contains("const grids = [1011, 1012, 1013]") && query.Contains("[...grids, detail(id)]") && !query.Contains("APPLICATION_GRID_IDS"), "invalidate all committed sibling grids");
        Require(files.Single(f => f.TemplateId == "R10").Content.Contains("('/departmentVariant')"), "module route, not Page route");
        async Task Reject(AppGenerationSnapshot invalid)
        {
            try { await generator.RenderSharedFrontendAsync(invalid, identity.CrudModuleID); }
            catch (InvalidOperationException) { return; }
            throw new InvalidOperationException("Invalid membership was accepted.");
        }
        await Reject(snapshot with { CommittedModuleMembers = null });
        await Reject(snapshot with { CommittedModuleMembers = [members[1], members[2]] });
        await Reject(snapshot with { CommittedModuleMembers = [members[0], members[0]] });
        for (var count = 1; count <= members.Length; count++)
        {
            var subset = members.Take(count).ToArray();
            var staged = await generator.RenderOrdinaryModuleAsync(snapshot with { CommittedModuleMembers = subset }, identity.CrudModuleID);
            Require(staged.Plan.Artifacts.Select(a => a.ArtifactID).Distinct().Count() == staged.Files.Count && staged.Plan.Artifacts.Count(a => a.ArtifactID.StartsWith("fresh.module.101.")) == 15, "stable typed shared artifact identities");
            Require(staged.Files.Count == 15 + 8 * count && staged.Plan.Artifacts.Length == staged.Files.Count, "actual ordinary renderer file count");
            Require(staged.Files.All(f => f.RegisteredOwnership is not null && staged.Plan.Artifacts.Any(a => a.RelativePath == f.RelativePath &&
                a.ArtifactID == f.RegisteredOwnership.ArtifactId(f.TemplateId) && a.ContributorPageIDs.SequenceEqual(f.RegisteredOwnership.ContributorPageIds))), "renderer carries exact typed ownership and membership");
            Require(RegisteredArtifactSet.Merge(staged.Files.Concat(staged.Files.Reverse())).SequenceEqual(staged.Files), "repeat roots cannot duplicate artifacts");
            Require(staged.Files.Count(f => f.TemplateId.StartsWith("B")) == 9 && staged.Files.Count(f => f.TemplateId == "R02") == 1, "single shared backend and registration export file");
            Require(staged.Files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() == staged.Files.Count, "unique output paths");
            Require(staged.Files.SequenceEqual((await generator.RenderOrdinaryModuleAsync(snapshot with { Layout = subset[^1].Layout, CommittedModuleMembers = subset.Reverse().ToArray() }, identity.CrudModuleID)).Files), "deterministic ordinary render");
            foreach (var member in subset)
            {
                var pageFiles = staged.Files.Where(f => f.OwnerDesignPageId == member.PageId).ToArray();
                Require(pageFiles.Length == 8, "exactly eight owned Page files");
                var route = pageFiles.Single(f => f.TemplateId == "R13").Content;
                Require(route.Contains("getDepartmentVariant.initiate") && route.Contains("from './departmentVariant.queries'"), "shared API lookup from independent Page route");
                Require(!pageFiles.Any(f => f.Content.Contains("style={") || f.RelativePath.EndsWith(".css")), "framework layout only");
                if (member.PageId == members[1].PageId)
                    Require(!pageFiles.Single(f => f.TemplateId == "R09").Content.Contains("values.isActive"), "omitted Page field never enters write projection");
                if (member.PageId == members[2].PageId)
                    Require(route.Contains("allowsCreate: false") && pageFiles.Single(f => f.TemplateId == "R07").Content.Contains("const CAN_CREATE = false"), "Page missing required insert field cannot create");
            }
        }
        var roots = new SortedDictionary<int, AppGenerationSnapshot>();
        foreach (var member in members)
            roots.Add(member.PageId, snapshot with { Layout = member.Layout, Table = member.Table });
        var country = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/countries.json")))!;
        var countryId = country.Layout.Document.AppPages.Single().PageID;
        roots.Add(countryId, country);
        var scope = roots.Select(p => new ProjectDesignScopeEntry(p.Key, p.Value.Layout.Document.AppPages.Single().PageKey, p.Value.Table.TableId, "Page", "Candidate", "Fixture")).ToArray();
        var project = new ProjectGenerationSnapshot(scope, roots);
        var temp = Path.Combine(Path.GetTempPath(), "smartoffice-project-test-" + Guid.NewGuid().ToString("N"));
        try
        {
            var runner = new ProjectCodeGenerator(generator, new PrivateOutputWriter(temp, root));
            var result = await runner.GenerateAsync(project, project.MetadataFingerprint(), default);
            Require(result.GeneratedFileCount == 62 && result.Scope == "Project" && result.DesignPageIds!.Length == 4, "three shared presentations plus an independent module");
            var reader = new GeneratedOutputReader(temp);
            Require((await reader.LatestAsync(0, default))?.OutputDirectory == result.OutputDirectory, "project latest recovery");
            Require(await reader.LatestAsync(countryId, default) is null, "project output is not a Page output");
            async Task Reject(ProjectGenerationSnapshot value, string revision)
            {
                try { await runner.GenerateAsync(value, revision, default); }
                catch (InvalidOperationException) { return; }
                throw new Exception("Invalid project was accepted");
            }
            await Reject(project, "stale");
            var blocked = project with { Scope = scope.Append(new ProjectDesignScopeEntry(999999, "drawer", 1, "Drawer", "Blocked", "No renderer")).ToArray() };
            await Reject(blocked, blocked.MetadataFingerprint());
            Require(Directory.GetDirectories(Path.Combine(temp, "GeneratedOutput")).Length == 1, "failed project must not publish a run");
        }
        finally { if (Directory.Exists(temp)) Directory.Delete(temp, true); }
        var component = new GeneratedFile("SG01", "client/src/modules/test/sections/TestSection.tsx", "export const test = 1;", 42)
            { RegisteredOwnership = RegisteredArtifactOwnership.Create("Component", 42, [10]) };
        var reused = component with { RegisteredOwnership = RegisteredArtifactOwnership.Create("Component", 42, [11]) };
        Require(RegisteredArtifactSet.Merge([component, reused]).Single().RegisteredOwnership!.ContributorPageIds.SequenceEqual(new[] { 10, 11 }), "identical component deduplication");
        try { RegisteredArtifactSet.Merge([component, reused with { Content = "conflict" }]); throw new Exception("Conflicting component was accepted"); }
        catch (InvalidOperationException) { }
        Console.WriteLine("PASS native registered renderer 23/31/39 artifacts, deterministic shared data and Page write projection");
    }
}
