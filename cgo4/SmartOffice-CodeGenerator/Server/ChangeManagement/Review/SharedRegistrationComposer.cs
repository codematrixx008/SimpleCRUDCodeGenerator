using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.TokenBuilders;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// A conservative AR02 preview adapter. Never writes the host or adopts ownership.
// Only well-defined additive anchors are supported; authored/edited regions are review conflicts.
public static class SharedRegistrationComposer
{
    public const string Sidebar = "client/src/app/config/sidebarMenu.ts";
    public const string GridRuntime = "client/packages/grid-query-core/src/application-grid-ids.mjs";
    public const string GridTypes = "client/packages/grid-query-core/src/application-grid-ids.d.mts";
    public const string Program = "server/ptsOffice.Api/Program.cs";
    public const string ModuleAudit = "scripts/check-module-structure.mjs";
    public const string RepositoryAudit = "server/tests/Architecture.RepositoryContracts.Smoke/Program.cs";
    const string MenuStart = "export const sidebarMenu = [";
    const string MenuEnd = "] satisfies readonly SidebarMenuItem[];";
    const string RuntimeStart = "export const APPLICATION_GRID_IDS = Object.freeze({";
    const string TypesStart = "export declare const APPLICATION_GRID_IDS: Readonly<{";
    static readonly TimeSpan Timeout = TimeSpan.FromSeconds(1);

    internal static ModuleIntegrationContribution Describe(GenerationMetadata model)
    {
        var ns = "ptsOffice.Api.Modules." + model.ServerModuleNamespace + ".";
        return new(model.PageId, model.ModuleKey, model.EntityKey, model.EntityKey + "Module",
            "../../modules/" + model.ModuleKey + "/module", model.PageTitle, model.PageLabelKey, model.ShowInMenu,
            model.MenuSortOrder, model.ModuleKey, "api/" + model.ModuleKey, model.GridKey, model.GridId,
            model.AllTabIds,
            [new(ns + "I" + model.EntityName + "Repository", ns + model.EntityName + "Repository"),
             new(ns + "I" + model.EntityName + "Service", ns + model.EntityName + "Service")],
            new[] { model.PageLabelKey, "RecordsDeletedCount", "PartialDeleteOutcome" }.Distinct(StringComparer.Ordinal).ToArray(),
            [Sidebar, GridRuntime, GridTypes, Program, "client/src/app/i18n/locales/en/common.json", "client/src/app/i18n/locales/hi/common.json"],
            $"server/ptsOffice.Api/Modules/{model.ServerModuleNamespace}/Services/{model.EntityName}WriteParser.cs",
            $"client/src/modules/{model.ModuleKey}/");
    }

