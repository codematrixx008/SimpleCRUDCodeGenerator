using System.Text.Json;
using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;

internal static class ModuleIdentityChecks
{
    internal static void Run(string root)
    {
        static void Require(bool value, string name) { if (!value) throw new InvalidOperationException(name); }
        static void Reject(Action action) { try { action(); } catch (InvalidOperationException) { return; } throw new InvalidOperationException("Invalid contract accepted"); }
        var fixture = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/departments.json")))!;
        var identity = new ModuleIdentity(100, fixture.Table.TableId, "departments", "Department", true, true,
            JsonSerializer.Serialize(new ModuleWritePolicy(1, [83802,83803,83804,83805,83807], [83802,83803,83804,83805,83807], [83802,83803])), new byte[8]);
        var contract = ModuleContract.Build(identity, fixture.Table, fixture.Layout.Columns);
        Require(contract.Fingerprint == ModuleContract.Build(identity, fixture.Table, fixture.Layout.Columns.Reverse().ToArray()).Fingerprint, "stable column ordering");
        Require(contract.Fingerprint != ModuleContract.Build(identity with { Revision = [0,0,0,0,0,0,0,1] }, fixture.Table, fixture.Layout.Columns).Fingerprint, "module revision invalidates contract");
        Reject(() => ModuleContract.Build(identity with { ModuleKey = "Departments" }, fixture.Table, fixture.Layout.Columns));
        Reject(() => ModuleContract.Build(identity with { GeneratedSymbol = "department" }, fixture.Table, fixture.Layout.Columns));
        var original = fixture.Layout.Document;
        var bound = original with { AppPages = original.AppPages.Select(p => p with { CrudModuleID = identity.CrudModuleID }).ToArray() };
        var page = PagePresentation.Build(fixture.Layout with { Document = bound }, contract);
        var revised = bound with { Revisions = bound.Revisions.ToDictionary(k => k.Key, k => k.Value + "-changed") };
        Require(page.Fingerprint == PagePresentation.Build(fixture.Layout with { Document = revised }, contract).Fingerprint, "transport revision independent of presentation fingerprint");
        var page2 = page with { PageID = page.PageID + 1, PageKey = "department2", GridID = page.GridID + 1, TabIDs = page.TabIDs.Select(id => id + 100).ToArray() };
        var page3 = page with { PageID = page.PageID + 2, PageKey = "department3", GridID = page.GridID + 2, TabIDs = page.TabIDs.Select(id => id + 200).ToArray() };
        var one = ModuleGenerationPlan.Build([(contract,page)]);
        var two = ModuleGenerationPlan.Build([(contract,page),(contract,page2)]);
        var three = ModuleGenerationPlan.Build([(contract,page3),(contract,page),(contract,page2)]);
        Require(TemplateCatalog.SharedCrud.Count == 15 && TemplateCatalog.PagePresentation.Count == 8, "template ownership inventory");
        Require(one.Artifacts.Length == 23 && two.Artifacts.Length == 31 && three.Artifacts.Length == 39, "23/31/39 plan");
        Require(three.Artifacts.Count(a => a.TemplateID.StartsWith("B")) == 9, "one backend plan");
        Require(three.Artifacts.Where(a => a.OwnerKind == "Module").All(a => a.ContributorPageIDs.Length == 3), "shared contributors");
        Require(three.Artifacts.Where(a => a.TemplateID == "R01").All(a => a.RelativePath.Contains("/ids/")), "isolated IDs");
        Require(three.CommittedMembershipFingerprint == ModuleGenerationPlan.Build([(contract,page),(contract,page2),(contract,page3)]).CommittedMembershipFingerprint, "deterministic membership");
        Reject(() => ModuleGenerationPlan.Build([(contract,page),(contract,page2 with { GridID = page.GridID })]));
        Reject(() => ModuleGenerationPlan.Build([(contract,page),(contract,page2 with { PageKey = page.PageKey.ToUpperInvariant() })]));
        Reject(() => ModuleContract.Build(identity with { TableID = 999 }, fixture.Table, fixture.Layout.Columns));
        Reject(() => ModuleContract.Build(identity with { ContractSettingsJson = JsonSerializer.Serialize(new ModuleWritePolicy(1, [83802,83803,83808], [], [83802,83803])) }, fixture.Table, fixture.Layout.Columns));
        Reject(() => GenerationMetadataBuilder.Build(fixture with { Layout = fixture.Layout with { Document = bound }, CrudModules = [identity] }, page.PageID));
        Console.WriteLine("PASS MPM native identity, policy, page association, deterministic inventory and fail-closed rendering guard");
    }
}
