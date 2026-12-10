using System.Text;
using CodeGenerator.Api.CodeGeneration.Output;

namespace CodeGenerator.Api.CodeGeneration.Formatting;

// Final artifact boundary: after all rendering/assembly/ownership merging, before
// hashing or creating any output directory. Never rewrite previously published files.
internal sealed class GeneratedSourceFormatter(string projectRoot)
{
    internal async Task<IReadOnlyList<GeneratedFile>> FormatAsync(IReadOnlyList<GeneratedFile> files, CancellationToken ct)
    {
        var result = files.ToArray();
        var frontend = new List<int>();
        long total = 0;
        for (var i = 0; i < result.Length; i++)
        {
            ct.ThrowIfCancellationRequested();
            var file = result[i];
            var bytes = Encoding.UTF8.GetByteCount(file.Content);
            if (bytes > PrivateOutputWriter.MaximumFileBytes || (total += bytes) > PrivateOutputWriter.MaximumPlanBytes)
                throw new InvalidOperationException("Raw generated source capacity exceeded.");
            if (file.RelativePath.EndsWith(".cs", StringComparison.Ordinal))
                result[i] = file with { Content = CSharpSourceFormatter.Format(file.Content, file.RelativePath, ct) };
            else if (file.RelativePath.EndsWith(".ts", StringComparison.Ordinal) || file.RelativePath.EndsWith(".tsx", StringComparison.Ordinal))
                frontend.Add(i);
            else throw new InvalidOperationException("Unsupported source formatting extension: " + file.RelativePath);
        }
        var formatted = await TypeScriptSourceFormatter.FormatAsync(projectRoot, frontend.Select(i => result[i]).ToArray(), ct);
        for (var i = 0; i < frontend.Count; i++)
            result[frontend[i]] = result[frontend[i]] with { Content = formatted[i] };
        return result;
    }
}
