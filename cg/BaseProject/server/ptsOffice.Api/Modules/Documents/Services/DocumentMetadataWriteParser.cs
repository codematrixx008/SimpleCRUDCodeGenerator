using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Documents;

// JSON metadata only. Multipart upload/replace streaming is handled elsewhere.
internal static class DocumentMetadataWriteParser
{
    internal static DocumentPatch Parse(JsonElement body)
    {
        if (body.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(400, "Expected document metadata.");
        string? title = null;
        string? version = null;
        int? choice = null;
        var supplied = new HashSet<string>(StringComparer.Ordinal);
        foreach (var field in body.EnumerateObject())
        {
            if (!supplied.Add(field.Name))
                throw new ApiProblem(400, "Duplicate document property.");
            switch (field.Name)
            {
                case "title":
                    title = OwnedRecordInput.Required(field.Value.ValueKind == JsonValueKind.String ? field.Value.GetString() : null, 200, "title");
                    break;
                case "rowVersion":
                    version = field.Value.ValueKind == JsonValueKind.String ? field.Value.GetString() : null;
                    break;
                case "documentTypeChoiceId":
                    if (field.Value.ValueKind != JsonValueKind.Null)
                        choice = field.Value.ValueKind == JsonValueKind.Number && field.Value.TryGetInt32(out var type) && type > 0 ? type : throw InvalidType();
                    break;
                default:
                    throw new ApiProblem(400, "Unknown or immutable document property.");
            }
        }
        return new DocumentPatch(title, supplied.Contains("documentTypeChoiceId"), choice, OwnedRecordInput.Version(version));
    }

    internal static ApiProblem InvalidType() => OwnedRecordInput.Invalid("documentTypeChoiceId", "Choose a valid document type.");
}