    public static SharedRegistrationResult Compose(GenerationMetadata model, WorkspaceContext workspace,
        WorkspaceSourceReader sources, IReadOnlyList<GeneratedFile> moduleFiles, string serverRoot, CancellationToken ct = default, IReadOnlyDictionary<string, GeneratedFile>? priorShared = null)
    {
        var contribution = Describe(model);
        var files = new List<GeneratedFile>();
        var decisions = new List<RegistrationDecision>();
        var hashes = new SortedDictionary<string, string?>(StringComparer.Ordinal);
        var cache = new Dictionary<string, WorkspaceSource>(StringComparer.Ordinal);
        string[] frontend = moduleFiles.Where(f => f.TemplateId.StartsWith("R", StringComparison.Ordinal)).Select(f => f.RelativePath).ToArray();
        string[] backend = moduleFiles.Where(f => f.TemplateId.StartsWith("B", StringComparison.Ordinal)).Select(f => f.RelativePath).ToArray();
        string? Read(string path)
        {
            ct.ThrowIfCancellationRequested();
            if (!cache.TryGetValue(path, out var source)) { source = sources.Read(workspace, path); cache.Add(path, source); hashes.Add(path, source.Hash); }
            return priorShared is not null && FreshWorkspacePolicy.IsShared(path) && priorShared.TryGetValue(path, out var candidate) ? candidate.Content : source.Text;
        }
        void Decision(string path, string status, string detail, string[]? dependencies = null) => decisions.Add(new(path, status, detail, dependencies ?? []));
        void Candidate(string id, string path, string original, string candidate, string detail, string[] dependencies)
        {
            files.Add(new(id, path, candidate));
            Decision(path, original == candidate ? "Reused" : "Proposed", detail, dependencies);
        }
        SharedRegistrationResult Finish() => new(files.ToArray(), decisions.ToArray(), hashes);
        if (!WorkspaceTargetContract.IsBaseProject(workspace.TargetContract))
        {
            Decision(Sidebar, "Blocked", "Shared composition requires the BaseProject backend contract. Re-audit the selected target contract first.");
            return Finish();
        }
        if (frontend.Length != 14 || backend.Length != 9 || !moduleFiles.Select(f => f.TemplateId).ToHashSet(StringComparer.Ordinal).SetEquals(Enumerable.Range(1, 14).Select(i => $"R{i:00}").Concat(Enumerable.Range(1, 9).Select(i => $"B{i:00}"))))
        {
            Decision(Sidebar, "Blocked", "Expected the complete 23-template preview set; no partial registration.");
            return Finish();
        }
        try
        {
            CheckHostIdentities(model, workspace, Read, ct);
        }
        catch (InvalidOperationException ex)
        {
            Decision(Sidebar, "Conflict", ex.Message); Decision(GridRuntime, "Blocked", "Resolve host identity conflict before composing registrations."); return Finish();
        }
        bool existingMenu = false;
        try
        {
            var current = Read(Sidebar) ?? throw Problem("Required sidebar file missing.");
            var (candidate, existing, detail) = ComposeMenu(current, model);
            existingMenu = existing;
            if (!existing && (Read($"client/src/modules/{model.ModuleKey}/module.ts") is not null ||
                Read($"client/src/modules/{model.ModuleKey}/ids.ts") is not null))
                throw Problem("An existing module is not registered in the sidebar. Review ownership before adding registration.");
            Candidate("S05", Sidebar, current, candidate, detail, frontend);
        }
        catch (InvalidOperationException ex) { Decision(Sidebar, "Conflict", ex.Message, frontend); }
        // The pair is atomic: a mismatch never produces just one half of the catalog.
        try
        {
            var runtime = Read(GridRuntime) ?? throw Problem("Runtime GridId catalog missing.");
            var types = Read(GridTypes) ?? throw Problem("Type GridId catalog missing.");
            var pair = ComposeGridPair(runtime, types, contribution.GridKey, contribution.GridId);
            Candidate("S12", GridRuntime, runtime, pair.Runtime, "Central grid identity from AppGrids; paired with declaration.", [GridTypes, ..frontend]);
            Candidate("S13", GridTypes, types, pair.Types, "Central grid declaration; paired with runtime catalog.", [GridRuntime, ..frontend]);
        }
        catch (InvalidOperationException ex) { Decision(GridRuntime, "Conflict", ex.Message); Decision(GridTypes, "Blocked", "Grid catalog pair must be valid together."); }
        // AR02 uses one scoped DbExecutor instance for both repository and IWriteExecutor.
        var program = Read(Program);
        if (model.Fields.Any(f => f.AuditRole is "CreatedByUserId" or "ModifiedByUserId"))
        {
            const string authPath = "server/ptsOffice.Api/Modules/Auth/Infrastructure/AuthSession.cs";
            var auth = Read(authPath);
            if (program is null || !program.Contains("builder.Services.AddHttpContextAccessor();", StringComparison.Ordinal) ||
                auth is null || !auth.Contains("namespace ptsOffice.Api.Modules.Auth;", StringComparison.Ordinal) ||
                !auth.Contains("public static bool TryRead(ClaimsPrincipal? principal, out int userId, out Guid sessionId)", StringComparison.Ordinal))
            {
                Decision(Program, "Blocked", "Audited writes require the reviewed AuthSession.TryRead and registered IHttpContextAccessor contract.", [authPath, ..backend]);
                return Finish();
            }
        }
        var repo = RegistrationCount(program, "I" + model.EntityName + "Repository", model.EntityName + "Repository");
        var service = RegistrationCount(program, "I" + model.EntityName + "Service", model.EntityName + "Service");
        var mvc = program is not null && program.Contains("AddControllers(", StringComparison.Ordinal) && program.Contains("MapControllers(", StringComparison.Ordinal);
        var executor = program is not null && Matches(program, @"builder\.Services\.AddScoped<DbExecutor>\(\);").Count == 1 &&
            Matches(program, @"builder\.Services\.AddScoped<IWriteExecutor>\(sp => sp\.GetRequiredService<DbExecutor>\(\)\);").Count == 1;
        if (repo == 1 && service == 1 && mvc && executor)
            Candidate("S18", Program, program!, program!, "Existing BaseProject DI/MVC declarations preserved; native compatibility pending.", backend);
        else if (repo == 0 && service == 0 && mvc && executor && !existingMenu &&
            !decisions.Any(d => d.Status is "Conflict" or "Blocked") && RepositoryServiceTokenBuilder.WriteBlockers(model).Length == 0)
        {
            try
            {

                // Reject other registration styles or references; never insert alongside an ambiguous existing mapping.
                if (Matches(program!, @"\b(?:I?" + Regex.Escape(model.EntityName) + @"(?:Repository|Service))\b").Count != 0)
                    throw Problem("Existing repository/service symbol references require ownership review.");
                var body = string.Join("\n", contribution.Di.Select(reg => $"builder.Services.AddScoped<{reg.Interface}, {reg.Implementation}>();"));
                var candidate = InsertRegion(program!, model.ModuleKey + ":di", body, "builder.Services.AddScoped<DbExecutor>();");
                Candidate("S18", Program, program!, candidate, "BaseProject scoped DI candidate; activation requires native acceptance and Phase 06.", backend);
            }
            catch (InvalidOperationException ex) { Decision(Program, "Conflict", ex.Message, backend); }
        }
        else Decision(Program, repo > 1 || service > 1 || repo + service == 1 ? "Conflict" : "Blocked", "BaseProject DI requires complete reviewed metadata, MVC and same-instance DbExecutor declarations. No activation in preview.", backend);
        foreach (var lang in new[] { "en", "hi" })
        {
            var path = $"client/src/app/i18n/locales/{lang}/common.json";
            try
            {
                var current = Read(path) ?? throw Problem("Locale file missing.");
                using var doc = JsonDocument.Parse(current);
                if (doc.RootElement.ValueKind != JsonValueKind.Object) throw Problem("Locale root is not an object.");
                CheckJsonKeys(doc.RootElement);
                var missing = contribution.TranslationKeys.Where(k => !doc.RootElement.TryGetProperty(k, out var value) || value.ValueKind != JsonValueKind.String).ToArray();
                Candidate("S22-" + lang, path, current, current, missing.Length == 0 ? "Existing translations preserved." : "Existing translations preserved; missing reviewed keys: " + string.Join(", ", missing), frontend);
                if (missing.Length > 0) Decision(path, "Review", "No invented translation. Supply approved values for: " + string.Join(", ", missing));
            }
            catch (JsonException ex) { Decision(path, "Conflict", "Invalid locale JSON: " + ex.Message); }
            catch (InvalidOperationException ex) { Decision(path, "Conflict", ex.Message); }
        }
        // The clean AR02 owner package omits this script. Do not import an obsolete AC01 version.
        var parserPath=contribution.RetainedParserReviewPath;
        var parser=Read(parserPath);
        if(parser is not null)
        {
            try
            {
                var models=Read($"server/ptsOffice.Api/Modules/{model.ServerModuleNamespace}/Models/{model.EntityName}Models.cs");
                var missing=models is null?[]:RetainedParserCompatibility.MissingDtoFields(model,models);
                if(missing.Length>0)Decision(parserPath,"Conflict","Retained DTO fields absent from committed metadata; preserve this module or register them: "+string.Join(", ",missing),backend);
                var migrated=RetainedParserCompatibility.Rewrite(model,models,parser);
                if(migrated is not null)Candidate("C01",parserPath,parser,migrated,"Retained arguments named from original constructor; existing validation preserved.",backend);
            }
            catch(InvalidOperationException ex){Decision(parserPath,"Conflict",ex.Message,backend);}
        }
        var audit = Read(ModuleAudit);
        if (audit is null) Decision(ModuleAudit, "Review", "Owner BaseProject clean source omits module structure audit; matching tooling required for full acceptance.", frontend);
        else
        {
            try
            {
                var menu = files.SingleOrDefault(f => f.RelativePath == Sidebar);
                var originalMenu = Read(Sidebar);
                var candidate = menu is null || originalMenu is null ? audit : ComposeModuleAudit(audit, originalMenu, menu.Content);
                Candidate("S23", ModuleAudit, audit, candidate, "Existing structural checks preserved; expected inventory includes additive module registrations.", frontend);
            }
            catch (InvalidOperationException ex) { Decision(ModuleAudit, "Conflict", ex.Message, frontend); }
        }
        var repoAudit = Read(RepositoryAudit);
        if (repoAudit is null) Decision(RepositoryAudit, "Review", "Repository architecture smoke missing.", backend);
        else Candidate("S24", RepositoryAudit, repoAudit, repoAudit, "BaseProject repository smoke source preserved; new module coverage/native acceptance pending.", backend);
        _ = Read("server/ptsOffice.Api/Modules/Grids/Services/GridExportCatalog.cs");
        _ = Read("server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs");
        Decision("server/ptsOffice.Api/Modules/Grids/Services/GridExportCatalog.cs", "Review", "Explicit export permission not inferred from GridId; no change.");
        Decision("server/ptsOffice.Api/Infrastructure/OpenApi/ApiContractOperationFilter.cs", "Review", "Review module-specific OpenAPI mapping against BaseProject; no change.");
        if (model.MenuSortOrder is not null) Decision(Sidebar, "Info", "Saved sort order is not used to reorder authored entries; new entries append pending reviewed ordering policy.");
        return Finish();
    }

