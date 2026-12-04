using System.Text.Json;
using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Templating;

public sealed class TemplateRepository
{
    private readonly string _root;
    private readonly Dictionary<string, string> _templates;
    private readonly AsyncLocal<IReadOnlyDictionary<string, string>?> _snapshot = new();
    public string Version { get; }
    public IDisposable Capture()
    {
        var previous = _snapshot.Value;
        if (previous is null)
            _snapshot.Value = _templates.Keys.OrderBy(k => k, StringComparer.Ordinal)
                .ToDictionary(k => k, ReadLive, StringComparer.Ordinal);
        return new SnapshotScope(() => _snapshot.Value = previous);
    }
    public void VerifyCapturedSources()
    {
        if (_snapshot.Value is { } snapshot && snapshot.Any(item => ReadLive(item.Key) != item.Value))
            throw new GenerationException("STALE_PLAN", "Templates changed during generation. Rebuild the plan.");
    }
    private sealed class SnapshotScope(Action restore) : IDisposable
    {
        public void Dispose() => restore();
    }
    public TemplateRepository(IHostEnvironment environment) : this(environment.ContentRootPath) { }
    public TemplateRepository(string contentRoot)
    {
        _root = Path.GetFullPath(Path.Combine(contentRoot, "Templates", "SmartOffice"));
        using var doc = JsonDocument.Parse(File.ReadAllText(Path.Combine(_root, "manifest.json")));
        Version = doc.RootElement.GetProperty("version").GetString()!;
        _templates = doc.RootElement.GetProperty("artifacts").EnumerateArray().ToDictionary(
            x => x.GetProperty("templateKey").GetString()!, x => x.GetProperty("template").GetString()!);
    }
    public string Read(string key) => _snapshot.Value is { } snapshot
        ? snapshot.TryGetValue(key, out var content) ? content : throw new GenerationException("TEMPLATE_KEY", "Unknown template key.")
        : ReadLive(key);

    private string ReadLive(string key)
    {
        if (!_templates.TryGetValue(key, out var relative)) throw new GenerationException("TEMPLATE_KEY", "Unknown template key.");
        var path = Path.GetFullPath(Path.Combine(_root, relative));
        if (!path.StartsWith(_root + Path.DirectorySeparatorChar, StringComparison.Ordinal) || Path.GetExtension(path) != ".sbn")
            throw new GenerationException("TEMPLATE_PATH", "Template is outside the approved pack.");
        var info = new FileInfo(path);
        if (!info.Exists || info.Length > 256000) throw new GenerationException("TEMPLATE_FILE", "Missing or oversized template.");
        for (FileSystemInfo? current = info; current is not null && current.FullName != _root; current = current is FileInfo file ? file.Directory : ((DirectoryInfo)current).Parent)
            if (current.LinkTarget is not null) throw new GenerationException("TEMPLATE_LINK", "Template symlinks are not permitted.");
        return File.ReadAllText(path);
    }
}
