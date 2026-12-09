using System.Security.Cryptography;
using System.Text.Json;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// A metadata-only capture; this is not an approval or a render-cache fingerprint.
public sealed record ProjectGenerationSnapshot(ProjectDesignScopeEntry[] Scope,
    SortedDictionary<int, AppGenerationSnapshot> Roots)
{
    public static string DesignFingerprint(AppGenerationSnapshot snapshot) => Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(snapshot)));
    public string MetadataFingerprint() => Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(this)));
}
