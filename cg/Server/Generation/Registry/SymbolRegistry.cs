using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Generation.Registry;

public enum SymbolKind { Type, Runtime }
public sealed record SymbolDescriptor(string SymbolId, string ExportedName, SymbolKind Kind,
    string? ArtifactId = null, string? Package = null, bool DefaultExport = false, string? Namespace = null, bool DirectoryImport = false);
public sealed record SymbolReference(string SymbolId, bool TypeOnly = false, string? LocalName = null);

public sealed class SymbolRegistry
{
    private readonly Dictionary<string, SymbolDescriptor> _entries = new(StringComparer.Ordinal);
    public IReadOnlyCollection<SymbolDescriptor> Entries => _entries.Values;
    public void Add(SymbolDescriptor symbol)
    {
        TypeScriptLiteralSerializer.Identifier(symbol.ExportedName);
        if (!_entries.TryAdd(symbol.SymbolId, symbol))
            throw new GenerationException("SYMBOL_COLLISION", $"Duplicate symbol {symbol.SymbolId}.");
    }
    public SymbolDescriptor Get(string id) => _entries.TryGetValue(id, out var result) ? result :
        throw new GenerationException("SYMBOL_MISSING", $"Symbol {id} is not registered.");
}
