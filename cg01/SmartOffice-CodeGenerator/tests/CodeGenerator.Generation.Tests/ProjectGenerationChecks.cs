using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

// Native unit checks, using actual project planning services. No SQL or target Apply.
internal static class ProjectGenerationChecks
{
    internal static void Run()
    {
        static void Require(bool value, string message) { if (!value) throw new Exception(message); }
        static DesignerCatalogEntry Main(int id, int table, bool menu = true, bool active = true) =>
            new(id, "P" + id, "P" + id, "p" + id, table, menu, id, active, id, "Page", "Main");
        var hidden = Main(2, 20, menu:false);
        var component = new DesignerCatalogEntry(3,"Phone","Phone","phone",20,false,3,true,3,"Component","Custom",2,"PhoneSection",4);
        var popup = new DesignerCatalogEntry(4,"PhoneEdit","PhoneEdit","phoneEdit",20,false,4,true,4,"Popup","AddEdit");
        var scope = ProjectGenerationScope.Classify([Main(1,10),hidden,component,popup,Main(5,50,active:false),Main(6,60) with {LayoutType="Invalid"},component with {PageID=7,OwningModulePageID=99}]);
        Require(scope.Single(x=>x.PageId==2).Status=="Candidate", "Hidden Main is eligible");
        Require(scope.Single(x=>x.PageId==3).Status=="Candidate" && scope.Single(x=>x.PageId==4).Status=="Candidate", "Component/form eligibility");
        Require(scope.Single(x=>x.PageId==5).Status=="Excluded" && scope.Single(x=>x.PageId==6).Status=="Excluded" && scope.Single(x=>x.PageId==7).Status=="Blocked", "Scope classification");
        var graph = new ProjectDependencyEdge[] { new("page:1","page:3","DesignReference"),new("page:2","page:3","DesignReference"),new("page:3","page:1","DesignReference"),new("page:3","table:3","RegisteredTable"),new("page:3","page:4","DesignReference") };
        Require(ProjectGenerationDependencies.Closure(graph,["page:1"]).SequenceEqual(new[]{"page:1","page:3","page:4","table:3"}),"Cycle-safe closure");
        Require(ProjectGenerationDependencies.Closure(graph,["page:3"],reverse:true).SequenceEqual(new[]{"page:1","page:2","page:3"}),"Reverse consumers");
        var capture = new ProjectGenerationSnapshot(scope,new());
        Require(capture.MetadataFingerprint()==capture.MetadataFingerprint(),"Stable fingerprint");
        Require(capture.MetadataFingerprint() != (capture with {Scope=scope[..^1]}).MetadataFingerprint(),"Membership changes fingerprint");
        const string path = "client/src/modules/phones/sections/PhoneSection.tsx";
        var acc = new ProjectArtifactAccumulator();
        acc.Add(new("SG01",path,"export const PhoneSection = 1;",3),1);
        acc.Add(new("SG01",path,"export const PhoneSection = 1;",3),2);
        Require(acc.Files().Length==1 && acc.Contributors(path).SequenceEqual(new[]{1,2,3}),"One artifact, all contributors");
        try { acc.Add(new("SG01",path,"different",3),2); throw new Exception("Collision accepted"); }
        catch(WorkspaceException ex) when(ex.Code=="PROJECT_ARTIFACT_COLLISION") { }
        static WorkspaceChange Change(string id,string artifact,string path) => new(id,artifact,path,"Create",null,"fixture",null,"fixture",null,null);
        var changes = new[]{Change("a","fresh.page.1.R04","client/a.tsx"),Change("b","fresh.design.3.SG01",path),Change("c","fresh.shared.S05",SharedRegistrationComposer.Sidebar),Change("d","fresh.page.8.R04","client/d.tsx"),Change("sql","fresh.sql.page-1-grid-1","database/Review/GeneratedMetadata/page-1-grid-1.sql")};
        var files = changes.Select(c=>new ModelPreviewChange("R04",c.RelativePath,"New",null,"fixture",null,"fixture",c.ChangeId,ContributorPageIds:c.ChangeId=="c"?[1,2]:null)).ToArray();
        var selection=ProjectChangeSelection.Build(changes,files,graph,[new("TEST","blocked linked group",2)]);
        var linked=selection.Groups.Single(g=>g.ChangeIds.Contains("a"));
        Require(linked.ChangeIds.SequenceEqual(new[]{"a","b","c"}) && linked.PageIds.SequenceEqual(new[]{1,2,3,4}),"Coherent shared group");
        Require(selection.Groups.Length==3 && selection.Diagnostics.Single().GroupId==linked.GroupId,"Scoped diagnostic and SQL independence");
        Require(selection.Changes.Single(c=>c.ChangeId=="b").RequiredChangeIds!.SequenceEqual(new[]{"a"}),"Retained dependency closure");
        Console.WriteLine("PASS PGW native scope, fingerprint, directed graph, accumulator collision and coherent group checks");
    }
}
