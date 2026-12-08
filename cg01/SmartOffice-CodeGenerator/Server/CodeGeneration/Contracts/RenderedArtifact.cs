namespace CodeGenerator.Api.Output.Models;

public sealed record GenerationDiagnostic(string Code, string Severity, string Message, string? GroupId = null);
public sealed record RenderedArtifact(string ArtifactType, string RelativePath, string Content, string TemplateVersion,
    string ContentHash, int FieldCount, string? OriginalContent, string? OriginalHash,
    string MetadataFingerprint, IReadOnlyList<GenerationDiagnostic> Diagnostics, string ContentKind = "Text", string? ContentBase64 = null)
{
    // Only the reviewed Base provider sets this property. Preserve BOM and line endings.
    [System.Text.Json.Serialization.JsonIgnore]
    public byte[]? ExactCopyBytes { get; init; }

    public byte[] Bytes() => ExactCopyBytes ?? (ContentKind == "Binary"
        ? Convert.FromBase64String(ContentBase64 ?? throw new InvalidOperationException("Binary bytes missing."))
        : System.Text.Encoding.UTF8.GetBytes(Content));
}
