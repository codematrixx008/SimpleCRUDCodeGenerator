using System.Text.Json;
using System.Text;
using Dapper;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Net.Http.Headers;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Documents;
public sealed partial class DocumentsController
{
    [HttpGet("{id:int}/lifecycle")]
    public async Task<IActionResult> Lifecycle(int id, int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(Lifecycle));
        return Ok(await documents.LifecycleAsync(id, await access.RequireDocumentsNotes(User, entityTypeId, entityId, false, ct), ct));
    }
    [HttpPost("{id:int}/lifecycle/{operation}")]
    public async Task<IActionResult> LifecycleWrite(int id, string operation, int entityTypeId, string? entityId, DocumentLifecycleAction input, [FromServices] IOptions<FileLifecycleOptions> policy, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(LifecycleWrite));
        return Ok(await documents.LifecycleWriteAsync(
            new DocumentLifecycleCommand(id, await access.RequireDocumentsNotes(User, entityTypeId, entityId, true, ct),
                operation, input.RowVersion, input.OperationId, input.VersionId, policy.Value.RestoreDays), ct));
    }
    [HttpGet("versions/{versionId:int}/content")]
    public async Task<IActionResult> VersionContent(int versionId, int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(VersionContent));
        var content = await documents.VersionContentAsync(versionId, await access.RequireDocumentsNotes(User, entityTypeId, entityId, false, ct), ct);
        if (storage.ExistingPath(content.StorageKey) is not string path)
            throw new ApiProblem(410, "Retained content is unavailable.");
        Response.Headers.CacheControl = "private, no-store";
        Response.Headers["X-Content-Type-Options"] = "nosniff";
        return PhysicalFile(path, content.MimeType, content.OriginalName);
    }
    private sealed record BatchManifestItem(Guid ClientFileId, string? Title);
    private sealed record BatchResult(Guid ClientFileId, string Status, int? DocumentId = null, string? Code = null, string? Message = null);
    [HttpPost("batch")]
    [RequestSizeLimit(FileAssetStorage.MaxBytes * 5 + 196608)]
    [StreamDocumentUpload]
    public async Task<IActionResult> Batch(int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(Batch));
        var owner = await access.RequireDocumentsNotes(User, entityTypeId, entityId, true, ct);
        if (!MediaTypeHeaderValue.TryParse(Request.ContentType, out var media) || !media.MediaType.Equals("multipart/form-data", StringComparison.OrdinalIgnoreCase)
            || HeaderUtilities.RemoveQuotes(media.Boundary).Value is not { Length: > 0 and <= 128 } boundary)
            throw new ApiProblem(400, "Expected bounded multipart upload.");
        var reader = new MultipartReader(boundary, Request.Body) { BodyLengthLimit = FileAssetStorage.MaxBytes * 5 + 196608 };
        var staged = new List<(BatchManifestItem Item, StagedFile File)>();
        var results = new List<BatchResult>();
        try
        {
            var first = await reader.ReadNextSectionAsync(ct);
            if (first is null || !ContentDispositionHeaderValue.TryParse(first.ContentDisposition, out var md) || HeaderUtilities.RemoveQuotes(md.Name).Value != "manifest" || md.FileName.HasValue)
                throw new ApiProblem(400, "Send the batch manifest first.");
            var bytes = new byte[4097];
            var length = await first.Body.ReadAtLeastAsync(bytes, bytes.Length, false, ct);
            if (length == bytes.Length)
                throw new ApiProblem(400, "Upload manifest is too large.");
            BatchManifestItem[] manifest;
            try
            {
                manifest = JsonSerializer.Deserialize<BatchManifestItem[]>(bytes.AsSpan(0, length), new JsonSerializerOptions { PropertyNameCaseInsensitive = true, UnmappedMemberHandling = System.Text.Json.Serialization.JsonUnmappedMemberHandling.Disallow }) ?? [];
            }
            catch (JsonException) { throw new ApiProblem(400, "Invalid upload manifest."); }
            if (manifest.Length is < 1 or > 5 || manifest.Any(x => x is null || x.ClientFileId == Guid.Empty || string.IsNullOrWhiteSpace(x.Title) || x.Title.Length > 200) || manifest.Select(x => x.ClientFileId).Distinct().Count() != manifest.Length)
                throw new ApiProblem(422, "Choose 1..5 distinct files with valid titles.");
            var seen = new HashSet<Guid>();
            while (await reader.ReadNextSectionAsync(ct) is { } section)
            {
                if (!ContentDispositionHeaderValue.TryParse(section.ContentDisposition, out var disposition))
                    throw new ApiProblem(400, "Invalid upload part.");
                var name = HeaderUtilities.RemoveQuotes(disposition.Name).Value ?? "";
                if (!name.StartsWith("file_", StringComparison.Ordinal) || !Guid.TryParse(name[5..], out var operation) || !seen.Add(operation))
                    throw new ApiProblem(400, "Unknown or duplicate file part.");
                var item = manifest.SingleOrDefault(x => x.ClientFileId == operation) ?? throw new ApiProblem(400, "File is not declared in the manifest.");
                var fileName = HeaderUtilities.RemoveQuotes(disposition.FileNameStar.HasValue ? disposition.FileNameStar : disposition.FileName).Value;
                if (fileName is null)
                    throw new ApiProblem(400, "Expected a file part.");
                try
                {
                    staged.Add((item, await storage.Stage(section.Body, fileName, FileAssetKind.Document, ct)));
                }
                catch (ApiProblem problem) { results.Add(new(operation, "failed", Code: problem.Code ?? "FILE_REJECTED", Message: problem.Message)); }
            }
            if (seen.Count != manifest.Length)
                throw new ApiProblem(400, "Upload parts do not match the manifest.");
            foreach (var (item, file) in staged)
            {
                ct.ThrowIfCancellationRequested();
                try
                {
                    var record = await documents.CreateOnceAsync(new BatchDocumentCreateCommand(owner, item.Title!.Trim(), file, item.ClientFileId), ct);
                    results.Add(new(item.ClientFileId, "succeeded", record.DocumentId));
                }
                catch (ApiProblem problem) { results.Add(new(item.ClientFileId, "failed", Code: problem.Code ?? "FILE_SAVE_REJECTED", Message: problem.Message)); }
                catch (Exception exception) when (!ct.IsCancellationRequested) { trace?.Failed(exception); results.Add(new(item.ClientFileId, "failed", Code: "FILE_SAVE_FAILED", Message: "This file could not be saved. Retry using the same operation reference.")); }
            }
            var ordered = manifest.Select(x => results.Single(r => r.ClientFileId == x.ClientFileId)).ToArray();
            return Ok(new
            {
                results = ordered,
                succeeded = ordered.Count(x => x.Status == "succeeded"),
                failed = ordered.Count(x => x.Status == "failed")
            });
        }
        catch (InvalidDataException) { throw new ApiProblem(400, "Invalid multipart upload."); }
        finally { foreach (var (_, file) in staged) { try { await storage.DiscardUnreferenced(file); } finally { await file.DisposeAsync(); } } }
    }
}
