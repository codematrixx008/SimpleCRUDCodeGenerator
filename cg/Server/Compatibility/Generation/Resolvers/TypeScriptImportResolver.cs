using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed record ResolvedImport(string Specifier, string Name, bool TypeOnly, bool DefaultExport, string? LocalName = null, string? SymbolId = null)
{
    public string BindingName => LocalName ?? Name;
}

public static class TypeScriptImportResolver
{
    public static string Relative(string from, string to)
    {
        ArtifactRegistry.ValidatePath(from);
        ArtifactRegistry.ValidatePath(to);
        var left = from.Split('/')[..^1];
        var right = to.Split('/');
        var common = 0;
        while (common < left.Length && common < right.Length && left[common] == right[common]) common++;
        var relative = string.Concat(Enumerable.Repeat("../", left.Length - common)) + string.Join('/', right[common..]);
        if (relative.EndsWith(".tsx", StringComparison.Ordinal)) relative = relative[..^4];
        else if (relative.EndsWith(".ts", StringComparison.Ordinal)) relative = relative[..^3];
        return relative.StartsWith("../", StringComparison.Ordinal) ? relative : "./" + relative;
    }

    public static IReadOnlyList<ResolvedImport> Resolve(ArtifactDescriptor consumer, IEnumerable<SymbolReference> references,
        ArtifactRegistry artifacts, SymbolRegistry symbols, bool allocateAliases = false, IEnumerable<string>? localDeclarations = null)
    {
        var result = new List<ResolvedImport>();
        var names = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var local in symbols.Entries.Where(s => s.ArtifactId == consumer.ArtifactId).Select(s => s.ExportedName)
            .Concat(localDeclarations ?? []).Distinct(StringComparer.Ordinal))
            names.Add(TypeScriptLiteralSerializer.Identifier(local), "<local declaration>");
        var groups = references.GroupBy(r => r.SymbolId, StringComparer.Ordinal).ToArray();
        // Preserve established import order for current templates. Opt-in allocation reserves every requested name
        // and uses stable symbol order, so new typed renderers can bind the resulting names deterministically.
        var reserved = groups.SelectMany(g => g.Select(r => r.LocalName ?? symbols.Get(g.Key).ExportedName)).ToHashSet(StringComparer.Ordinal);
        foreach (var group in allocateAliases ? groups.OrderByDescending(g => g.Any(r => r.LocalName is not null)).ThenBy(g => g.Key, StringComparer.Ordinal).ToArray() : groups)
        {
            var symbol = symbols.Get(group.Key);
            var typeOnly = group.All(r => r.TypeOnly);
            if (!typeOnly && symbol.Kind == SymbolKind.Type)
                throw new GenerationException("SYMBOL_KIND", $"{symbol.SymbolId} cannot be imported as a runtime value.");
            if (symbol.ArtifactId == consumer.ArtifactId)
            {
                if (group.Any(r => r.LocalName is not null && r.LocalName != symbol.ExportedName))
                    throw new GenerationException("IMPORT_COLLISION", $"Same-file symbol {symbol.SymbolId} cannot be renamed through an import.");
                continue;
            }
            var specifier = symbol.Package ?? (symbol.ArtifactId is { } id ? Relative(consumer.RelativePath, artifacts.Get(id).RelativePath) :
                throw new GenerationException("SYMBOL_LOCATION", $"No location for {symbol.SymbolId}."));
            if (symbol.DirectoryImport)
            {
                if (!specifier.EndsWith("/index", StringComparison.Ordinal)) throw new GenerationException("IMPORT_BARREL", "Directory import requires an explicit index entry.");
                specifier = specifier[..^6];
                if (specifier.Length == 0 || specifier == ".") specifier = "./";
            }
            var aliases = group.Select(r => r.LocalName ?? symbol.ExportedName).Distinct(StringComparer.Ordinal).ToArray();
            if (aliases.Length != 1) throw new GenerationException("IMPORT_COLLISION", $"Conflicting local names for {symbol.SymbolId}.");
            var local = TypeScriptLiteralSerializer.Identifier(aliases[0]);
            if (names.TryGetValue(local, out var previous) && previous != symbol.SymbolId)
            {
                if (!allocateAliases || group.Any(r => r.LocalName is not null))
                    throw new GenerationException("IMPORT_COLLISION", $"Ambiguous local name {local}; declare an explicit local alias for {symbol.SymbolId} and use it in the typed renderer.");
                var stem = local;
                for (var suffix = 2; ; suffix++)
                {
                    local = stem + "_" + suffix;
                    if (!reserved.Contains(local) && !names.ContainsKey(local)) break;
                }
                reserved.Add(local);
            }
            names[local] = symbol.SymbolId;
            result.Add(new(specifier, symbol.ExportedName, typeOnly, symbol.DefaultExport, local == symbol.ExportedName ? null : local, symbol.SymbolId));
        }
        return result;
    }

    public static string Render(IReadOnlyList<ResolvedImport> imports)
    {
        var lines = new List<string>();
        // Preserve first dependency-group order: reviewed target import conventions are significant for readable output.
        foreach (var group in imports.GroupBy(i => i.Specifier))
        {
            var specifier = "'" + group.Key.Replace("\\", "\\\\").Replace("'", "\\'") + "'";
            foreach (var item in group.Where(i => i.DefaultExport))
                lines.Add($"import {(item.TypeOnly ? "type " : "")}{item.BindingName} from {specifier};");
            var named = group.Where(i => !i.DefaultExport).ToArray();
            if (named.Length == 0) continue;
            var allTypes = named.All(i => i.TypeOnly);
            var names = named.Select(i => (!allTypes && i.TypeOnly ? "type " : "") + i.Name + (i.LocalName is null ? "" : " as " + i.LocalName)).ToArray();
            var clause = names.Length > 3 ? "{\n  " + string.Join(",\n  ", names) + ",\n}" : "{ " + string.Join(", ", names) + " }";
            lines.Add($"import {(allTypes ? "type " : "")}{clause} from {specifier};");
        }
        return string.Join('\n', lines);
    }
}
