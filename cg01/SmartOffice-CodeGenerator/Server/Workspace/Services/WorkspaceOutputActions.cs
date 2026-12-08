using System.Diagnostics;

namespace CodeGenerator.Api.Projects;

// WorkspaceAccessFilter restricts the controller to an approved loopback development origin.
// No client-controlled executable, argument list, shell command or filesystem path is accepted.
public sealed class WorkspaceOutputActions(IConfiguration configuration, WorkspacePathValidator paths)
{
    private string? CodeExecutable => configuration["Workspaces:OutputVSCodeExecutable"];
    public object Capabilities(WorkspaceContext w) => new { openFolder=Allowed(w), openContainingFolder=Allowed(w), openVsCode=Allowed(w)&&ValidCode(), localHost=OperatingSystem.IsWindows() };
    private bool Allowed(WorkspaceContext w) => WorkspaceModes.IsOutput(w) && w.LocalApproval && OperatingSystem.IsWindows() && configuration.GetValue<bool>("Workspaces:EnableOutputWindowsActions");
    private bool ValidCode() => CodeExecutable is { } exe && Path.IsPathFullyQualified(exe) && Path.GetFileName(exe).Equals("Code.exe",StringComparison.OrdinalIgnoreCase) && File.Exists(exe);
    public void Open(WorkspaceContext w,string action,string? resolvedFile = null)
    {
        if (!Allowed(w)) throw new WorkspaceException("OUTPUT_LOCAL_ACTION","Windows actions are unavailable on this host. Copy the output path or download a ZIP.",403);
        var root=paths.Root(w.RootPath);
        if (!Directory.Exists(root)) throw new WorkspaceException("OUTPUT_LOCAL_ACTION","Output folder is unavailable.",409);
        string exe;
        if(action=="OpenFolder") exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
        else if(action=="OpenContainingFolder" && resolvedFile is not null)
        {
            if(!WorkspacePathValidator.IsWithin(resolvedFile,root)) throw new WorkspaceException("OUTPUT_LOCAL_ACTION","File outside output folder.",403);
            WorkspacePathValidator.CheckAncestors(resolvedFile);
            if(!File.Exists(resolvedFile)) throw new WorkspaceException("OUTPUT_LOCAL_ACTION","Save the generated file before opening its containing folder.",409);
            root=Path.GetDirectoryName(resolvedFile)!;
            exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe");
        }
        else if(action=="OpenVSCode" && ValidCode()) exe=CodeExecutable!;
        else throw new WorkspaceException("OUTPUT_LOCAL_ACTION","Unsupported or unconfigured Windows action.",403);
        WorkspacePathValidator.CheckAncestors(exe);
        var start=new ProcessStartInfo(exe){UseShellExecute=false};
        start.ArgumentList.Add(root);
        try { using var process=Process.Start(start) ?? throw new WorkspaceException("OUTPUT_LOCAL_ACTION","Could not start the configured Windows application."); }
        catch(System.ComponentModel.Win32Exception) { throw new WorkspaceException("OUTPUT_LOCAL_ACTION","Windows application could not be started. Copy the output path instead.",409); }
    }
}
