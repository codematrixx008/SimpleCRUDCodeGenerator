using System.IO.Compression;
using System.Text;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.CodeGeneration.Output;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

// Actual service and filesystem checks with a deterministic committed metadata capture seam.
// These are not SQL acceptance; invoke via --gow-batch1 with generator source root.
internal static class GenerationOnlyWorkspaceChecks
{
    internal static async Task RunAsync(string root)
    {
        static void Require(bool result, string label) { if (!result) throw new Exception(label); Console.WriteLine("PASS GOW: " + label); }
        static void Reject(Action action, string code)
        {
            try { action(); }
            catch (WorkspaceException ex) when (ex.Code == code) { Console.WriteLine("PASS GOW rejected: " + code); return; }
            throw new Exception("Expected " + code);
        }
        var fixture = JsonSerializer.Deserialize<AppGenerationSnapshot>(File.ReadAllBytes(Path.Combine(root, "tests/fixtures/ar02-reverse/departments.json")))!;
        var entry = new ProjectDesignScopeEntry(1100, "departments", 8380, "Page", "Candidate", "Fixture");
        var snapshot = new ProjectGenerationSnapshot([entry], new() { [1100] = fixture });
        var hashes = GenerationOnlyScope.Fingerprints(snapshot);
        Require(GenerationOnlyScope.Plan(snapshot, hashes, [], new()).Roots.Length == 0, "initial metadata unchanged");
        Require(GenerationOnlyScope.Plan(snapshot, hashes, [], new(IncludePageIds: [1100])).Roots.Single().Reasons.Contains("ExplicitInclude"), "explicit existing Department");
        Require(GenerationOnlyScope.Plan(snapshot, hashes, [], new("AllEligible")).Roots.Length == 1, "All Eligible explicit scope");
        Require(GenerationOnlyScope.Plan(snapshot, hashes, [1100], new()).Roots.Single().Reasons.Contains("PreviouslyPublished"), "tracked output stays in scope");
        Require(GenerationOnlyScope.Plan(snapshot, new Dictionary<int,string>(), [], new()).Roots.Single().Reasons.Contains("NewEligibleDesign"), "newly eligible design");
        Require(GenerationOnlyScope.Plan(snapshot, new Dictionary<int,string> { [1100] = new string('A',64) }, [], new()).Roots.Single().Reasons.Contains("ObservedMetadataChange"), "metadata change not attributed to user");
        var removed = new ProjectGenerationSnapshot([entry with { Status = "Excluded" }], new());
        Require(GenerationOnlyScope.Plan(removed, hashes, [1100], new()).RetirementReviewPageIds.SequenceEqual(new[]{1100}), "retirement review without automatic deletion");
        try { GenerationOnlyScope.Plan(snapshot, hashes, [], new(IncludePageIds: [9999])); throw new Exception("Invalid explicit root accepted"); }
        catch (InvalidOperationException ex) when (ex.Message.Contains("eligible committed")) { }
        // Explicit design reference; independent snapshots exercise directed impact and prerequisite traversal.
        var doc = fixture.Layout.Document;
        var relatedDoc = doc with { AppPages = [doc.AppPages.Single() with { PageID = 1101, PageKey = "related" }], AppLayoutProperties = [], AppLayoutMappings = [] };
        var related = fixture with { Layout = fixture.Layout with { Document = relatedDoc }, LinkedDesigns = null };
        var hostDoc = doc with { AppLayoutProperties = [..doc.AppLayoutProperties, new DesignerLayoutProperty(999999, JsonSerializer.SerializeToElement(new { OwningModulePageID = 1101 }))] };
        var host = fixture with { Layout = fixture.Layout with { Document = hostDoc }, LinkedDesigns = null };
        var pair = new ProjectGenerationSnapshot([entry, entry with { PageId = 1101, PageKey = "related" }], new() { [1100] = host, [1101] = related });
        var pairHashes = GenerationOnlyScope.Fingerprints(pair);
        Require(GenerationOnlyScope.Plan(pair, pairHashes, [], new(IncludePageIds:[1100])).Roots.Select(x=>x.PageId).SequenceEqual(new[]{1100,1101}), "forward prerequisite closure");
        pairHashes[1101] = new string('B',64);
        Require(GenerationOnlyScope.Plan(pair, pairHashes, [], new()).Roots.Single(x=>x.PageId==1100).Reasons.Contains("ImpactedConsumer"), "reverse consumer impact");
        Require(GenerationOnlyScope.Plan(pair, new Dictionary<int,string>(), [], new("IncludedOnly", IncludePageIds:[1100])).Roots.Select(x=>x.PageId).SequenceEqual(new[]{1100,1101}), "focused scope retains prerequisite closure");
        var independentPair = new ProjectGenerationSnapshot([entry, entry with {PageId=1101,PageKey="unrelated"}],new(){[1100]=fixture,[1101]=related});
        Require(GenerationOnlyScope.Plan(independentPair,new Dictionary<int,string>(),[1101],new("IncludedOnly",IncludePageIds:[1100])).Roots.Single().PageId==1100,"focused scope omits unrelated changed and tracked roots");
        Require(FreshWorkspacePolicy.ArtifactId(1100,"R05CSS","client/src/modules/departments/form/DepartmentDetailForm.generated.css",1100)=="fresh.page.1100.R05CSS","owned CSS companion identity");
        Reject(()=>FreshWorkspacePolicy.ArtifactId(1100,"SG01CSS","client/src/modules/departments/form/DepartmentDetailForm.generated.css",1100),"FRESH_ID");
        var temporary = Path.Combine(Path.GetTempPath(), "gow-batch1-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            var server = Path.Combine(temporary, "generator", "Server");
            var managed = Path.Combine(temporary, "managed");
            Directory.CreateDirectory(server); Directory.CreateDirectory(managed);
            var env = new TestEnvironment(server);
            var cfg = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
            {
                ["Workspaces:EnableFilesystem"] = "true", ["Workspaces:EnableLocalSetup"] = "true",
                ["Workspaces:GenerationOnlyManagedRoot"] = managed,
                ["Workspaces:RegistrationDirectory"] = Path.Combine(server,"App_Data","workspaces")
            }).Build();
            var store = new WorkspaceStore(env,cfg); var paths = new WorkspacePathValidator(cfg,env,store);
            var service = new WorkspaceService(store,paths,new WorkspaceManifestStore(paths));
            var setup = new LocalWorkspaceSetupService(store,paths,service);
            var output = Path.Combine(temporary,"output");
            var request = new LocalWorkspaceRequest("Output",output,"GenerationOnly","LocalFolder").ToRegistration();
            setup.Validate(new("Output",output,"GenerationOnly","LocalFolder"));
            Require(!Directory.Exists(output) && store.List().Count==0,"validation non-mutating");
            try { await service.RegisterOutputAsync(request,true,_=>Task.FromException<ProjectGenerationSnapshot>(new InvalidOperationException("capture failed")),default); throw new Exception("Capture failure accepted"); }
            catch(WorkspaceException ex) when(ex.Code=="OUTPUT_METADATA_INVALID") { }
            Require(store.List().Count==0 && store.ReadActiveId()==null && !Directory.Exists(output),"failed capture leaves no active registration or output");
            var saved = await service.RegisterOutputAsync(request,true,_=>Task.FromResult(snapshot),default);
            setup.Select(saved.WorkspaceId);
            Require(Directory.Exists(output) && !Directory.EnumerateFileSystemEntries(output).Any(),"empty output; no bootstrap copy");
            Require(new GenerationOnlyWorkspaceState(store).Read(saved).Fingerprints[1100]==hashes[1100],"private baseline captured");
            var restartedStore = new WorkspaceStore(env,cfg); var restartedPaths = new WorkspacePathValidator(cfg,env,restartedStore);
            var restartedService = new WorkspaceService(restartedStore,restartedPaths,new WorkspaceManifestStore(restartedPaths));
            var restarted = new LocalWorkspaceSetupService(restartedStore,restartedPaths,restartedService);
            File.WriteAllText(Path.Combine(output,"developer.txt"),"preserve");
            Require(restarted.Status().ActiveWorkspace?.WorkspaceId==saved.WorkspaceId,"populated output restores same identity");
            Require(restartedPaths.State(saved,".codegen/manifest.json").StartsWith(restartedStore.PrivateStateRoot(saved.WorkspaceId)),"private state routing");
            Reject(()=>restartedService.Get(saved.WorkspaceId),"OUTPUT_GENERATION_NOT_ENABLED");
            // Batch 3: real filesystem transaction and archive test, independent of live SQL.
            var journals = new WorkspaceTransactionJournal(restartedPaths);
            var backups = new WorkspaceBackupService(restartedPaths,journals);
            var executor = new WorkspaceTransactionExecutor(journals);
            var manifests = new WorkspaceManifestStore(restartedPaths);
            var snapshots = new GeneratedSnapshotStore(restartedPaths);
            const string relative = "client/src/modules/departments/ids.ts";
            var source = Path.Combine(output,relative);
            var content = Encoding.UTF8.GetBytes("export const id = 1100;\n");
            var hash = WorkspaceSourceReader.Hash(content);
            var artifact = new ManifestArtifact("fresh.page.1100.R01",relative,hash,hash,"Generated",hash);
            var manifest = manifests.Read(saved);
            manifest.Artifacts.Add(artifact.ArtifactId,artifact);
            var writes = new WorkspaceWrite[] {
                new(relative,content,null),
                new(".codegen/manifest.json",JsonSerializer.SerializeToUtf8Bytes(manifest,WorkspaceStore.Json),null),
                new(FreshWorkspacePolicy.OutputMembership,JsonSerializer.SerializeToUtf8Bytes(new[]{1100},WorkspaceStore.Json),null)
            };
            var failedId=Guid.NewGuid().ToString("N");
            var failed=backups.Prepare(saved,failedId,hash,writes,scope:FreshWorkspacePolicy.OutputScope);
            try { executor.Apply(saved,failed,default,i=>{if(i==1)throw new InvalidOperationException("Injected interruption");}); throw new Exception("Fault ignored"); }
            catch(InvalidOperationException ex) when(ex.Message=="Injected interruption") { }
            Require(!File.Exists(source)&&manifests.Read(saved).Artifacts.Count==0&&journals.Read(saved,failedId)?.State=="RolledBack","interrupted output/state writes restored");
            snapshots.Write(saved,content);
            var committedId=Guid.NewGuid().ToString("N");
            var committed=backups.Prepare(saved,committedId,hash,writes,scope:FreshWorkspacePolicy.OutputScope);
            executor.Apply(saved,committed,default);
            executor.Commit(saved,committed,new WorkspaceReceipt(committedId,"Committed",1,0,0,0,"Source only",DateTimeOffset.UtcNow));
            Require(File.ReadAllBytes(source).SequenceEqual(content)&&manifests.Read(saved).Artifacts[artifact.ArtifactId].AppliedHash==hash&&new GenerationOnlyWorkspaceState(restartedStore).Read(saved).PublishedPageIds.SequenceEqual(new[]{1100}),"output and private ownership committed");
            Require(!Directory.Exists(Path.Combine(output,".codegen"))&&snapshots.Read(saved,hash).SequenceEqual(content),"private state and exact generated snapshot");
            var archive=GeneratedProjectZipWriter.CreateApproved(saved,new[]{(relative,content)});
            using(var zip=new ZipArchive(new MemoryStream(archive),ZipArchiveMode.Read))
            {
                using var entryStream=zip.Entries.Single().Open(); using var copy=new MemoryStream(); entryStream.CopyTo(copy);
                Require(zip.Entries.Single().FullName==relative&&copy.ToArray().SequenceEqual(content),"approved ZIP exact bytes and path");
            }
            var rollback=new WorkspaceRollbackService(restartedService,new WorkspaceLockManager(env),journals,backups,executor,restarted);
            File.WriteAllText(source,"developer edit");
            Require((await rollback.PreviewAsync(saved.WorkspaceId,committedId,default)).Conflicts.Contains(relative),"rollback detects external edit");
            File.WriteAllBytes(source,content);
            var review=await rollback.PreviewAsync(saved.WorkspaceId,committedId,default);
            await rollback.ApplyAsync(saved.WorkspaceId,new(committedId,review.Fingerprint,Guid.NewGuid().ToString("N")),default);
            Require(!File.Exists(source)&&manifests.Read(saved).Artifacts.Count==0&&new GenerationOnlyWorkspaceState(restartedStore).Read(saved).PublishedPageIds.Length==0,"rollback restores source and membership together");
            // GOW-09: exact section relocation uses existing rename analyzer, with
            // output-specific prohibition on unplanned host rewrites.
            const string oldSection="client/src/modules/departments/sections/PhoneSection.tsx";
            const string newSection="client/src/modules/departments/sections/PhoneSectionV2.tsx";
            const string hostPath="client/src/modules/departments/form/DepartmentDetailForm.tsx";
            var oldSectionText="export const PhoneSection = 1;\n";
            var oldHostText="import { PhoneSection } from '../sections/PhoneSection';\n";
            void Put(string path,string text) { var full=restartedPaths.Source(saved,path);Directory.CreateDirectory(Path.GetDirectoryName(full)!);File.WriteAllText(full,text,new UTF8Encoding(false)); }
            Put(oldSection,oldSectionText);Put(hostPath,oldHostText);
            var reader=new WorkspaceSourceReader(restartedPaths);
            var renameManifest=manifests.Read(saved);
            var sectionHash=reader.Read(saved,oldSection).Hash!;var hostHash=reader.Read(saved,hostPath).Hash!;
            renameManifest.Artifacts.Add("fresh.design.1101.SG01",new("fresh.design.1101.SG01",oldSection,sectionHash,sectionHash,"Generated",sectionHash));
            renameManifest.Artifacts.Add("fresh.page.1100.R05",new("fresh.page.1100.R05",hostPath,hostHash,hostHash,"Generated",hostHash));
            var candidate=WorkspaceModelPreview.Compare(saved,reader,[new GeneratedFile("SG01",newSection,"export const PhoneSectionV2 = 1;\n",1101),new GeneratedFile("R05",hostPath,"import { PhoneSectionV2 } from '../sections/PhoneSectionV2';\n",1100)],exactGeneratedBytes:true);
            Require(FreshSectionRename.Resolve(saved,reader,renameManifest,0,candidate,default,requirePlannedHosts:true).Retired.Single().RelativePath==oldSection,"review exact owned section rename with planned host");
            Reject(()=>FreshSectionRename.Resolve(saved,reader,renameManifest,0,candidate.Where(f=>f.RelativePath!=hostPath).ToArray(),default,requirePlannedHosts:true),"SECTION_RENAME_REFERENCE");
            Put(oldSection,"// developer changed section");
            Reject(()=>FreshSectionRename.Resolve(saved,reader,renameManifest,0,candidate,default,requirePlannedHosts:true),"SECTION_RENAME_REVIEW");
            File.Delete(restartedPaths.Source(saved,oldSection));File.Delete(restartedPaths.Source(saved,hostPath));
            Reject(()=>new WorkspaceOutputActions(cfg,restartedPaths).Open(saved,"OpenContainingFolder",Path.Combine(temporary,"outside")),"OUTPUT_LOCAL_ACTION");
            // Exercise actual retained approval and C# syntax validator; render and SQL
            // dependencies are deliberately unused in this isolated Resolve/FilePath test.
            const string repoPath="server/ptsOffice.Api/Modules/Departments/Data/DepartmentRepository.cs";
            Put(repoPath,"class DepartmentRepository { }\n");
            var currentRepo=reader.Read(saved,repoPath);
            var generatedRepo=Encoding.UTF8.GetBytes("class DepartmentRepository { int x; }\n");
            var c=new WorkspaceChange("repo","fresh.page.1100.B05",repoPath,"Conflict",currentRepo.Hash,WorkspaceSourceReader.Hash(generatedRepo),currentRepo.Text,Encoding.UTF8.GetString(generatedRepo),null,null);
            var preview=new WorkspaceChangeSet("preview",saved.WorkspaceId,saved.Revision,"fingerprint","plan",DateTimeOffset.UtcNow.AddMinutes(20),[c],[],Scope:"Project");
            var cache=new WorkspacePreviewCache();
            var generatedBytes=new Dictionary<string,byte[]>{{c.ChangeId,generatedRepo}};
            cache.AddOutput(new(new(saved.WorkspaceId,saved.Revision,new([],[])),saved,preview,"absent",new Dictionary<string,string?>(),generatedBytes,generatedBytes,OutputIntent:new()));
            var lifecycle=new GenerationOnlyOutputLifecycle(restartedService,restarted,restartedStore,new WorkspaceLockManager(env),null!,null!,reader,restartedPaths,manifests,snapshots,new ThreeWayComparisonService(),cache,new WorkspaceSourceValidator(env),journals,backups,executor,new());
            Require(lifecycle.FilePath(saved.WorkspaceId,"preview","fingerprint","repo")==restartedPaths.Source(saved,repoPath),"selected-file path resolved from retained ID");
            Reject(()=>lifecycle.FilePath(saved.WorkspaceId,"preview","fingerprint","../outside"),"OUTPUT_SELECTION");
            try { await lifecycle.ResolveAsync(new(saved.WorkspaceId,"preview","fingerprint",new("repo","ReviewedMerge","class {")),default);throw new Exception("Invalid merge accepted"); }
            catch(WorkspaceException ex) when(ex.Code=="SOURCE_VALIDATION") { }
            var reviewed=await lifecycle.ResolveAsync(new(saved.WorkspaceId,"preview","fingerprint",new("repo","ReviewedMerge","class DepartmentRepository { int reviewed; }\n")),default);
            Require(reviewed.PreviewId!="preview"&&reviewed.Changes.Single().Status=="Merge"&&reader.Read(saved,repoPath).Hash==currentRepo.Hash,"validated manual merge replaces approval, not output bytes");
            Reject(()=>cache.Get("preview",saved.WorkspaceId,"fingerprint"),"STALE_PREVIEW");
            Require(lifecycle.Export(saved.WorkspaceId,reviewed.PreviewId,reviewed.Fingerprint,"repo",null).Bytes.SequenceEqual(generatedRepo),"export remains exact generated bytes after manual merge review");
            File.Delete(restartedPaths.Source(saved,repoPath));
            Reject(()=>restartedService.ValidateBootstrap(saved),"BOOTSTRAP_CONTRACT");
            Reject(()=>restarted.Validate(new("Nested",Path.Combine(output,"child"),"GenerationOnly","LocalFolder")),"WORKSPACE_OUTPUT_OVERLAP");
            Reject(()=>restarted.Validate(new("Nonempty",output,"New")),"WORKSPACE_OUTPUT_OVERLAP");
            var nonempty=Path.Combine(temporary,"nonempty"); Directory.CreateDirectory(nonempty); File.WriteAllText(Path.Combine(nonempty,"keep.txt"),"keep");
            Reject(()=>restarted.Validate(new("Nonempty",nonempty,"GenerationOnly","LocalFolder")),"WORKSPACE_NOT_EMPTY");
            var managedRequest = new LocalWorkspaceRequest("Managed","","GenerationOnly","Managed").ToRegistration();
            var second = await restartedService.RegisterOutputAsync(managedRequest,true,_=>Task.FromResult(snapshot),default);
            Require(second.RootPath == Path.Combine(managed,second.WorkspaceId) && !Directory.EnumerateFileSystemEntries(second.RootPath).Any(),"server-owned managed folder");
            restarted.Select(second.WorkspaceId);
            Require(restarted.Status().ActiveWorkspace?.Mode=="GenerationOnly" && saved.WorkspaceId!=second.WorkspaceId,"isolated output sessions");
            Require(File.ReadAllText(Path.Combine(output,"developer.txt"))=="preserve","developer file preserved");
            restarted.Select(saved.WorkspaceId);
            await GenerationOnlyClosureChecks.RunAsync(root,saved,restartedPaths,snapshots,cache,lifecycle);
            await GenerationOnlyCrashChecks.RunAsync(root,saved,restartedStore,env,restartedPaths);
            // WDS-V1: actual registration and restoration with no path settings and no bootstrap pack.
            var portablePackage = Path.Combine(temporary, "portable package");
            var portableGenerator = Path.Combine(portablePackage, "SmartOffice-CodeGenerator");
            var portableServer = Path.Combine(portableGenerator, "Server");
            Directory.CreateDirectory(portableServer);
            File.WriteAllText(Path.Combine(portableGenerator, "package.json"), "{}");
            File.WriteAllText(Path.Combine(portableServer, "CodeGenerator.Api.csproj"), "<Project />");
            var portableEnv = new TestEnvironment(portableServer);
            var portableConfig = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
            {
                ["Workspaces:EnableFilesystem"] = "true", ["Workspaces:EnableLocalSetup"] = "true",
                ["Workspaces:RegistrationDirectory"] = "", ["Workspaces:GenerationOnlyManagedRoot"] = ""
            }).Build();
            var portableStore = new WorkspaceStore(portableEnv, portableConfig);
            var portablePaths = new WorkspacePathValidator(portableConfig, portableEnv, portableStore);
            var portableService = new WorkspaceService(portableStore, portablePaths, new WorkspaceManifestStore(portablePaths));
            var portableSetup = new LocalWorkspaceSetupService(portableStore, portablePaths, portableService);
            var portable = await portableService.RegisterOutputAsync(managedRequest,true,_=>Task.FromResult(snapshot),default);
            portableSetup.Select(portable.WorkspaceId);
            Require(portable.RootPath == Path.Combine(portablePackage,"Workspaces","Managed",portable.WorkspaceId),"blank configuration creates actual managed workspace");
            Require(!Directory.EnumerateFileSystemEntries(portable.RootPath).Any(),"default managed output remains empty");
            Require(portableStore.RegistrationDirectory == Path.Combine(portablePackage,"WorkspaceState"),"private state uses package sibling");
            var reopenedStore = new WorkspaceStore(portableEnv, portableConfig);
            var reopenedPaths = new WorkspacePathValidator(portableConfig, portableEnv, reopenedStore);
            var reopenedService = new WorkspaceService(reopenedStore, reopenedPaths, new WorkspaceManifestStore(reopenedPaths));
            Require(new LocalWorkspaceSetupService(reopenedStore,reopenedPaths,reopenedService).Status().ActiveWorkspace?.WorkspaceId == portable.WorkspaceId,"default managed workspace restores after reconstruction");
        }
        finally { Directory.Delete(temporary,true); }
    }
    internal static async Task RunLiveSqlAsync(string root)
    {
        var connection=Environment.GetEnvironmentVariable("GOW_TEST_SQL") ?? throw new InvalidOperationException("Set GOW_TEST_SQL for an isolated native SQL database.");
        var temp=Path.Combine(Path.GetTempPath(),"gow-live-capture-"+Guid.NewGuid().ToString("N"));Directory.CreateDirectory(temp);
        try
        {
            var server=Path.GetFullPath(Path.Combine(root,"Server"));var env=new TestEnvironment(server);
            var values=new Dictionary<string,string?> { ["Workspaces:EnableFilesystem"]="true",["Workspaces:EnableLocalSetup"]="true",["Workspaces:RegistrationDirectory"]=Path.Combine(temp,"state"),["ConnectionStrings:DefaultConnection"]=connection };
            var config=new ConfigurationBuilder().AddInMemoryCollection(values).Build();var store=new WorkspaceStore(env,config);var paths=new WorkspacePathValidator(config,env,store);
            var manifests=new WorkspaceManifestStore(paths);var service=new WorkspaceService(store,paths,manifests);var setup=new LocalWorkspaceSetupService(store,paths,service);
            var good=new GenerationMetadataReader(new CodeGenerator.Api.Data.DbConnectionFactory(config));
            var snapshot=await good.ReadProjectAsync();if(snapshot.Roots.Count==0)throw new Exception("No live metadata captured.");
            var badConnection=new Microsoft.Data.SqlClient.SqlConnectionStringBuilder(connection){ InitialCatalog="Missing_Gow_"+Guid.NewGuid().ToString("N"),ConnectTimeout=3 };
            var badConfig=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?> { ["ConnectionStrings:DefaultConnection"]=badConnection.ConnectionString }).Build();
            var bad=new GenerationMetadataReader(new CodeGenerator.Api.Data.DbConnectionFactory(badConfig));var destination=Path.Combine(temp,"output");
            var registration=new LocalWorkspaceRequest("Live capture",destination,WorkspaceModes.GenerationOnly,"LocalFolder").ToRegistration();
            try { await service.RegisterOutputAsync(registration,true,bad,default);throw new Exception("Invalid SQL database accepted."); }
            catch(WorkspaceException ex) when(ex.Code=="OUTPUT_METADATA_UNAVAILABLE") { }
            if(store.List().Count!=0 || store.ReadActiveId() is not null || Directory.Exists(destination))throw new Exception("Failed live SQL capture left partial workspace state.");
            Console.WriteLine("PASS native SQL: actual login/database failure leaves no output, registration or active workspace");
            var saved=await service.RegisterOutputAsync(registration,true,good,default);setup.Select(saved.WorkspaceId);
            if(Directory.EnumerateFileSystemEntries(destination).Any())throw new Exception("Bootstrap files copied into output.");
            Console.WriteLine("PASS native SQL: actual committed snapshot registers an empty output workspace without BootstrapSource");
            using var canceled=new CancellationTokenSource();canceled.Cancel();
            try { await service.RegisterOutputAsync(registration with { RootPath=Path.Combine(temp,"canceled") },true,good,canceled.Token);throw new Exception("Cancellation ignored."); }
            catch(OperationCanceledException) { }
            if(store.List().Count!=1 || Directory.Exists(Path.Combine(temp,"canceled")))throw new Exception("Canceled capture left workspace state.");
            Console.WriteLine("PASS native SQL: cancellation preserves existing workspace and creates no partial output");
            var journals=new WorkspaceTransactionJournal(paths);var backups=new WorkspaceBackupService(paths,journals);var snapshots=new GeneratedSnapshotStore(paths);
            var lifecycle=new GenerationOnlyOutputLifecycle(service,setup,store,new WorkspaceLockManager(env),new WorkspaceGenerationPreview(new CodeGenerator.Api.CodeGeneration.Engine.ModuleCodeGenerator(server)),good,new WorkspaceSourceReader(paths),paths,manifests,snapshots,new ThreeWayComparisonService(),new WorkspacePreviewCache(),new WorkspaceSourceValidator(env),journals,backups,new WorkspaceTransactionExecutor(journals),new());
            var preview=await lifecycle.PreviewAsync(saved.WorkspaceId,saved.Revision,new(IncludePageIds:[1100],SelectedPageIds:[1100],IncludeSql:false),default);
            if(!preview.CanExport || preview.CanPublish || preview.Files.Length!=26)throw new Exception("Native output preview with unconfigured bootstrap failed: "+string.Join(";",preview.Approval?.Diagnostics.Select(d=>d.Message) ?? []));
            Console.WriteLine("PASS native SQL: full GOW renderer/approval/export readiness without BootstrapSource configured; publication remains disabled");
            try { await lifecycle.PublishAsync(new(saved.WorkspaceId,"unused","unused",Guid.NewGuid().ToString("N"),[],[]),default);throw new Exception("Disabled publication accepted."); }
            catch(WorkspaceException ex) when(ex.Code=="OUTPUT_PUBLISH_DISABLED") { }
            Console.WriteLine("PASS native policy: disabled output-publication flag rejects filesystem publication");
        }
        finally { Directory.Delete(temp,true); }
    }
    private sealed class TestEnvironment(string root): IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "GOW.Tests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
