using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
namespace CodeGenerator.Api.CodeGeneration.Output;

public sealed record GeneratedFile(string TemplateId, string RelativePath, string Content, int? OwnerDesignPageId = null)
{
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public RegisteredArtifactOwnership? RegisteredOwnership { get; init; }
}
