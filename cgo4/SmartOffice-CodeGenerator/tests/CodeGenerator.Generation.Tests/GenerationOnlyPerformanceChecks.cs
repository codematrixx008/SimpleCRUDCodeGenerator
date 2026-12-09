using System.Diagnostics;
using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

// Native engine/transaction scale measurements. Metadata is explicitly fixture-derived;
// live SQL measurements are recorded separately by the HTTP acceptance driver.
internal static class GenerationOnlyPerformanceChecks
{
    internal static async Task RunAsync(string root,string output)
    {
        var temp=Path.Combine(Path.GetTempPath(),"gow-native-performance-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(temp);
        var rows=new List<object>();
        try
        {
            var engine=new WorkspaceGenerationPreview(new ModuleCodeGenerator(Path.Combine(root,"Server")));
            foreach(var count in new[]{1,10,50})
            {
                var watch=Stopwatch.StartNew();
                var fixture=JsonNode.Parse(File.ReadAllBytes(Path.Combine(root,"tests/fixtures/ar02-reverse/departments.json")))!;
                var roots=new SortedDictionary<int,AppGenerationSnapshot>();var scope=new List<ProjectDesignScopeEntry>();
                for(var i=0;i<count;i++)
                {
                    var page=10000+i*100;var table=100000+i;var name="NativeScale"+i.ToString("D3");var module="nativeScale"+i.ToString("D3");
                    var ids=new Dictionary<int,int>{{1100,page},{1101,page+1},{1102,page+2},{8380,table},{1011,20000+i},{110201,40000+i}};
                    for(var column=1;column<=8;column++)ids[83800+column]=table*100+column;
                    var layouts=fixture["Layout"]!["Document"]!["AppLayoutMappings"]!.AsArray();
                    for(var j=0;j<layouts.Count;j++)ids[layouts[j]!["LayoutID"]!.GetValue<int>()]=300000+i*20+j;
                    JsonNode? Remap(JsonNode? node)
                    {
                        if(node is JsonObject obj)
                        {
                            var result=new JsonObject();foreach(var pair in obj)
                            { var key=int.TryParse(pair.Key,out var id)&&ids.TryGetValue(id,out var mapped)?mapped.ToString():pair.Key;result[key]=Remap(pair.Value); }return result;
                        }
                        if(node is JsonArray array)return new JsonArray(array.Select(Remap).ToArray());
                        if(node is JsonValue value)
                        {
                            if(value.TryGetValue<int>(out var number))return JsonValue.Create(ids.GetValueOrDefault(number,number));
                            if(value.TryGetValue<string>(out var text))return JsonValue.Create(text.Replace("Departments",name,StringComparison.Ordinal).Replace("Department",name,StringComparison.Ordinal).Replace("departments",module,StringComparison.Ordinal).Replace("department",module,StringComparison.Ordinal));
                        }
                        return node?.DeepClone();
                    }
                    var snapshot=JsonSerializer.Deserialize<AppGenerationSnapshot>(Remap(fixture)!.ToJsonString())!;
                    roots.Add(page,snapshot);scope.Add(new(page,module,table,"Page","Candidate","Native scale metadata"));
                }
                var project=new ProjectGenerationSnapshot(scope.ToArray(),roots);var loadMs=watch.Elapsed.TotalMilliseconds;
                var server=Path.Combine(temp,"generator","Server");Directory.CreateDirectory(server);
                var cfg=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{
                    ["Workspaces:EnableFilesystem"]="true",["Workspaces:EnableLocalSetup"]="true",["Workspaces:RegistrationDirectory"]=Path.Combine(temp,"state"),
                }).Build();
                var env=new Environment(server);var store=new WorkspaceStore(env,cfg);var paths=new WorkspacePathValidator(cfg,env,store);var manifestStore=new WorkspaceManifestStore(paths);
                var workspaces=new WorkspaceService(store,paths,manifestStore);
                var w=await workspaces.RegisterOutputAsync(new LocalWorkspaceRequest("Native scale "+count,Path.Combine(temp,"output-"+count),WorkspaceModes.GenerationOnly,"LocalFolder").ToRegistration(),true,_=>Task.FromResult(project),default);
                var baseline=new GenerationOnlyWorkspaceState(store).Read(w);
                watch.Restart();var cold=await engine.BuildOutputCandidateAsync(project,baseline,new("AllEligible",IncludeSql:false));var coldMs=watch.Elapsed.TotalMilliseconds;
                if(cold.Issues.Length!=0 || cold.RenderedDesigns!=count || cold.Artifacts.Files().Length!=count*23+3)throw new Exception("Invalid native scale metadata/output: "+string.Join(";",cold.Issues.Select(i=>i.Message)));
                watch.Restart();var warm=await engine.BuildOutputCandidateAsync(project,baseline,new("AllEligible",IncludeSql:false));var repeatMs=watch.Elapsed.TotalMilliseconds;
                if(warm.CacheHits!=count || warm.RenderedDesigns!=0 || !cold.Artifacts.Files().SequenceEqual(warm.Artifacts.Files()))throw new Exception("Warm native cache changed output.");
                var first=roots.First();var doc=first.Value.Layout.Document;
                var changed=project with { Roots=new(roots) };
                changed.Roots[first.Key]=first.Value with { Layout=first.Value.Layout with { Document=doc with { AppPages=[doc.AppPages.Single() with { PageTitle="Changed native caption" }] } } };
                var changedCandidate=await engine.BuildOutputCandidateAsync(changed,baseline,new("AllEligible",IncludeSql:false));
                if(changedCandidate.RenderedDesigns!=1 || changedCandidate.CacheHits!=count-1)throw new Exception("Changed-design invalidation was not isolated.");
                var sources=new WorkspaceSourceReader(paths);watch.Restart();var compared=WorkspaceModelPreview.Compare(w,sources,cold.Artifacts.Files(),exactGeneratedBytes:true);var compareMs=watch.Elapsed.TotalMilliseconds;
                var snapshots=new GeneratedSnapshotStore(paths);var artifacts=new Dictionary<string,ManifestArtifact>(StringComparer.Ordinal);var writes=new List<WorkspaceWrite>();
                foreach(var f in cold.Artifacts.Files())
                {
                    var bytes=Encoding.UTF8.GetBytes(f.Content);var hash=WorkspaceSourceReader.Hash(bytes);var id=cold.Artifacts.ArtifactId(f);snapshots.Write(w,bytes);
                    artifacts.Add(id,new(id,f.RelativePath,hash,hash,"Generated",hash));writes.Add(new(f.RelativePath,bytes,null));
                }
                writes.Add(new(".codegen/manifest.json",JsonSerializer.SerializeToUtf8Bytes(manifestStore.Read(w) with { Artifacts=artifacts },WorkspaceStore.Json),null));
                writes.Add(new(FreshWorkspacePolicy.OutputMembership,JsonSerializer.SerializeToUtf8Bytes(roots.Keys.ToArray()),null));
                var journals=new WorkspaceTransactionJournal(paths);var backups=new WorkspaceBackupService(paths,journals);var executor=new WorkspaceTransactionExecutor(journals);
                watch.Restart();var journal=backups.Prepare(w,Guid.NewGuid().ToString("N"),new string('c',64),writes,scope:FreshWorkspacePolicy.OutputScope);executor.Apply(w,journal,default);
                executor.Commit(w,journal,new(journal.TransactionId,"Committed",cold.Artifacts.Files().Length,0,0,0,"Native scale transaction",DateTimeOffset.UtcNow));var publicationMs=watch.Elapsed.TotalMilliseconds;
                if(cold.Artifacts.Files().Any(f=>sources.Read(w,f.RelativePath).Hash!=WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(f.Content))))throw new Exception("Published native scale bytes differ.");
                rows.Add(new { Designs=count,MetadataSource="Fixture-derived valid metadata; actual native backend renderer and filesystem transaction, not live SQL",MetadataLoadingAndCloningMs=loadMs,
                    ColdGenerationMs=coldMs,RepeatedGenerationMs=repeatMs,FileComparisonMs=compareMs,PublicationMs=publicationMs,ReviewLoadingMs=(double?)null,
                    ColdTimings=cold.Timings,WarmTimings=warm.Timings,Files=compared.Length,CacheHits=warm.CacheHits,ChangedDesignsRendered=changedCandidate.RenderedDesigns,ChangedDesignCacheHits=changedCandidate.CacheHits });
                Console.WriteLine($"PASS native scale {count}: {compared.Length} files; cold {coldMs:F1} ms; repeat {repeatMs:F1} ms; comparison {compareMs:F1} ms; transaction {publicationMs:F1} ms");
                executor.Recover(w,journal);
            }
            File.WriteAllText(output,JsonSerializer.Serialize(rows,new JsonSerializerOptions{WriteIndented=true}));
        }
        finally { Directory.Delete(temp,true); }
    }
    private sealed class Environment(string root):IHostEnvironment
    {
        public string EnvironmentName {get;set;}=Environments.Development;public string ApplicationName {get;set;}="NativeScale";public string ContentRootPath {get;set;}=root;
        public IFileProvider ContentRootFileProvider {get;set;}=new NullFileProvider();
    }
}
