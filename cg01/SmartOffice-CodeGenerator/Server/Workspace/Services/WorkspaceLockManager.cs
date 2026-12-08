using System.Collections.Concurrent;
using CodeGenerator.Api.Output.Diff;
using System.Text;

namespace CodeGenerator.Api.Projects;

public sealed class WorkspaceLockManager(IHostEnvironment environment)
{
    private static readonly ConcurrentDictionary<string, SemaphoreSlim> Gates = new(StringComparer.OrdinalIgnoreCase);

    public async Task<IDisposable> AcquireAsync(WorkspaceContext workspace, CancellationToken ct)
    {
        var gate = Gates.GetOrAdd(workspace.RootPath, _ => new(1, 1));
        if (!await gate.WaitAsync(TimeSpan.FromSeconds(15), ct))
            throw new WorkspaceException("WORKSPACE_BUSY", "Another workspace operation is active.", 409);
        try
        {
            var directory = Path.Combine(environment.ContentRootPath, "App_Data", "workspace-locks");
            WorkspacePathValidator.CheckAncestors(directory);
            Directory.CreateDirectory(directory);
            var name = WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(workspace.RootPath.ToUpperInvariant()));
            var stream = new FileStream(Path.Combine(directory, name + ".lock"), FileMode.OpenOrCreate,
                FileAccess.ReadWrite, FileShare.None);
            return new Lease(stream, gate);
        }
        catch { gate.Release(); throw; }
    }

    private sealed class Lease(FileStream stream, SemaphoreSlim gate) : IDisposable
    {
        private int _disposed;
        public void Dispose()
        {
            if (Interlocked.Exchange(ref _disposed, 1) != 0) return;
            stream.Dispose();
            gate.Release();
        }
    }
}
