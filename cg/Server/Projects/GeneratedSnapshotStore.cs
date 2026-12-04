using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Projects;

public sealed class GeneratedSnapshotStore(WorkspacePathValidator paths, WorkspaceCapacityLimits? limits = null)
{
    public byte[] Read(WorkspaceContext workspace, string hash)
    {
        if (!WorkspaceManifestStore.ValidHash(hash)) throw new WorkspaceException("SNAPSHOT_HASH", "Invalid snapshot hash.");
        var path = paths.State(workspace, ".codegen/snapshots/" + hash);
        if (!File.Exists(path) || new FileInfo(path).Length > WorkspaceSourceReader.MaximumFileBytes)
            throw new WorkspaceException("SNAPSHOT_MISSING", "The generated ancestor is missing; restore state before merging.");
        var bytes = File.ReadAllBytes(path);
        if (WorkspaceSourceReader.Hash(bytes) != hash) throw new WorkspaceException("SNAPSHOT_CORRUPT", "Generated ancestor hash does not match.");
        return bytes;
    }

    public void Write(WorkspaceContext workspace, byte[] bytes)
    {
        ValidatePending(workspace, [bytes]);
        var hash = WorkspaceSourceReader.Hash(bytes);
        var relative = ".codegen/snapshots/" + hash;
        var path = paths.State(workspace, relative);
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        paths.State(workspace, relative);
        if (File.Exists(path)) { _ = Read(workspace, hash); return; }
        WorkspaceStore.AtomicBytes(path, bytes);
    }
    public void ValidatePending(WorkspaceContext workspace, IEnumerable<byte[]> pending)
    {
        var directory = paths.State(workspace, ".codegen/snapshots");
        var inventory = Directory.Exists(directory)
            ? Directory.EnumerateFiles(directory).Take(WorkspaceCapacity.MaximumArtifacts + 1).Select(p => new FileInfo(p)).ToArray()
            : [];
        var additions = new List<byte[]>();
        foreach (var group in pending.GroupBy(WorkspaceSourceReader.Hash))
        {
            var bytes = group.First();
            if (bytes.Length > WorkspaceSourceReader.MaximumFileBytes)
                throw new WorkspaceException("SNAPSHOT_SIZE", "Generated ancestor exceeds the supported reader capacity.");
            var existing = paths.State(workspace, ".codegen/snapshots/" + group.Key);
            if (File.Exists(existing)) _ = Read(workspace, group.Key);
            else additions.Add(bytes);
        }
        var capacity = limits ?? new();
        if (inventory.Length + additions.Count > capacity.Artifacts || inventory.Sum(file => file.Length) + additions.Sum(bytes => (long)bytes.Length) > capacity.SnapshotBytes)
            throw new WorkspaceException("SNAPSHOT_RETENTION", "Snapshot capacity exceeded before staging. Archive reviewed unreferenced history before continuing.");
    }

}
