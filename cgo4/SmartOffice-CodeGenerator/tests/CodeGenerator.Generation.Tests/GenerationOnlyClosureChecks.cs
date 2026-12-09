using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Generation.Services;
using System.IO.Compression;
using CodeGenerator.Api.Projects;

internal static class GenerationOnlyClosureChecks
{
    internal static async Task RunAsync(string root, WorkspaceContext workspace, WorkspacePathValidator paths, GeneratedSnapshotStore snapshots, WorkspacePreviewCache cache, GenerationOnlyOutputLifecycle lifecycle)
    {
        static void Check(bool ok,string label) { if (!ok) throw new Exception(label); Console.WriteLine("PASS GOW closure: " + label); }
        AppGenerationSnapshot Read(string name) => JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root,"tests/fixtures/ar02-reverse",name+".json")))!;
        var department=Read("departments"); var country=Read("countries");
        var d=department.Layout.Document.AppPages.Single().PageID;var c=country.Layout.Document.AppPages.Single().PageID;
        ProjectDesignScopeEntry Entry(AppGenerationSnapshot s) => new(s.Layout.Document.AppPages.Single().PageID,s.Layout.Document.AppPages.Single().PageKey,s.Table.TableId,"Page","Candidate","Native closure test");
        var initial=new ProjectGenerationSnapshot([Entry(department),Entry(country)],new(){[d]=department,[c]=country});
        var baseline=new GenerationOnlyBaseline(1,workspace.WorkspaceId,workspace.RootPath,workspace.MetadataScope,workspace.TargetContract,initial.MetadataFingerprint(),GenerationOnlyScope.Fingerprints(initial),[]);
        var engine=new WorkspaceGenerationPreview(new ModuleCodeGenerator(Path.Combine(root,"Server")));
        var original=await engine.BuildOutputCandidateAsync(initial,baseline,new("AllEligible"));
        Check(original.Artifacts.Files().Count(f=>f.TemplateId.StartsWith('R'))==28,"two actual native-rendered modules");
        var artifacts=new Dictionary<string,ManifestArtifact>(StringComparer.Ordinal);
        foreach(var f in original.Artifacts.Files())
        {
            var bytes=Encoding.UTF8.GetBytes(f.Content); snapshots.Write(workspace,bytes);var hash=WorkspaceSourceReader.Hash(bytes);var id=original.Artifacts.ArtifactId(f);
            artifacts.Add(id,new(id,f.RelativePath,hash,hash,"Generated",hash));
        }
        var published=new WorkspaceManifest(1,workspace.WorkspaceId,workspace.TargetContract,artifacts);
        var exportChanges=original.Artifacts.Files().Select(f=>{
            var id=original.Artifacts.ArtifactId(f);var bytes=Encoding.UTF8.GetBytes(f.Content);
            return new WorkspaceChange("export:"+id,id,f.RelativePath,"Create",null,WorkspaceSourceReader.Hash(bytes),null,f.Content,null,null);
        }).ToArray();
        var exportView=new WorkspaceChangeSet(Guid.NewGuid().ToString("N"),workspace.WorkspaceId,workspace.Revision,"native-export","native-plan",DateTimeOffset.UtcNow.AddMinutes(10),exportChanges,[],Scope:"Project");
        var exportBytes=exportChanges.ToDictionary(c=>c.ChangeId,c=>Encoding.UTF8.GetBytes(c.GeneratedContent));
        cache.AddOutput(new(new(workspace.WorkspaceId,workspace.Revision,new([],[])),workspace,exportView,"absent",new Dictionary<string,string?>(),exportBytes,exportBytes,OutputIntent:new(),OutputPageIds:[d,c]));
        var selectedIds=exportChanges.Where(x=>GenerationOnlyBundle.Owner(x.ArtifactId)==d || FreshWorkspacePolicy.IsOutputBundle(x.RelativePath)).Select(x=>x.ChangeId).ToArray();
        var exported=lifecycle.Export(workspace.WorkspaceId,exportView.PreviewId,exportView.Fingerprint,null,selectedIds).Bytes;
        using(var zip=new ZipArchive(new MemoryStream(exported),ZipArchiveMode.Read))
        {
            Check(zip.Entries.Count==27 && zip.Entries.Any(e=>FreshWorkspacePolicy.IsSql(e.FullName)) && zip.Entries.All(e=>!e.FullName.Contains("/countries/")&&!e.FullName.Contains("/Countries/")),"selected ZIP preserves optional SQL identity and excludes unrelated modules");
            using var descriptor=JsonDocument.Parse(zip.GetEntry("GenerationManifest.json")!.Open());
            foreach(var entry in descriptor.RootElement.GetProperty("files").EnumerateArray())
            {
                using var stream=zip.GetEntry(entry.GetProperty("relativePath").GetString()!)!.Open();using var bytes=new MemoryStream();stream.CopyTo(bytes);
                Check(WorkspaceSourceReader.Hash(bytes.ToArray())==entry.GetProperty("sha256").GetString(),"selected SQL ZIP exact entry hash");
                Check(entry.GetProperty("dependencies").EnumerateArray().All(dep=>zip.GetEntry(dep.GetString()!) is not null),"selected ZIP has no dangling generated dependencies");
            }
        }

        var next=initial with { Roots=new(){[d]=Read("departments-two-sections"),[c]=country} };
        var selected=await engine.BuildOutputCandidateAsync(next,baseline with { PublishedPageIds=[d,c] },new("AllEligible",SelectedPageIds:[d],IncludeSql:false));
        Check(selected.Plan.Roots.Select(x=>x.PageId).SequenceEqual(new[]{d}),"independent selection limits actual native rendering");
        var bundle=GenerationOnlyBundle.RetainPublished(workspace,selected.Artifacts.Files(),selected.Artifacts.Contributors,published,snapshots);
        var countries=original.Artifacts.Files().Where(f=>f.OwnerDesignPageId==c).ToArray();
        Check(countries.All(f=>bundle.Files.Single(x=>x.RelativePath==f.RelativePath).Content==f.Content),"unselected published module bytes retained");
        using var registration=JsonDocument.Parse(bundle.Files.Single(f=>f.RelativePath=="integration/registrations.json").Content);
        Check(registration.RootElement.GetProperty("modules").GetArrayLength()==2,"aggregate registrations retain both contributions");
        using var manifest=JsonDocument.Parse(bundle.Files.Single(f=>f.RelativePath=="GenerationManifest.json").Content);
        foreach(var entry in manifest.RootElement.GetProperty("files").EnumerateArray())
            Check(WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(bundle.Files.Single(f=>f.RelativePath==entry.GetProperty("relativePath").GetString()).Content))==entry.GetProperty("sha256").GetString(),"aggregate exact hash "+entry.GetProperty("relativePath").GetString());
        var changes=bundle.Files.Where(f=>!FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)).Select((f,i)=>new WorkspaceChange(i.ToString(),FreshWorkspacePolicy.ArtifactId(f.OwnerDesignPageId??d,f.TemplateId,f.RelativePath,f.OwnerDesignPageId),f.RelativePath,"Update",null,WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(f.Content)),null,f.Content,null,null)).ToArray();
        var display=changes.Select(change=>new ModelPreviewChange("R01",change.RelativePath,"Modified",null,change.GeneratedContent,null,change.GeneratedHash,change.ChangeId,OwnerDesignPageId:GenerationOnlyBundle.Owner(change.ArtifactId))).ToArray();
        var groups=ProjectChangeSelection.Build(changes,display,[new(ProjectGenerationDependencies.Page(d),"table:8380","RegisteredTable"),new(ProjectGenerationDependencies.Page(c),"table:8380","WriteReference")],[new("TEST_BLOCKED","Unrelated module blocked",c)],outputOnly:true);
        var departmentGroup=groups.Groups.Single(g=>g.PageIds.Contains(d));var countryGroup=groups.Groups.Single(g=>g.PageIds.Contains(c));
        Check(departmentGroup.GroupId!=countryGroup.GroupId && groups.Diagnostics.All(x=>x.GroupId!=departmentGroup.GroupId),"group-specific blocker does not block unrelated module");
        Check(manifest.RootElement.GetProperty("scope").GetArrayLength()==2,"aggregate scope matches retained source membership");
        foreach (var f in original.Artifacts.Files())
        {
            var path=paths.Source(workspace,f.RelativePath);Directory.CreateDirectory(Path.GetDirectoryName(path)!);File.WriteAllText(path,f.Content,new UTF8Encoding(false));
        }
        var reader=new WorkspaceSourceReader(paths);
        var renamedDocument=department.Layout.Document with { AppPages=[department.Layout.Document.AppPages.Single() with { PageKey="departmentsRenamed" }] };
        var renamedRoot=department with { Layout=department.Layout with { Document=renamedDocument } };
        var renamedSnapshot=initial with { Roots=new(){[d]=renamedRoot,[c]=country} };
        var renamed=await engine.BuildOutputCandidateAsync(renamedSnapshot,baseline with { PublishedPageIds=[d,c] },new("AllEligible",SelectedPageIds:[d],IncludeSql:false));
        var renamedFiles=WorkspaceModelPreview.Compare(workspace,reader,renamed.Artifacts.Files(),exactGeneratedBytes:true);
        var retirement=FreshSectionRename.ResolveOutput(workspace,reader,published,renamedFiles,new HashSet<int>(),default);
        Check(retirement.Retired.Length==23 && retirement.Issues.Length==0,"module rename plans all 23 exact owned artifacts by stable identity");
        var renamedBundle=GenerationOnlyBundle.RetainPublished(workspace,renamed.Artifacts.Files(),renamed.Artifacts.Contributors,published,snapshots,retirement.Retired.Select(r=>r.ArtifactId).ToHashSet());
        var prospective=WorkspaceModelPreview.Compare(workspace,reader,renamedBundle.Files,exactGeneratedBytes:true);
        FreshSectionRename.ValidateOutputReferences(workspace,reader,retirement.Retired,prospective,default);
        var firstRetired=retirement.Retired.First();var oldPath=paths.Source(workspace,firstRetired.RelativePath);var oldBytes=File.ReadAllBytes(oldPath);
        File.AppendAllText(oldPath,"\n// developer edit\n");
        Check(FreshSectionRename.ResolveOutput(workspace,reader,published,renamedFiles,new HashSet<int>(),default).Issues.Any(i=>i.Code=="OUTPUT_RETIREMENT_CONFLICT"),"modified old artifact blocks retirement");
        File.WriteAllBytes(oldPath,oldBytes);
        var authored=Path.Combine(workspace.RootPath,"client","consumer.ts");File.WriteAllText(authored,"import { DEPARTMENTS_IDS } from './src/modules/departments/ids';\n");
        try { FreshSectionRename.ValidateOutputReferences(workspace,reader,retirement.Retired,prospective,default);throw new Exception("Dangling import accepted"); }
        catch(WorkspaceException ex) when(ex.Code=="OUTPUT_RETIREMENT_REFERENCE") { Check(true,"unowned consumer blocks retirement"); }
        File.Delete(authored);
        var removed=FreshSectionRename.ResolveOutput(workspace,reader,published,[],new HashSet<int>{d},default);
        Check(removed.Retired.Count(r=>!FreshWorkspacePolicy.IsSql(r.RelativePath))==23 && removed.Retired.Any(r=>FreshWorkspacePolicy.IsSql(r.RelativePath)),"removed module retirement includes source and optional owned SQL");
        Check(FreshSectionRename.ResolveOutput(workspace,reader,published,[],new HashSet<int>(),default).Retired.Length==0,"out-of-scope published artifacts are preserved");
        var manifestStore=new WorkspaceManifestStore(paths);manifestStore.Write(workspace,published);
        var beforeHash=manifestStore.Fingerprint(workspace);
        var retiredArtifacts=new Dictionary<string,ManifestArtifact>(published.Artifacts,StringComparer.Ordinal);
        foreach(var old in retirement.Retired)retiredArtifacts.Remove(old.ArtifactId);
        var writes=retirement.Retired.Select(old=>new WorkspaceWrite(old.RelativePath,null,reader.Read(workspace,old.RelativePath).Hash)).ToList();
        foreach(var f in renamedBundle.Files)
        {
            var bytes=Encoding.UTF8.GetBytes(f.Content);var hash=WorkspaceSourceReader.Hash(bytes);snapshots.Write(workspace,bytes);
            var id=FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)?FreshWorkspacePolicy.OutputArtifactId(f.RelativePath):FreshWorkspacePolicy.ArtifactId(f.OwnerDesignPageId??d,f.TemplateId,f.RelativePath,f.OwnerDesignPageId);
            retiredArtifacts[id]=new(id,f.RelativePath,hash,hash,"Generated",hash);
            if(reader.Read(workspace,f.RelativePath).Hash!=hash)writes.Add(new(f.RelativePath,bytes,reader.Read(workspace,f.RelativePath).Hash));
        }
        writes.Add(new(".codegen/manifest.json",JsonSerializer.SerializeToUtf8Bytes(published with { Artifacts=retiredArtifacts },WorkspaceStore.Json),beforeHash));
        var journals=new WorkspaceTransactionJournal(paths);var backups=new WorkspaceBackupService(paths,journals);var executor=new WorkspaceTransactionExecutor(journals);
        var transaction=backups.Prepare(workspace,Guid.NewGuid().ToString("N"),new string('a',64),writes,scope:FreshWorkspacePolicy.OutputScope);
        try { executor.Apply(workspace,transaction,default,i=>{if(i==2)throw new InvalidOperationException("retirement interruption");});throw new Exception("Fault ignored"); }
        catch(InvalidOperationException ex) when(ex.Message=="retirement interruption") { }
        Check(retirement.Retired.All(old=>reader.Read(workspace,old.RelativePath).Hash==old.AppliedHash)&&manifestStore.Fingerprint(workspace)==beforeHash,"interrupted module retirement restores files and ownership");
        var committed=backups.Prepare(workspace,Guid.NewGuid().ToString("N"),new string('b',64),writes,scope:FreshWorkspacePolicy.OutputScope);
        executor.Apply(workspace,committed,default);
        Check(retirement.Retired.All(old=>!File.Exists(paths.Source(workspace,old.RelativePath))),"retirement removes only reviewed old owned paths");
        executor.Recover(workspace,committed);
        Check(retirement.Retired.All(old=>reader.Read(workspace,old.RelativePath).Hash==old.AppliedHash)&&manifestStore.Fingerprint(workspace)==beforeHash,"retirement recovery restores exact ownership state");

    }
}
