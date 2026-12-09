using System.Text;
using System.Text.Json;
using System.Text.Json.Nodes;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.CodeGeneration.Contracts;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Recompose package descriptors from exact candidate/owned ancestor bytes. No disk
// source becomes generated ownership, and no unselected contribution is re-rendered.
internal static class GenerationOnlyBundle
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };
    internal sealed record Result(GeneratedFile[] Files, IReadOnlyDictionary<string, int[]> Contributors);
    internal static int? Owner(string artifactId)
    {
        var parts = artifactId.Split('.');
        if (parts.Length >= 4 && parts[0] == "fresh" && parts[1] is "page" or "design" && int.TryParse(parts[2], out var id)) return id;
        var match = System.Text.RegularExpressions.Regex.Match(artifactId, @"\Afresh\.sql\.page-([1-9][0-9]*)-grid-");
        return match.Success ? int.Parse(match.Groups[1].Value) : null;
    }
    private static string Text(byte[] bytes) => WorkspaceSourceReader.Decode(bytes).Text ?? throw new WorkspaceException("OUTPUT_DESCRIPTOR", "Expected generated text.");
    private static JsonObject Object(string text) => JsonNode.Parse(text) as JsonObject ?? throw new WorkspaceException("OUTPUT_DESCRIPTOR", "Expected generated descriptor object.");
    private static int[] Ids(JsonNode? node) => node?.AsArray().Select(x => x!.GetValue<int>()).Distinct().Order().ToArray() ?? [];
    private static JsonArray Array(IEnumerable<JsonNode?> nodes) => new(nodes.Select(x => x?.DeepClone()).ToArray());
    private static string Serialize(JsonObject value) => value.ToJsonString(Json) + "\n";

    internal static Result RetainPublished(WorkspaceContext w, GeneratedFile[] current, Func<string,int[]> contributors,
        WorkspaceManifest manifest, GeneratedSnapshotStore snapshots, IReadOnlySet<string>? retired = null, string? metadataFingerprint = null)
    {
        var files = current.ToDictionary(f => f.RelativePath, StringComparer.Ordinal);
        var owners = current.ToDictionary(f => f.RelativePath, f => contributors(f.RelativePath), StringComparer.Ordinal);
        if (manifest.Artifacts.Count == 0) return Reindex(current, owners);
        var manifestArtifact = manifest.Artifacts.GetValueOrDefault(FreshWorkspacePolicy.OutputArtifactId("GenerationManifest.json"))
            ?? throw new WorkspaceException("OUTPUT_DESCRIPTOR", "Published ownership has no generation descriptor.");
        var prior = Object(Text(snapshots.Read(w, manifestArtifact.GeneratedHash)));
        var priorFiles = prior["files"]?.AsArray() ?? throw new WorkspaceException("OUTPUT_DESCRIPTOR", "Published descriptor has no files.");
        if (current.Length == 0)
            foreach (var path in new[] { "integration/registrations.json", "README.md", "GenerationManifest.json" })
            {
                var owned = manifest.Artifacts.GetValueOrDefault(FreshWorkspacePolicy.OutputArtifactId(path)) ?? throw new WorkspaceException("OUTPUT_DESCRIPTOR","Incomplete published descriptors.");
                files[path] = new(path == "integration/registrations.json" ? "GOW01" : path == "README.md" ? "GOW02" : "GOW03",path,Text(snapshots.Read(w,owned.GeneratedHash)));
                owners[path] = [];
            }

        var currentIds = current.Select(f => FreshWorkspacePolicy.IsOutputBundle(f.RelativePath) ? FreshWorkspacePolicy.OutputArtifactId(f.RelativePath) :
            FreshWorkspacePolicy.ArtifactId(f.OwnerDesignPageId ?? contributors(f.RelativePath).FirstOrDefault(), f.TemplateId, f.RelativePath, f.OwnerDesignPageId)).ToHashSet(StringComparer.Ordinal);
        foreach (var entry in priorFiles)
        {
            var path = entry!["relativePath"]!.GetValue<string>();
            var id = entry["artifactId"]!.GetValue<string>();
            if (FreshWorkspacePolicy.IsOutputBundle(path) || currentIds.Contains(id) || retired?.Contains(id) == true) continue;
            if (!manifest.Artifacts.TryGetValue(id, out var owned) || owned.RelativePath != path) continue; // optional SQL was not published
            if (owned.GeneratedHash != (entry["generatedSha256"] ?? entry["sha256"])!.GetValue<string>()) throw new WorkspaceException("OUTPUT_DESCRIPTOR", "Published file ownership differs from its descriptor.");
            var text = Text(snapshots.Read(w, owned.GeneratedHash));
            files.Add(path, new(entry["templateId"]!.GetValue<string>(), path, text, entry["ownerDesignPageId"]?.GetValue<int>()));
            owners.Add(path, Ids(entry["contributorPageIds"]));
        }
        // Existing contributions survive partial publication. Selected roots replace their
        // own contribution by stable PageID; unrelated published modules retain old bytes.
        if (files.TryGetValue("integration/registrations.json", out var nextRegistration))
        {
            var registration = Object(nextRegistration.Content);
            var oldRegistrationArtifact = manifest.Artifacts.GetValueOrDefault(FreshWorkspacePolicy.OutputArtifactId("integration/registrations.json"));
            if (oldRegistrationArtifact is not null)
            {
                var oldRegistration = Object(Text(snapshots.Read(w, oldRegistrationArtifact.GeneratedHash)));
                MergeByIdentity(registration, oldRegistration, "modules", "pageId");
                MergeByIdentity(registration, oldRegistration, "sections", "designPageId");
                MergeDistinct(registration, oldRegistration, "frameworkRequirements");
                MergeDistinct(registration, oldRegistration, "declaredExternalPaths");
            }
            files[nextRegistration.RelativePath] = nextRegistration with { Content = Serialize(registration) };
            var descriptor = Object(files["GenerationManifest.json"].Content);
            MergeByIdentity(descriptor, prior, "scope", "pageId");
            MergeDistinct(descriptor, prior, "dependencies");
            files["GenerationManifest.json"] = files["GenerationManifest.json"] with { Content = Serialize(descriptor) };
        }
        if (metadataFingerprint is not null && files.TryGetValue("GenerationManifest.json",out var manifestFile))
        {
            var descriptor = Object(manifestFile.Content); descriptor["metadata"] = metadataFingerprint;
            files[manifestFile.RelativePath] = manifestFile with { Content = Serialize(descriptor) };
        }
        return Reindex(files.Values.ToArray(), owners);
    }

    private static void MergeByIdentity(JsonObject current, JsonObject prior, string key, string identity)
    {
        var next = current[key]?.AsArray() ?? [];
        var ids = next.Select(x => x![identity]!.GetValue<int>()).ToHashSet();
        current[key] = Array(next.Concat((prior[key]?.AsArray() ?? []).Where(x => !ids.Contains(x![identity]!.GetValue<int>())))
            .OrderBy(x => x![identity]!.GetValue<int>()));
    }
    private static void MergeDistinct(JsonObject current, JsonObject prior, string key) =>
        current[key] = Array((current[key]?.AsArray() ?? []).Concat(prior[key]?.AsArray() ?? []).GroupBy(x => x!.ToJsonString(), StringComparer.Ordinal)
            .OrderBy(g => g.Key, StringComparer.Ordinal).Select(g => g.First()));

    internal static Result Reindex(GeneratedFile[] files, IReadOnlyDictionary<string,int[]> owners)
    {
        var map = files.ToDictionary(f => f.RelativePath, StringComparer.Ordinal);
        if (!map.TryGetValue("GenerationManifest.json", out var descriptorFile)) return new(files, owners);
        var descriptor = Object(descriptorFile.Content);
        var pageIds = files.Where(f => !FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)).Select(f => f.OwnerDesignPageId).OfType<int>().ToHashSet();
        descriptor["scope"] = Array((descriptor["scope"]?.AsArray() ?? []).Where(x => pageIds.Contains(x!["pageId"]!.GetValue<int>())));
        descriptor["dependencies"] = Array((descriptor["dependencies"]?.AsArray() ?? []).Where(x =>
            x!["from"]?.GetValue<string>() is string from && from.StartsWith("page:",StringComparison.Ordinal) && int.TryParse(from.AsSpan(5),out var id) && pageIds.Contains(id)));
        if (map.TryGetValue("integration/registrations.json",out var registrationFile))
        {
            var registration = Object(registrationFile.Content);
            registration["modules"] = Array((registration["modules"]?.AsArray() ?? []).Where(x => pageIds.Contains(x!["pageId"]!.GetValue<int>())));
            registration["sections"] = Array((registration["sections"]?.AsArray() ?? []).Where(x => pageIds.Contains(x!["designPageId"]!.GetValue<int>())));
            foreach (var key in new[] { "moduleKey", "entityKey", "gridKey", "gridId", "routeKey", "apiRoute" })
            {
                var values = (registration["modules"]?.AsArray() ?? []).Select(x => x![key]!.ToJsonString()).ToArray();
                if (values.Distinct(StringComparer.OrdinalIgnoreCase).Count() != values.Length)
                    throw new WorkspaceException("OUTPUT_INTEGRATION_COLLISION","Selected and published module contributions conflict: " + key);
            }
            var tabIds=(registration["modules"]?.AsArray() ?? []).SelectMany(x=>x!["tabIds"]?.AsArray() ?? []).Select(x=>x!.GetValue<int>()).ToArray();
            if(tabIds.Distinct().Count()!=tabIds.Length)
                throw new WorkspaceException("OUTPUT_INTEGRATION_COLLISION","Selected and published tab identities conflict.");
            foreach(var section in registration["sections"]?.AsArray() ?? [])
            foreach(var required in section?["reviewedRuntime"]?["requiredHostTextHashes"]?.AsObject() ?? new JsonObject())
                if(map.Keys.Any(path=>string.Equals(path,required.Key,StringComparison.OrdinalIgnoreCase)))
                    throw new WorkspaceException("OUTPUT_INTEGRATION_COLLISION","Generated output would overwrite a reviewed authored dependency: " + required.Key);
            var moduleKeys=(registration["modules"]?.AsArray() ?? []).Concat(registration["sections"]?.AsArray() ?? []).Select(x=>x!["moduleKey"]!.GetValue<string>()).Distinct().ToArray();
            var external=(registration["declaredExternalPaths"]?.AsArray() ?? []).Select(x=>x!.GetValue<string>()).Where(path=>moduleKeys.Any(module=>path.StartsWith("client/src/modules/"+module+"/",StringComparison.Ordinal))).ToArray();
            registration["declaredExternalPaths"]=JsonSerializer.SerializeToNode(external,Json);
            var requirements=GenerationFrameworkProfile.Current.Validate(files.Where(f=>!FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)).ToArray(),external).Requirements;
            registration["frameworkRequirements"]=JsonSerializer.SerializeToNode(requirements,Json);
            descriptor["frameworkRequirements"]=JsonSerializer.SerializeToNode(requirements,Json);
            descriptor["issues"]=Array((descriptor["issues"]?.AsArray() ?? []).Where(x=>x!["pageId"] is null || pageIds.Contains(x["pageId"]!.GetValue<int>())));
            map[registrationFile.RelativePath] = registrationFile with { Content = Serialize(registration) };
            files = map.Values.ToArray();
        }
        var paths = files.Where(f => !FreshWorkspacePolicy.IsOutputBundle(f.RelativePath) && !FreshWorkspacePolicy.IsSql(f.RelativePath)).Select(f => f.RelativePath).Order(StringComparer.Ordinal).ToArray();
        descriptor["files"] = JsonSerializer.SerializeToNode(files.Where(f => f.RelativePath != "GenerationManifest.json").OrderBy(f => f.RelativePath, StringComparer.Ordinal).Select(f => new
        {
            f.RelativePath,
            ArtifactId = FreshWorkspacePolicy.IsOutputBundle(f.RelativePath) ? FreshWorkspacePolicy.OutputArtifactId(f.RelativePath) : FreshWorkspacePolicy.ArtifactId(f.OwnerDesignPageId ?? owners.GetValueOrDefault(f.RelativePath)?.FirstOrDefault() ?? 0, f.TemplateId, f.RelativePath, f.OwnerDesignPageId),
            f.TemplateId, f.OwnerDesignPageId, ContributorPageIds = owners.GetValueOrDefault(f.RelativePath) ?? [],
            Sha256 = WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(f.Content)), GeneratedSha256 = WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(f.Content)), ByteLength = Encoding.UTF8.GetByteCount(f.Content), Optional = FreshWorkspacePolicy.IsSql(f.RelativePath),
            Dependencies = f.RelativePath == "integration/registrations.json" ? paths : FreshWorkspacePolicy.IsSql(f.RelativePath) || f.RelativePath == "README.md" ? [] : new[] { "integration/registrations.json" }
        }), Json);
        map[descriptorFile.RelativePath] = descriptorFile with { Content = Serialize(descriptor) };
        return new(map.Values.OrderBy(f => f.RelativePath, StringComparer.Ordinal).ToArray(), owners);
    }
    internal static string PublicationManifest(string content, IReadOnlyDictionary<string,(string Hash,int Length)> applied)
    {
        var descriptor = Object(content);
        foreach (var entry in descriptor["files"]?.AsArray() ?? [])
        {
            var path = entry!["relativePath"]!.GetValue<string>();
            if (!applied.TryGetValue(path,out var value)) throw new WorkspaceException("OUTPUT_DESCRIPTOR", "Missing applied artifact: " + path);
            entry["generatedSha256"] ??= entry["sha256"]!.DeepClone();
            entry["sha256"] = value.Hash;
            entry["byteLength"] = value.Length;
        }
        return Serialize(descriptor);
    }

    internal static void ValidatePublication(string content, IReadOnlyDictionary<string,string> applied)
    {
        var descriptor = Object(content);
        var entries = descriptor["files"]?.AsArray() ?? [];
        if (entries.Count != applied.Count) throw new WorkspaceException("OUTPUT_DESCRIPTOR_REVIEW", "Review the exact publication membership again.");
        foreach (var entry in entries)
            if (!applied.TryGetValue(entry!["relativePath"]!.GetValue<string>(),out var hash) || entry["sha256"]!.GetValue<string>() != hash)
                throw new WorkspaceException("OUTPUT_DESCRIPTOR_REVIEW", "Review merge choices and exact descriptor hashes before saving.");
    }

}
