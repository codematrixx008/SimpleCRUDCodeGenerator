using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Infrastructure.Text;

namespace ptsOffice.Api.Modules.Notes;

internal static class NoteWriteParser
{
    private static readonly Regex Tags = new("<[^>]*>", RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(150));

    internal static (string Subject, string NoteHtml) ParseCreate(NoteCreate input)
    {
        return (OwnedRecordInput.Required(input.Subject, 200, "subject"), Sanitize(input.NoteHtml));
    }

    internal static NotePatch ParsePatch(JsonElement body)
    {
        if (body.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(400, "Expected note fields.");
        string? subject = null, noteHtml = null, version = null;
        var supplied = new HashSet<string>(StringComparer.Ordinal);
        foreach (var field in body.EnumerateObject())
        {
            if (!supplied.Add(field.Name))
                throw new ApiProblem(400, "Duplicate note property.");
            var text = field.Value.ValueKind == JsonValueKind.String ? field.Value.GetString() : null;
            switch (field.Name)
            {
                case "subject":
                    subject = OwnedRecordInput.Required(text, 200, "subject");
                    break;
                case "noteHtml":
                    noteHtml = Sanitize(text);
                    break;
                case "rowVersion":
                    version = text;
                    break;
                default:
                    throw new ApiProblem(400, "Unknown or immutable note property.");
            }
        }
        return new NotePatch(subject, noteHtml, OwnedRecordInput.Version(version));
    }

    private static string Sanitize(string? html)
    {
        var sanitized = RichTextSanitizer.Sanitize(OwnedRecordInput.Required(html, 100_000, "noteHtml"));
        if (string.IsNullOrWhiteSpace(WebUtility.HtmlDecode(Tags.Replace(sanitized, ""))))
            throw OwnedRecordInput.Invalid("noteHtml", "Enter a note before saving.");
        return sanitized;
    }
}
