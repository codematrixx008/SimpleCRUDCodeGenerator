using System.ComponentModel;
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Output;

namespace CodeGenerator.Api.CodeGeneration.Formatting;

internal static class TypeScriptSourceFormatter
{
    internal static async Task<string[]> FormatAsync(string projectRoot, GeneratedFile[] files, CancellationToken ct)
    {
        if (files.Length == 0) return [];
        var script = Path.Combine(projectRoot, "scripts", "format-generated-source.mjs");
        if (!File.Exists(script)) throw new InvalidOperationException("Generated source formatter script missing. Use the complete GCF-V1 source installation.");
        var start = new ProcessStartInfo
        {
            FileName = "node", WorkingDirectory = projectRoot, UseShellExecute = false,
            RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8, CreateNoWindow = true
        };
        start.ArgumentList.Add(script);
        using var process = new Process { StartInfo = start };
        try { if (!process.Start()) throw new InvalidOperationException("Cannot start generated source formatter."); }
        catch (Win32Exception ex) { throw new InvalidOperationException("Node.js is required for generation formatting. Install Node.js, run npm ci --include=dev at the Code Generator root and restart the API.", ex); }
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromMinutes(3));
        var token = timeout.Token;
        var stdout = process.StandardOutput.ReadToEndAsync(token);
        var stderr = process.StandardError.ReadToEndAsync(token);
        try
        {
            var input = JsonSerializer.Serialize(files.Select(f => new { path = f.RelativePath, source = f.Content }));
            await process.StandardInput.WriteAsync(input.AsMemory(), token);
            process.StandardInput.Close();
            await process.WaitForExitAsync(token);
            var output = await stdout;
            var diagnostic = await stderr;
            if (process.ExitCode != 0)
                throw new InvalidOperationException("Generated TypeScript formatting failed: " + diagnostic.Trim()[..Math.Min(diagnostic.Trim().Length, 1600)]);
            var result = JsonSerializer.Deserialize<string[]>(output);
            if (result is null || result.Length != files.Length || result.Any(string.IsNullOrWhiteSpace))
                throw new InvalidOperationException("Generated source formatter returned an invalid inventory.");
            return result;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new InvalidOperationException("Generated source formatting exceeded its three-minute limit. No new run was published.");
        }
        catch (JsonException ex) { throw new InvalidOperationException("Generated source formatter returned invalid JSON.", ex); }
        catch (IOException ex) { throw new InvalidOperationException("Generated source formatter communication failed. Verify Node.js and run npm ci --include=dev in the Code Generator root.", ex); }
        finally
        {
            if (!process.HasExited)
            {
                try { process.Kill(entireProcessTree: true); }
                catch (InvalidOperationException) { }
                catch (Win32Exception) { }
            }
        }
    }
}
