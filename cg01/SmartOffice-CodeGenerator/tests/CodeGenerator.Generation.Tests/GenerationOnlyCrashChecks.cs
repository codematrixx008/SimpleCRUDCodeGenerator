using System.Diagnostics;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

// Actual child-process death: Apply cannot run its catch/finally recovery. The
// parent creates a fresh journal/executor and verifies durable recovery.
internal static class GenerationOnlyCrashChecks
{
    private sealed record Job(WorkspaceContext Workspace,string ContentRoot,string RegistrationDirectory,string TransactionId,int CrashAfterWrite);
    internal static async Task RunAsync(string root,WorkspaceContext w,WorkspaceStore store,IHostEnvironment env,WorkspacePathValidator paths)
    {
        var sources=new WorkspaceSourceReader(paths);var manifests=new WorkspaceManifestStore(paths);var snapshots=new GeneratedSnapshotStore(paths);
        const string relative="client/src/modules/departments/ids.ts";
        var original=sources.Read(w,relative);var originalManifest=File.ReadAllBytes(paths.State(w,".codegen/manifest.json"));
        var membershipPath=paths.State(w,FreshWorkspacePolicy.OutputMembership);var originalMembership=File.Exists(membershipPath)?File.ReadAllBytes(membershipPath):null;
        foreach(var point in new[]{0,2})
        {
            var bytes=Encoding.UTF8.GetBytes(original.Text+"\n// native process crash probe\n");var hash=WorkspaceSourceReader.Hash(bytes);snapshots.Write(w,bytes);
            var manifest=manifests.Read(w);var artifacts=new Dictionary<string,ManifestArtifact>(manifest.Artifacts,StringComparer.Ordinal);
            var owned=artifacts["fresh.page.1100.R01"];artifacts[owned.ArtifactId]=owned with { GeneratedHash=hash,AppliedHash=hash };
            var writes=new WorkspaceWrite[]{new(relative,bytes,original.Hash),new(".codegen/manifest.json",JsonSerializer.SerializeToUtf8Bytes(manifest with { Artifacts=artifacts },WorkspaceStore.Json),WorkspaceSourceReader.Hash(originalManifest)),
                new(FreshWorkspacePolicy.OutputMembership,JsonSerializer.SerializeToUtf8Bytes(new[]{1100,1700}),originalMembership is null?null:WorkspaceSourceReader.Hash(originalMembership))};
            var journals=new WorkspaceTransactionJournal(paths);var backups=new WorkspaceBackupService(paths,journals);var transaction=backups.Prepare(w,Guid.NewGuid().ToString("N"),new string('d',64),writes,scope:FreshWorkspacePolicy.OutputScope);
            var jobPath=Path.Combine(Path.GetTempPath(),"gow-crash-job-"+Guid.NewGuid().ToString("N")+".json");
            try
            {
                File.WriteAllText(jobPath,JsonSerializer.Serialize(new Job(w,env.ContentRootPath,store.RegistrationDirectory,transaction.TransactionId,point)));
                var runtime=new DirectoryInfo(RuntimeEnvironment.GetRuntimeDirectory()).Parent!.Parent!.Parent!.FullName;
                var command=new ProcessStartInfo(Path.Combine(runtime,OperatingSystem.IsWindows()?"dotnet.exe":"dotnet")){UseShellExecute=false,RedirectStandardOutput=true,RedirectStandardError=true};
                foreach(var argument in new[]{Assembly.GetExecutingAssembly().Location,root,"--gow-crash-child",jobPath})command.ArgumentList.Add(argument);
                using var child=Process.Start(command) ?? throw new Exception("Crash child did not start.");
                await child.WaitForExitAsync().WaitAsync(TimeSpan.FromSeconds(30));
                if(child.ExitCode==0 || new WorkspaceTransactionJournal(paths).Read(w,transaction.TransactionId)?.State!="Pending" || sources.Read(w,relative).Hash!=hash)
                    throw new Exception("Child did not leave the expected durable interrupted operation: "+await child.StandardError.ReadToEndAsync());
                if(point==0)
                {
                    File.AppendAllText(paths.Source(w,relative),"// developer after crash\n");var developer=sources.Read(w,relative).Hash;
                    try { new WorkspaceTransactionExecutor(new WorkspaceTransactionJournal(paths)).RecoverPending(w);throw new Exception("Recovery overwrote developer changes."); }
                    catch(WorkspaceException ex) when(ex.Code=="RECOVERY_CONFLICT") { }
                    if(sources.Read(w,relative).Hash!=developer)throw new Exception("Developer edit changed during conflicted recovery.");
                    File.WriteAllBytes(paths.Source(w,relative),bytes);
                }
                new WorkspaceTransactionExecutor(new WorkspaceTransactionJournal(paths)).RecoverPending(w);
                if(sources.Read(w,relative).Hash!=original.Hash || !File.ReadAllBytes(paths.State(w,".codegen/manifest.json")).SequenceEqual(originalManifest) ||
                    !(originalMembership is null?!File.Exists(membershipPath):File.ReadAllBytes(membershipPath).SequenceEqual(originalMembership)))throw new Exception("Restart recovery did not restore source and state exactly.");
                Console.WriteLine("PASS native process death/restart recovery after "+(point==0?"source write; developer conflict preserved":"source and ownership/membership writes"));
            }
            finally { File.Delete(jobPath); }
        }
    }
    internal static void RunChild(string jobPath)
    {
        if(!Path.GetFileName(jobPath).StartsWith("gow-crash-job-",StringComparison.Ordinal))throw new ArgumentException("Expected an isolated crash-test job.");
        var job=JsonSerializer.Deserialize<Job>(File.ReadAllText(jobPath))!;
        var cfg=new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>{["Workspaces:EnableFilesystem"]="true",["Workspaces:EnableLocalSetup"]="true",["Workspaces:RegistrationDirectory"]=job.RegistrationDirectory}).Build();
        var env=new TestEnvironment(job.ContentRoot);var store=new WorkspaceStore(env,cfg);var paths=new WorkspacePathValidator(cfg,env,store);var journals=new WorkspaceTransactionJournal(paths);
        var journal=journals.Read(job.Workspace,job.TransactionId) ?? throw new Exception("Missing crash journal.");
        new WorkspaceTransactionExecutor(journals).Apply(job.Workspace,journal,default,i=>{if(i==job.CrashAfterWrite)Process.GetCurrentProcess().Kill();});
        throw new Exception("Crash injection was not reached.");
    }
    private sealed class TestEnvironment(string root):IHostEnvironment
    {
        public string EnvironmentName {get;set;}=Environments.Development;public string ApplicationName {get;set;}="CrashCheck";public string ContentRootPath {get;set;}=root;
        public IFileProvider ContentRootFileProvider {get;set;}=new NullFileProvider();
    }
}
