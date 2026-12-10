using System.Text.RegularExpressions;

namespace CodeGenerator.Api.CodeGeneration.Output;

internal sealed class GeneratedOutputPathPolicy(string serverRoot)
{
    internal const string Manifest = "generation-manifest.json";
    internal string Root { get; } = Path.Combine(Path.GetFullPath(serverRoot), "GeneratedOutput");
    internal static bool IsRunId(string? runId) => runId is { Length: <= 255 } && Regex.IsMatch(runId,
        @"\A[A-Za-z][A-Za-z0-9]*-[0-9]{8}-[0-9]{6}-[a-f0-9]{32}\z", RegexOptions.CultureInvariant);
    internal static void ValidateRunId(string runId)
    {
        if (!IsRunId(runId)) throw new ArgumentException("Invalid generation run identity.");
    }
    // No relative input is combined before the existing strict writer grammar is applied.
    internal static void ValidateFile(string relativePath)
    {
        if (relativePath == Manifest) return;
        try { PrivateOutputWriter.ValidateRelativePath(relativePath); }
        catch (InvalidOperationException) { throw new ArgumentException("Invalid generated file path."); }
    }
    internal string RunDirectory(string runId)
    {
        ValidateRunId(runId);
        RequireDirectory(Root);
        var run = Path.Combine(Root, runId);
        RequireDirectory(run);
        return run;
    }
    internal string FilePath(string runId, string relativePath)
    {
        ValidateFile(relativePath);
        var current = RunDirectory(runId);
        var parts = relativePath.Split('/');
        foreach (var part in parts[..^1])
        {
            current = Path.Combine(current, part);
            RequireDirectory(current);
        }
        current = Path.Combine(current, parts[^1]);
        var attributes = File.GetAttributes(current);
        if ((attributes & (FileAttributes.ReparsePoint | FileAttributes.Directory | FileAttributes.Device)) != 0)
            throw new InvalidDataException("Generated file must be a regular, unlinked file.");
        return current;
    }
    internal static void RequireDirectory(string path)
    {
        var attributes = File.GetAttributes(path);
        if (!attributes.HasFlag(FileAttributes.Directory) || attributes.HasFlag(FileAttributes.ReparsePoint))
            throw new InvalidDataException("Generated output directories must not be linked.");
    }
}