    public static string ComposeModuleAudit(string audit, string originalMenu, string generatedMenu)
    {
        HashSet<string> Modules(string menu) => Matches(menu, "from\\s+['\"]\\.\\./\\.\\./modules/([A-Za-z][A-Za-z0-9]*)/module['\"]")
            .Select(m => m.Groups[1].Value).ToHashSet(StringComparer.Ordinal);
        var before = Modules(originalMenu);
        var after = Modules(generatedMenu);
        if (!before.IsSubsetOf(after)) throw Problem("Module audit cannot adopt removed module registrations.");
        var added = after.Count - before.Count;
        if (added == 0) return audit;
        var counts = Matches(audit, @"assert\.equal\(primaryCount,\s*([0-9]+)\);");
        if (counts.Count != 1 || !int.TryParse(counts[0].Groups[1].Value, out var expected) || expected < before.Count)
            throw Problem("Module audit inventory anchor is missing or ambiguous; review matching owner tooling.");
        var replacement = "assert.equal(primaryCount, " + checked(expected + added).ToString(System.Globalization.CultureInfo.InvariantCulture) + ");";
        return audit[..counts[0].Index] + replacement + audit[(counts[0].Index + counts[0].Length)..];
    }

    static void CheckJsonKeys(JsonElement element)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            var names = new HashSet<string>(StringComparer.Ordinal);
            foreach (var prop in element.EnumerateObject()) { if (!names.Add(prop.Name)) throw Problem("Duplicate locale JSON key: " + prop.Name); CheckJsonKeys(prop.Value); }
        }
        else if (element.ValueKind == JsonValueKind.Array) foreach (var item in element.EnumerateArray()) CheckJsonKeys(item);
    }
    static int RegistrationCount(string? program, string iface, string implementation) => program is null ? 0 : Matches(program,
        @"\bAddScoped\s*<\s*(?:[\w.]+\.)?" + Regex.Escape(iface) + @"\s*,\s*(?:[\w.]+\.)?" + Regex.Escape(implementation) + @"\s*>\s*\(").Count;

    public static (string Content, bool Existing, string Detail) ComposeMenu(string current, GenerationMetadata model)
    {
        var (_, _, menu) = Bounds(current, MenuStart, MenuEnd);
        var contribution = Describe(model);
        var export = contribution.ModuleExport;
        var key = Regex.Escape(contribution.ModuleKey);
        var path = contribution.MenuImportPath;
        var importMatches = Matches(current, @"(?m)^\s*import\s*\{\s*" + Regex.Escape(export) + "\\s*\\}\\s*from\\s*['\"]" + Regex.Escape(path) + "['\"]\\s*;");
        var keyMatches = Matches(menu, "\\bkey\\s*:\\s*['\"]" + key + "['\"]");
        var moduleMatches = Matches(menu, @"\bmodule\s*:\s*" + Regex.Escape(export) + @"\b");
        var authoredItem = Matches(menu, "\\{[^{}]*\\bkey\\s*:\\s*['\"]" + key + "['\"][^{}]*\\bmodule\\s*:\\s*" + Regex.Escape(export) + @"\b[^{}]*\}");
        var importRegion = model.ModuleKey + ":import";
        var menuRegion = model.ModuleKey + ":menu";
        var importBlock = Region(current, importRegion);
        var menuBlock = Region(current, menuRegion);
        if ((importBlock is null) != (menuBlock is null)) throw Problem("Incomplete sidebar registration region pair.");
        var hasRegions = importBlock is not null;
        var import = $"import {{ {export} }} from '{path}';";
        var item = $"  {{ key: {JsonSerializer.Serialize(model.ModuleKey)}, label: {JsonSerializer.Serialize(contribution.MenuLabel)}, labelKey: {JsonSerializer.Serialize(contribution.MenuLabelKey)}, icon: Menu, module: {export}, visible: {contribution.ShowInMenu.ToString().ToLowerInvariant()} }},";
        var pathOccurrences = Matches(current, "['\"]" + Regex.Escape(path) + "['\"]").Count;
        if (importMatches.Count == 1 && pathOccurrences == 1 && keyMatches.Count == 1 && moduleMatches.Count == 1 && authoredItem.Count == 1)
        {
            // Without previous applied ownership, only exact current managed blocks may be reused.
            // A different body might be authored or older metadata; never overwrite it in preview.
            if (hasRegions && (importBlock!.Replace("\r\n", "\n", StringComparison.Ordinal) != $"// <gmg:{importRegion}>\n{import}\n// </gmg:{importRegion}>" ||
                menuBlock!.Replace("\r\n", "\n", StringComparison.Ordinal) != $"// <gmg:{menuRegion}>\n{item}\n// </gmg:{menuRegion}>"))
                throw Problem("Managed sidebar region differs from the current candidate; review ownership or changed metadata before update.");
            var actualVisible = !Regex.IsMatch(authoredItem[0].Value, @"\bvisible\s*:\s*false\b", RegexOptions.CultureInvariant, Timeout);
            return (current, true, hasRegions ? "Matching managed registration preserved; ownership/update requires Phase 06 review." :
                "Matching authored module registration reused; existing menu label, icon, visibility and order preserved." +
                (actualVisible != model.ShowInMenu ? " Saved visibility differs; review rather than overwrite." : ""));
        }
        if (hasRegions || importMatches.Count != 0 || keyMatches.Count != 0 || moduleMatches.Count != 0 || current.Contains(path, StringComparison.Ordinal) || Matches(current, @"\b" + Regex.Escape(export) + @"\b").Count > 0)
            throw Problem("Existing or edited sidebar registration conflicts with the selected module; no automatic adoption.");
        // Generic host Menu icon, not a guessed business-specific icon. Requires the existing import.
        if (Matches(current, "(?m)^import\\s*\\{[^}]*\\bMenu\\b[^}]*\\}\\s*from\\s*['\"]lucide-react['\"]").Count != 1)
            throw Problem("Reviewed generic Menu icon import not found; select an approved navigation icon.");
        var updated = InsertRegion(current, importRegion, import, "export interface RelatedModulePlacement");
        updated = InsertRegion(updated, menuRegion, item, MenuEnd);
        return (updated, false, "Additive registration preview; generic Menu icon, saved visibility, append-only order. Not activated.");
    }

    public static (string Runtime, string Types) ComposeGridPair(string runtime, string types, string key, int id)
    {
        if (!Regex.IsMatch(key, @"^[A-Za-z_][A-Za-z0-9_]*$", RegexOptions.CultureInvariant, Timeout) || id <= 0) throw Problem("Invalid grid identity.");
        var a = GridEntries(runtime, RuntimeStart, "});", ',');
        var b = GridEntries(types, TypesStart, "}>;", ';');
        if (a.Count != b.Count || a.Any(p => !b.TryGetValue(p.Key, out var v) || v != p.Value)) throw Problem("Runtime and type GridId catalogs disagree.");
        if (a.TryGetValue(key, out var old))
        {
            if (old != id) throw Problem("Grid key already has a different GridId.");
            return (runtime, types);
        }
        if (a.Values.Contains(id)) throw Problem("GridId already belongs to another key.");
        return (InsertRegion(runtime, "grid:" + key, $"  {key}: {id},", "});"),
            InsertRegion(types, "grid:" + key, $"  {key}: {id};", "}>;"));
    }
    static Dictionary<string, int> GridEntries(string text, string start, string end, char delimiter)
    {
        var (_, _, body) = Bounds(text, start, end);
        var result = new Dictionary<string, int>(StringComparer.Ordinal);
        var values = new HashSet<int>();
        var regions = new HashSet<string>(StringComparer.Ordinal);
        string? open = null;
        foreach (var line in body.Replace("\r\n", "\n", StringComparison.Ordinal).Split('\n'))
        {
            var trimmed = line.Trim(); if (trimmed.Length == 0) continue;
            var marker = Regex.Match(trimmed, @"^// <(/?)gmg:([A-Za-z0-9_:.-]+)>$", RegexOptions.CultureInvariant, Timeout);
            if (marker.Success)
            {
                var name = marker.Groups[2].Value;
                if (marker.Groups[1].Value == "" && open is null && regions.Add(name)) open = name;
                else if (marker.Groups[1].Value == "/" && open == name) open = null;
                else throw Problem("Malformed or duplicate grid region: " + name);
                continue;
            }
            if (trimmed.StartsWith("//", StringComparison.Ordinal)) continue;
            var match = Regex.Match(trimmed, @"^([A-Za-z_][A-Za-z0-9_]*)\s*:\s*([0-9]+)\s*" + Regex.Escape(delimiter.ToString()) + "$", RegexOptions.CultureInvariant, Timeout);
            if (!match.Success || !int.TryParse(match.Groups[2].Value, out var id) || id <= 0 || !result.TryAdd(match.Groups[1].Value, id) || !values.Add(id)) throw Problem("Unsupported or duplicate GridId catalog entry: " + trimmed);
        }
        if (open is not null) throw Problem("Unclosed grid registration region.");
        return result;
    }
    static (int Start, int End, string Body) Bounds(string text, string start, string end)
    {
        var a = Unique(text, start) + start.Length; var b = Unique(text, end);
        if (b < a) throw Problem("Invalid host composition boundaries."); return (a, b, text[a..b]);
    }
    static int Unique(string text, string anchor)
    {
        var i = text.IndexOf(anchor, StringComparison.Ordinal);
        if (i < 0 || text.IndexOf(anchor, i + anchor.Length, StringComparison.Ordinal) >= 0) throw Problem("Expected unique anchor: " + anchor);
        return i;
    }
    static string? Region(string text, string name)
    {
        var begin = "// <gmg:" + name + ">"; var end = "// </gmg:" + name + ">";
        if (!text.Contains(begin, StringComparison.Ordinal) && !text.Contains(end, StringComparison.Ordinal)) return null;
        var a = Unique(text, begin); var b = Unique(text, end);
        if (b <= a) throw Problem("Malformed registration region: " + name);
        return text[a..(b + end.Length)];
    }
    static string InsertRegion(string current, string name, string body, string anchor)
    {
        if (Region(current, name) is not null) throw Problem("Existing managed region requires ownership review: " + name);
        var at = Unique(current, anchor);
        if (at > 0 && current[at - 1] != '\n') throw Problem("Registration anchor is not at a line boundary.");
        var nl = current.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
        return current.Insert(at, "// <gmg:" + name + ">" + nl + body.Replace("\r\n", "\n", StringComparison.Ordinal).Replace("\n", nl, StringComparison.Ordinal) + nl + "// </gmg:" + name + ">" + nl);
    }
    static MatchCollection Matches(string text, string pattern) => Regex.Matches(text, pattern, RegexOptions.CultureInvariant, Timeout);
    static InvalidOperationException Problem(string message) => new(message);

    static bool HasLiteral(string text, string name, string value) => Matches(text, @"\b" + Regex.Escape(name) + "\\s*:\\s*['\"]" + Regex.Escape(value) + "['\"]").Count == 1;

    // Read only the host's explicit top-level modules and controller files; no recursive link traversal.
    // Literal source checks are conservative, not a substitute for native route/DI compilation.
    static void CheckHostIdentities(GenerationMetadata model, WorkspaceContext workspace, Func<string, string?> read, CancellationToken ct)
    {
        var root = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, "client/src/modules");
        if (!Directory.Exists(root)) throw Problem("Host module directory missing.");
        var ids = new[] { model.ParentTabId, model.ListTabId, model.DetailTabId };
        foreach (var directory in Directory.EnumerateDirectories(root).OrderBy(x => x, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested(); WorkspacePathValidator.CheckAncestors(directory);
            var name = Path.GetFileName(directory); var prefix = "client/src/modules/" + name;
            var idText = read(prefix + "/ids.ts"); var module = read(prefix + "/module.ts");
            if (name == model.ModuleKey)
            {
                // Existing modules are previewable; identity differences must not be silently re-registered.
                if (idText is not null && ids.Any(id => Matches(idText, @":\s*" + id + @"\s*[,}]").Count != 1)) throw Problem("Existing module Tab IDs differ from the saved metadata: " + name);
                if (module is not null && (!HasLiteral(module, "key", model.ModuleKey) || !HasLiteral(module, "routeKey", model.ModuleKey) || !HasLiteral(module, "contextKey", model.EntityKey)))
                    throw Problem("Existing module route/context identity differs from saved metadata: " + name);
                continue;
            }
            if (name.Equals(model.ModuleKey, StringComparison.OrdinalIgnoreCase)) throw Problem("Case-colliding module folder: " + name);
            if (idText is not null && model.AllTabIds.Any(id => Matches(idText, @":\s*" + id + @"\s*[,}]").Count != 0) ||
                module is not null && model.AllTabIds.Any(id => Matches(module, @"\bid\s*:\s*" + id + @"\s*[,}]").Count != 0)) throw Problem("Tab identity already exists in " + name);
            if (module is not null && (Matches(module, "\\b(?:key|routeKey)\\s*:\\s*['\"]" + Regex.Escape(model.ModuleKey) + "['\"]").Count != 0 || Matches(module, "\\bcontextKey\\s*:\\s*['\"]" + Regex.Escape(model.EntityKey) + "['\"]").Count != 0 || Matches(module, "\\bcomponentId\\s*:\\s*['\"]" + Regex.Escape(model.EntityKey) + @"\.(list|detail)" + "['\"]").Count != 0))
                throw Problem("Module/route/context/component identity collision in " + name);
            if (module is not null && HasLiteral(module, "dataKey", model.EntityName)) throw Problem("Data identity already exists in " + name);
            var data = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, prefix + "/data");
            if (Directory.Exists(data))
                foreach (var queryPath in Directory.EnumerateFiles(data, "*.queries.ts").OrderBy(x => x, StringComparer.Ordinal))
                {
                    ct.ThrowIfCancellationRequested();
                    var query = read(Path.GetRelativePath(workspace.RootPath, queryPath).Replace('\\','/'));
                    if (query is not null && Matches(query, @"\b(?:get|add|save|delete)" + Regex.Escape(model.EntityName) + @"\s*:\s*builder\.").Count != 0)
                        throw Problem("RTK Query endpoint identity collision in " + name);
                }
        }
        var server = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, "server/ptsOffice.Api/Modules");
        if (!Directory.Exists(server)) throw Problem("Host backend module directory missing.");
        foreach (var dir in Directory.EnumerateDirectories(server).OrderBy(x => x, StringComparer.Ordinal))
        {
            ct.ThrowIfCancellationRequested(); WorkspacePathValidator.CheckAncestors(dir);
            var name = Path.GetFileName(dir);
            if (name == model.ServerModuleNamespace) continue;
            if (name.Equals(model.ServerModuleNamespace, StringComparison.OrdinalIgnoreCase)) throw Problem("Case-colliding backend module folder: " + name);
            var controllers = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, "server/ptsOffice.Api/Modules/" + name + "/Controllers");
            if (!Directory.Exists(controllers)) continue;
            foreach (var path in Directory.EnumerateFiles(controllers, "*.cs").OrderBy(x => x, StringComparer.Ordinal))
            {
                ct.ThrowIfCancellationRequested(); var source = read(Path.GetRelativePath(workspace.RootPath, path).Replace('\\','/'));
                if (source is not null && Matches(source, "\\bRoute\\s*\\(\\s*\"api/" + Regex.Escape(model.ModuleKey) + "(?:/[^\"]*)?\"").Count != 0) throw Problem("API route collision in " + name);
            }
        }
    }
}
