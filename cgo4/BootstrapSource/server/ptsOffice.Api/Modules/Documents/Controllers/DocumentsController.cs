using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Documents;
[ApiController]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/documents")]
public sealed partial class DocumentsController(IDocumentService documents, EntityOwnerAccess access, FileAssetStorage storage, IUtilLog? appLog = null) : ControllerBase
{
    private static readonly HashSet<string> CreateFields = ["entityTypeId", "entityId", "title", "documentTypeChoiceId"];
    private static readonly HashSet<string> ReplaceFields = ["rowVersion"];
    [HttpGet("owner-access")]
    public async Task<IActionResult> OwnerAccess(int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(OwnerAccess));
        try
        {
            var owner = await access.RequireDocumentsNotes(User, entityTypeId, entityId, false, ct);
            Response.Headers.CacheControl = "private, no-store";
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(new
            {
                owner.CanWrite
            }));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<DocumentRecord>> Get(int id, int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(Get));
        try
        {
            return MethodLogScope.Result<ActionResult<DocumentRecord>>(_methodLog, Ok(await documents.GetAsync(id, await access.RequireDocumentsNotes(User, entityTypeId, entityId, false, ct), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost]
    [RequestSizeLimit(FileAssetStorage.MaxRequestBytes)]
    [StreamDocumentUpload]
    public async Task<ActionResult<DocumentRecord>> Create(CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(Create));
        try
        {
            var (metadata, file) = await DocumentUpload.Read(Request, storage, CreateFields, async fields =>
            {
                _ = int.TryParse(fields.GetValueOrDefault("entityTypeId"), out var entityTypeId);
                var owner = await access.RequireDocumentsNotes(User, entityTypeId, fields.GetValueOrDefault("entityId"), true, ct);
                var title = OwnedRecordInput.Required(fields.GetValueOrDefault("title"), 200, "title");
                int? choice = null;
                if (fields.GetValueOrDefault("documentTypeChoiceId") is { Length: > 0 } raw)
                    choice = int.TryParse(raw, out var id) && id > 0 ? id : throw DocumentMetadataWriteParser.InvalidType();
                await documents.ValidateTypeAsync(choice, ct);
                return (owner, title, choice);
            }, ct);
            await using var stagedLease = file;
            try
            {
                var saved = await documents.CreateAsync(new CreateDocumentCommand(metadata.owner, metadata.title, metadata.choice, file), ct);
                return MethodLogScope.Result<ActionResult<DocumentRecord>>(_methodLog, CreatedAtAction(nameof(Get), new
                {
                    id = saved.DocumentId,
                    saved.EntityTypeId,
                    saved.EntityId
                }, saved));
            }
            catch
            {
                await storage.DiscardUnreferenced(file);
                throw;
            }
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPatch("{id:int}")]
    public async Task<ActionResult<DocumentRecord>> Patch(int id, int entityTypeId, string? entityId, [FromBody] JsonElement body, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(Patch));
        try
        {
            var owner = await access.RequireDocumentsNotes(User, entityTypeId, entityId, true, ct);
            var patch = DocumentMetadataWriteParser.Parse(body);
            return MethodLogScope.Result<ActionResult<DocumentRecord>>(_methodLog, Ok(await documents.PatchAsync(new PatchDocumentCommand(id, owner,
                patch.Title is null ? default : FieldChange<string>.Set(patch.Title),
                patch.HasDocumentType ? FieldChange<int?>.Set(patch.DocumentTypeChoiceId) : default,
                patch.ExpectedVersion), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost("{id:int}/replace-file")]
    [RequestSizeLimit(FileAssetStorage.MaxRequestBytes)]
    [StreamDocumentUpload]
    public async Task<ActionResult<DocumentRecord>> Replace(int id, int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(Replace));
        try
        {
            var owner = await access.RequireDocumentsNotes(User, entityTypeId, entityId, true, ct);
            var current = await documents.GetAsync(id, owner, ct);
            var (version, file) = await DocumentUpload.Read(Request, storage, ReplaceFields, fields =>
            {
                var expected = OwnedRecordInput.Version(fields.GetValueOrDefault("rowVersion"));
                if (!current.RowVersion.AsSpan().SequenceEqual(expected))
                    throw OwnedRecordInput.Conflict();
                return Task.FromResult(expected);
            }, ct);
            await using var stagedLease = file;
            try
            {
                return MethodLogScope.Result<ActionResult<DocumentRecord>>(_methodLog, Ok(await documents.ReplaceAsync(new ReplaceDocumentFileCommand(id, owner, version, file), ct)));
            }
            catch
            {
                await storage.DiscardUnreferenced(file);
                throw;
            }
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("{id:int}/content")]
    public async Task<IActionResult> Content(int id, int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(DocumentsController), nameof(Content));
        try
        {
            var file = await documents.ContentAsync(id, await access.RequireDocumentsNotes(User, entityTypeId, entityId, false, ct), ct);
            if (storage.ExistingPath(file.StorageKey) is not string path)
                return MethodLogScope.Result<IActionResult>(_methodLog, NotFound());
            Response.Headers.CacheControl = "private, no-store";
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            return MethodLogScope.Result<IActionResult>(_methodLog, PhysicalFile(path, file.MimeType, file.OriginalName));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
