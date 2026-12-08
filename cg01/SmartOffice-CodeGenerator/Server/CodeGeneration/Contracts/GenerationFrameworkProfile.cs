using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.CodeGeneration.Contracts;

internal sealed record FrameworkRequirement(string Path, string[] Symbols, string Kind);
internal sealed record FrameworkCheck(FrameworkRequirement[] Requirements, string[] Errors);

// A source-derived emission contract, not a substitute for native host compilation.
// No runtime reference to the BootstrapSource directory. Unknown contracts fail closed.
internal sealed class GenerationFrameworkProfile
{
    private sealed record ProfileData(int SchemaVersion, string Revision, string Source, string PackageVersion,
        string[] Capabilities, Dictionary<string,string[]> Imports, string[] BackendNamespaces, Dictionary<string,string> SourceHashes);
    private static readonly Lazy<GenerationFrameworkProfile> Embedded = new(Load);
    private readonly ProfileData data;
    private GenerationFrameworkProfile(ProfileData data, string hash) { this.data = data; Hash = hash; }
    internal static GenerationFrameworkProfile Current => Embedded.Value;
    internal string Revision => data.Revision;
    internal string Hash { get; }
    internal string Source => data.Source;
    internal string PackageVersion => data.PackageVersion;
    internal IReadOnlyDictionary<string,string> SourceHashes => data.SourceHashes;
    private static GenerationFrameworkProfile Load()
    {
        using var stream = typeof(GenerationFrameworkProfile).Assembly.GetManifestResourceStream("GenerationFramework.AR03.json")
            ?? throw new InvalidOperationException("Generation framework profile is missing.");
        if (stream.Length > 1_000_000) throw new InvalidOperationException("Framework profile exceeds capacity.");
        using var bytes = new MemoryStream(); stream.CopyTo(bytes);
        var raw = bytes.ToArray();
        var data = JsonSerializer.Deserialize<ProfileData>(raw, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        if (data is null || data.SchemaVersion != 1 || data.Revision != "AR03-GOW-20261208-v1" || data.Imports.Count == 0 || data.SourceHashes.Count == 0)
            throw new InvalidOperationException("Unsupported generation framework profile.");
        return new(data, WorkspaceSourceReader.Hash(raw));
    }

    internal FrameworkCheck Validate(IReadOnlyList<GeneratedFile> files, IReadOnlyCollection<string> declaredExternalPaths)
    {
        var errors = new SortedSet<string>(StringComparer.Ordinal);
        var requirements = new Dictionary<(string Path, string Kind), SortedSet<string>>();
        void Need(string path, IEnumerable<string> symbols, string kind)
        {
            var key = (path,kind);
            if (!requirements.TryGetValue(key, out var set)) requirements[key] = set = new(StringComparer.Ordinal);
            set.UnionWith(symbols);
        }
        void Capability(bool used, string name, string path)
        {
            if (!used) return;
            Need(name, [], "FrameworkCapability");
            if (!data.Capabilities.Contains(name, StringComparer.Ordinal)) errors.Add(path + ": unsupported AR03 capability: " + name);
        }
        foreach (var file in files)
        {
            var used = TargetFrameworkContractValidator.Detect([file]);
            void Check(bool value,string name) => Capability(value,name,file.RelativePath);
            Check(used.Layout,"layout-grid-12");Check(used.Xl,"layout-xl");Check(used.Responsive,"layout-container");Check(used.Paired,"paired-labels");
            Check(used.AppFormCss,"app-form-css");Check(used.Retained,"retained-grid");Check(used.Owner,"owner-preview");
            if(used.Owner && used.OwnerCalls.Length==0)errors.Add(file.RelativePath+": unrecognized emitted owner-preview JSX.");
            Check(used.OwnerCalls.Any(c=>Regex.IsMatch(c,@"\scollapsible\s*=")),"owner-collapse");
            Check(used.OwnerCalls.Any(c=>Regex.IsMatch(c,@"\ssectionMutationVisibility\s*=")),"owner-mutation-visibility");
            Check(used.Auth,"auth-session");Check(used.Executor,"scoped-db-executor");Check(file.TemplateId=="B01","mvc");
        }
        var generated = files.ToDictionary(f => f.RelativePath, StringComparer.Ordinal);
        foreach (var file in files)
        {
            if (file.RelativePath.EndsWith(".cs", StringComparison.Ordinal))
            {
                foreach (Match ns in Regex.Matches(file.Content, @"(?m)^\s*using\s+(ptsOffice\.Api\.[\w.]+)\s*;"))
                {
                    var name = ns.Groups[1].Value;
                    Need(name, [], "BackendNamespace");
                    if (!data.BackendNamespaces.Contains(name,StringComparer.Ordinal)) errors.Add(file.RelativePath + ": unknown backend namespace " + name);
                }
                if (file.Content.Contains("ptsOffice.Api.Modules.AppChoices.AppChoiceReferenceValidator",StringComparison.Ordinal))
                {
                    Capability(true,"app-choice-validation",file.RelativePath);
                    Need("ptsOffice.Api.Modules.AppChoices", ["AppChoiceReferenceValidator", "AppChoiceSelectionPolicy"], "ExternalHostContract");
                }
                continue;
            }
            if (!file.RelativePath.EndsWith(".ts",StringComparison.Ordinal) && !file.RelativePath.EndsWith(".tsx",StringComparison.Ordinal)) continue;
            void Import(string spec,string[] symbols)
            {
                var path = spec.StartsWith('.') ? RelativeImport(file.RelativePath,spec) : spec;
                if (spec == "react") { Need(spec,symbols,"ExternalPackage"); return; }
                if (data.Imports.TryGetValue(path,out var supported))
                {
                    Need(path,symbols,"FrameworkImport");
                    foreach (var symbol in symbols.Where(s=>!supported.Contains(s,StringComparer.Ordinal))) errors.Add(file.RelativePath+": framework export not in profile: "+path+"::"+symbol);
                    return;
                }
                var candidates = new[] { path, path+".ts",path+".tsx",path+"/index.ts",path+"/index.tsx" };
                var generatedPaths = candidates.Where(generated.ContainsKey).Distinct(StringComparer.Ordinal).ToArray();
                if (generatedPaths.Length > 1) { errors.Add(file.RelativePath+": ambiguous generated import: "+path); return; }
                if (generatedPaths.Length == 1)
                {
                    var source = generated[generatedPaths[0]];
                    foreach(var symbol in symbols.Where(s=>!WorkspaceGenerationPreview.DeclaredExportExists(source.Content,s)))
                        errors.Add(file.RelativePath+": generated dependency lacks named export: "+path+"::"+symbol);
                    return;
                }
                if (candidates.Any(p=>declaredExternalPaths.Contains(p,StringComparer.Ordinal))) { Need(path,symbols,"DeclaredExternalSource"); return; }
                errors.Add(file.RelativePath+": unresolved generated dependency or unsupported framework import: "+path);
            }
            // Current emitters use named imports, declared stylesheet imports and literal
            // lazy imports. Any other static import is an unsupported emission contract.
            var text = TargetFrameworkContractValidator.WithoutComments(file.Content);
            var statics = Regex.Matches(text, "(?m)^\\s*import\\s+(?:(?<clause>[^;]+?)\\s+from\\s+)?['\"](?<path>[^'\"]+)['\"]\\s*;");
            foreach (Match import in statics)
            {
                var spec = import.Groups["path"].Value;
                var clause = import.Groups["clause"].Value.Trim();
                if (clause.Length == 0) { Import(spec,[]); continue; }
                if (clause.StartsWith("type ",StringComparison.Ordinal)) clause = clause[5..].Trim();
                if (!clause.StartsWith('{') || !clause.EndsWith('}')) { errors.Add(file.RelativePath + ": unsupported import clause " + spec); continue; }
                var symbols = clause[1..^1].Split(',',StringSplitOptions.TrimEntries|StringSplitOptions.RemoveEmptyEntries)
                    .Select(s => Regex.Replace(s, @"^type\s+", "").Split((char[]?)null,StringSplitOptions.RemoveEmptyEntries)[0]).ToArray();
                Import(spec,symbols);
            }
            if (Regex.Matches(text,@"(?m)^\s*import\s+(?!\()").Count != statics.Count)
                errors.Add(file.RelativePath+": unrecognized static import contract.");
            var dynamicImports = Regex.Matches(text,"\\bimport\\s*\\(\\s*['\"](?<path>[^'\"]+)['\"]\\s*\\)");
            foreach (Match import in dynamicImports) Import(import.Groups["path"].Value,[]);
            if (Regex.Matches(text,@"\bimport\s*\(").Count != dynamicImports.Count)
                errors.Add(file.RelativePath+": nonliteral dynamic import is not a reviewed contract.");
        }
        return new(requirements.OrderBy(p=>p.Key.Path,StringComparer.Ordinal).ThenBy(p=>p.Key.Kind,StringComparer.Ordinal)
            .Select(p=>new FrameworkRequirement(p.Key.Path,p.Value.ToArray(),p.Key.Kind)).ToArray(),errors.ToArray());
    }

    private static string RelativeImport(string source,string spec)
    {
        var parts = source.Split('/').SkipLast(1).ToList();
        foreach (var segment in spec.Split('/'))
        {
            if (segment is "." or "") continue;
            if (segment == "..") { if (parts.Count == 0) throw new InvalidOperationException("Import escapes generation tree."); parts.RemoveAt(parts.Count-1); }
            else parts.Add(segment);
        }
        return string.Join('/',parts);
    }
}
