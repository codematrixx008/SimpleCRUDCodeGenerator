using System.Text;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Documents;

internal static class DocumentUpload
{
    public static async Task<(T Metadata, StagedFile File)> Read<T>(HttpRequest request, FileAssetStorage storage,
        IReadOnlySet<string> fields, Func<Dictionary<string, string>, Task<T>> validate, CancellationToken ct)
    {
        if (!MediaTypeHeaderValue.TryParse(request.ContentType, out var type) ||
            !type.MediaType.Equals("multipart/form-data", StringComparison.OrdinalIgnoreCase) ||
            HeaderUtilities.RemoveQuotes(type.Boundary).Value is not { Length: > 0 and <= 128 } boundary)
            throw new ApiProblem(400, "Expected a multipart document upload.");
        var reader = new MultipartReader(boundary, request.Body) { BodyLengthLimit = FileAssetStorage.MaxRequestBytes };
        var values = new Dictionary<string, string>(StringComparer.Ordinal);
        StagedFile? staged = null;
        try
        {
            while (await reader.ReadNextSectionAsync(ct) is { } section)
            {
                if (!ContentDispositionHeaderValue.TryParse(section.ContentDisposition, out var disposition) ||
                    !disposition.DispositionType.Equals("form-data", StringComparison.OrdinalIgnoreCase))
                    throw new ApiProblem(400, "Invalid multipart section.");
                var name = HeaderUtilities.RemoveQuotes(disposition.Name).Value;
                var fileName = HeaderUtilities.RemoveQuotes(disposition.FileNameStar.HasValue ? disposition.FileNameStar : disposition.FileName).Value;
                if (fileName is not null)
                {
                    if (name != "file")
                        throw new ApiProblem(400, "Invalid document file field.");
                    var metadata = await validate(values);
                    staged = await storage.Stage(section.Body, fileName, FileAssetKind.Document, ct);
                    if (await reader.ReadNextSectionAsync(ct) is not null)
                        throw new ApiProblem(400, "Send the upload file as the last multipart field.");
                    return (metadata, staged);
                }
                if (name is null || !fields.Contains(name) || values.ContainsKey(name))
                    throw new ApiProblem(400, "Unexpected or duplicate multipart field.");
                var buffer = new byte[1025];
                var length = await section.Body.ReadAtLeastAsync(buffer, buffer.Length, false, ct);
                if (length == buffer.Length)
                    throw new ApiProblem(422, "Upload metadata is too long.");
                values.Add(name, Encoding.UTF8.GetString(buffer, 0, length));
            }
            throw new ApiProblem(422, "Choose a document file.");
        }
        catch (Exception error)
        {
            if (staged is not null)
            {
                try
                {
                    await storage.DiscardUnreferenced(staged);
                }
                finally { await staged.DisposeAsync(); }
            }
            if (error is InvalidDataException)
                throw new ApiProblem(400, "Invalid multipart upload.");
            throw;
        }
    }
}
