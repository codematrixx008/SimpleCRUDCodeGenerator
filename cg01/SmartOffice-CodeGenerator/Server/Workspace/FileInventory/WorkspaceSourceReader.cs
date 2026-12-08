using System.Security.Cryptography;
using CodeGenerator.Api.Generation.Registry;
using System.Text;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Diff;

public sealed record WorkspaceSource(byte[]? Bytes, string? Hash, string? Text, bool Bom, string Newline)
{
    public bool Exists => Bytes is not null;
}

public sealed class WorkspaceSourceReader(WorkspacePathValidator paths, WorkspaceFileIndex? index = null)
{
    public const int MaximumFileBytes = 2_000_000;
    private static readonly UTF8Encoding Utf8 = new(false, true);
    public static string Hash(byte[] bytes) => Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant();

    public WorkspaceSource Read(WorkspaceContext workspace, string relative, bool reference = false)
    {
        var path = reference ? paths.Reference(workspace, relative) : paths.Source(workspace, relative);
        return ReadPath(path, relative);
    }

    // Advisory read for display/preview only. Every Apply and recovery continues using Read.
    internal WorkspaceSource ReadForPreview(WorkspaceContext workspace, string relative)
    {
        var path = paths.Source(workspace, relative);
        return (workspace.Mode == "Existing" || WorkspaceModes.IsOutput(workspace)) && index is not null
            ? index.Read(workspace.RootPath, path, () => ReadPath(path, relative)) : ReadPath(path, relative);
    }

    internal void InvalidatePreviewIndex() => index?.InvalidateAll();

    private static WorkspaceSource ReadPath(string path, string relative)
    {
        if (Directory.Exists(path)) throw new WorkspaceException("SOURCE_DIRECTORY", "An artifact path is a directory.");
        if (!File.Exists(path)) return new(null, null, null, false, "\n");
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (stream.Length > MaximumFileBytes) throw new WorkspaceException("SOURCE_SIZE", "Source exceeds the file size limit.");
        var bytes = new byte[checked((int)stream.Length)];
        stream.ReadExactly(bytes);
        return ArtifactFilePolicy.Kind(relative) == ArtifactContentKind.Binary
            ? new(bytes, Hash(bytes), null, false, "\n") : Decode(bytes);
    }

    public static WorkspaceSource Decode(byte[] bytes)
    {
        var bom = bytes.AsSpan().StartsWith(new byte[] { 0xef, 0xbb, 0xbf });
        string text;
        try { text = Utf8.GetString(bytes, bom ? 3 : 0, bytes.Length - (bom ? 3 : 0)); }
        catch (DecoderFallbackException) { throw new WorkspaceException("SOURCE_ENCODING", "Only valid UTF-8 source can be synchronized."); }
        if (text.Contains('\0')) throw new WorkspaceException("SOURCE_BINARY", "Binary source cannot be synchronized.");
        var normalized = text.Replace("\r\n", "");
        if (normalized.Contains('\r') || (text.Contains("\r\n") && normalized.Contains('\n')))
            throw new WorkspaceException("SOURCE_NEWLINES", "Normalize mixed source newlines before synchronization.");
        return new(bytes, Hash(bytes), text, bom, text.Contains("\r\n") ? "\r\n" : "\n");
    }

    public static byte[] Encode(string text, WorkspaceSource format)
    {
        var normalized = text.Replace("\r\n", "\n").Replace("\n", format.Newline);
        return (format.Bom ? new UTF8Encoding(true).GetPreamble() : []).Concat(Utf8.GetBytes(normalized)).ToArray();
    }
}
