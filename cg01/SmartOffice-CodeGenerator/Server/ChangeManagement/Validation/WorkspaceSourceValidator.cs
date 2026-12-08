using CodeGenerator.Api.Generation.Registry;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using System.Xml;
using System.Diagnostics;
using System.Text.Json;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Validators;

/// <summary>Parse with the generator's TypeScript compiler, never execute workspace scripts or configuration.</summary>
public sealed class WorkspaceSourceValidator(IHostEnvironment environment)
{
    private readonly System.Collections.Concurrent.ConcurrentDictionary<string, byte> _validated = new();

    public async Task ValidateAsync(string relativePath, string content, CancellationToken ct, string? expectedImport = null, string? previousImport = null)
    {
        ct.ThrowIfCancellationRequested();
        var key = ValidationKey(relativePath, content, expectedImport, previousImport);
        if (_validated.ContainsKey(key)) return;
        await ValidateCoreAsync(relativePath, content, ct, expectedImport, previousImport);
        if (_validated.Count >= WorkspaceCapacity.MaximumArtifacts) _validated.Clear();
        _validated.TryAdd(key, 0);
    }

    public async Task ValidateBatchAsync(IEnumerable<(string Path, string Content)> sources, CancellationToken ct)
    {
        var scripts = new List<(string Path, string Content)>();
        foreach (var source in sources)
        {
            ArtifactFilePolicy.Validate(source.Path);
            if (ArtifactFilePolicy.Language(source.Path) != ArtifactLanguage.TypeScript)
                await ValidateAsync(source.Path, source.Content, ct);
            else if (!_validated.ContainsKey(ValidationKey(source.Path, source.Content, null, null))) scripts.Add(source);
        }
        foreach (var batch in ScriptBatches(scripts))
        {
            await RunTypeScriptAsync(batch.Select(source => new { path = source.Path, content = source.Content }).ToArray(), ct);
            if (_validated.Count + batch.Length > WorkspaceCapacity.MaximumArtifacts) _validated.Clear();
            foreach (var source in batch) _validated.TryAdd(ValidationKey(source.Path, source.Content, null, null), 0);
        }
    }

    private static IEnumerable<(string Path, string Content)[]> ScriptBatches(IEnumerable<(string Path, string Content)> sources)
    {
        var batch = new List<(string Path, string Content)>();
        long bytes = 0;
        foreach (var source in sources)
        {
            // JSON escaping can use six characters per source character; retain headroom below the trusted script's input cap.
            var estimate = 6L * (source.Path.Length + source.Content.Length) + 100;
            if (batch.Count > 0 && (batch.Count == 100 || bytes + estimate > 12_000_000))
            {
                yield return batch.ToArray();
                batch.Clear();
                bytes = 0;
            }
            batch.Add(source);
            bytes += estimate;
        }
        if (batch.Count > 0) yield return batch.ToArray();
    }

    private static string ValidationKey(string relativePath, string content, string? expectedImport, string? previousImport) =>
        CodeGenerator.Api.Generation.Planners.GenerationPlanner.Fingerprint(new { relativePath, content, expectedImport, previousImport });

    private async Task ValidateCoreAsync(string relativePath, string content, CancellationToken ct, string? expectedImport, string? previousImport)
    {
        ArtifactFilePolicy.Validate(relativePath);
        switch (ArtifactFilePolicy.Language(relativePath))
        {
            case ArtifactLanguage.CSharp:
                if (CSharpSyntaxTree.ParseText(content, cancellationToken: ct).GetDiagnostics(ct).Any(d => d.Severity == DiagnosticSeverity.Error))
                    throw new WorkspaceException("SOURCE_VALIDATION", "C# source contains syntax errors.");
                return;
            case ArtifactLanguage.Json:
                try
                {
                    using var document = JsonDocument.Parse(content, new JsonDocumentOptions
                    {
                        CommentHandling = Path.GetFileName(relativePath).StartsWith("tsconfig", StringComparison.Ordinal) ? JsonCommentHandling.Skip : JsonCommentHandling.Disallow,
                        AllowTrailingCommas = Path.GetFileName(relativePath).StartsWith("tsconfig", StringComparison.Ordinal)
                    });
                }
                catch (JsonException) { throw new WorkspaceException("SOURCE_VALIDATION", "JSON source is invalid."); }
                return;
            case ArtifactLanguage.Xml:
                try
                {
                    using var reader = XmlReader.Create(new StringReader(content), new XmlReaderSettings { DtdProcessing = DtdProcessing.Prohibit, XmlResolver = null });
                    while (reader.Read()) ct.ThrowIfCancellationRequested();
                }
                catch (XmlException) { throw new WorkspaceException("SOURCE_VALIDATION", "XML source is invalid or contains a prohibited DTD."); }
                return;
            case ArtifactLanguage.Sql:
                SqlReviewSourceValidator.Validate(relativePath, content, ct);
                return;
            case ArtifactLanguage.Binary:
            case ArtifactLanguage.Text:
                return;
        }
        await RunTypeScriptAsync(new { path = relativePath, content, expectedImport, previousImport }, ct);
    }

    private async Task RunTypeScriptAsync(object payload, CancellationToken ct)
    {
        var script = Path.GetFullPath(Path.Combine(environment.ContentRootPath, "..", "scripts", "validate-workspace-source.cjs"));
        using var process = new Process
        {
            StartInfo = new ProcessStartInfo("node")
            {
                UseShellExecute = false,
                RedirectStandardInput = true,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            }
        };
        process.StartInfo.ArgumentList.Add(script);
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(15));
        var started = false;
        try
        {
            process.Start();
            started = true;
            var output = process.StandardOutput.ReadToEndAsync(timeout.Token);
            var error = process.StandardError.ReadToEndAsync(timeout.Token);
            await process.StandardInput.WriteAsync(JsonSerializer.Serialize(payload).AsMemory(), timeout.Token);
            process.StandardInput.Close();
            await process.WaitForExitAsync(timeout.Token);
            var report = await output;
            _ = await error;
            if (process.ExitCode != 0 || report.Trim() != "OK")
                throw new WorkspaceException("SOURCE_VALIDATION", "TypeScript parsing failed or compiler unavailable. Resolve the source before apply.");
        }
        catch (System.ComponentModel.Win32Exception)
        {
            throw new WorkspaceException("SOURCE_COMPILER", "Install Node and the generator TypeScript dependencies before synchronizing source.");
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new WorkspaceException("SOURCE_COMPILER_TIMEOUT", "Source validation exceeded its time limit.");
        }
        finally { if (started && !process.HasExited) process.Kill(true); }
    }
}
