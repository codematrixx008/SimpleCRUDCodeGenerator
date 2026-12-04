using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Notes;
[ApiController]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/notes")]
public sealed class NotesController(INoteService notes, EntityOwnerAccess access, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet("{id:int}")]
    public async Task<ActionResult<NoteRecord>> Get(int id, int entityTypeId, string? entityId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(NotesController), nameof(Get));
        try
        {
            return MethodLogScope.Result<ActionResult<NoteRecord>>(_methodLog, Ok(await notes.GetAsync(id, await access.RequireDocumentsNotes(User, entityTypeId, entityId, false, ct), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost]
    [RequestSizeLimit(750_000)]
    public async Task<ActionResult<NoteRecord>> Create(NoteCreate input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(NotesController), nameof(Create));
        try
        {
            var owner = await access.RequireDocumentsNotes(User, input.EntityTypeId, input.EntityId, true, ct);
            var (subject, noteHtml) = NoteWriteParser.ParseCreate(input);
            var saved = await notes.CreateAsync(new CreateNoteCommand(owner, subject, noteHtml), ct);
            return MethodLogScope.Result<ActionResult<NoteRecord>>(_methodLog, CreatedAtAction(nameof(Get), new
            {
                id = saved.NoteId,
                saved.EntityTypeId,
                saved.EntityId
            }, saved));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPatch("{id:int}")]
    [RequestSizeLimit(750_000)]
    public async Task<ActionResult<NoteRecord>> Patch(int id, int entityTypeId, string? entityId, [FromBody] JsonElement body, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(NotesController), nameof(Patch));
        try
        {
            var owner = await access.RequireDocumentsNotes(User, entityTypeId, entityId, true, ct);
            var patch = NoteWriteParser.ParsePatch(body);
            return MethodLogScope.Result<ActionResult<NoteRecord>>(_methodLog, Ok(await notes.PatchAsync(
                new PatchNoteCommand(id, owner,
                    patch.Subject is null ? default : FieldChange<string>.Set(patch.Subject),
                    patch.NoteHtml is null ? default : FieldChange<string>.Set(patch.NoteHtml),
                    patch.ExpectedVersion), ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
