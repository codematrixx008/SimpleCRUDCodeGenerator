using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.UserContext;

namespace ptsOffice.Api.Modules.AppChoices;
[ApiController]
[Authorize(Policy = "AppChoiceTranslationAdmin")]
[Route("api/app-choices/{id:int}/translations/{language}")]
public sealed class AppChoiceTranslationsController(IAppChoiceTranslationService service, IUtilLog? appLog = null) : ControllerBase
{
    public sealed record DisplayLabelWrite(string? DisplayLabel);
    [HttpPut]
    public async Task<IActionResult> Put(int id, string language, DisplayLabelWrite input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceTranslationsController), nameof(Put));
        try
        {
            var label = AppChoiceTranslationLabels.Normalize(input.DisplayLabel);
            if (!AppChoiceTranslationLabels.IsValid(label))
                throw new ApiProblem(422, "A translated label must contain 1 to 200 characters.");
            return MethodLogScope.Result<IActionResult>(_methodLog, await (Write(id, language, label, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpDelete]
    public async Task<IActionResult> Delete(int id, string language, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AppChoiceTranslationsController), nameof(Delete));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, await (Write(id, language, null, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private async Task<IActionResult> Write(int id, string language, string? label, CancellationToken ct)
    {
        _ = LocalizedAccount.UserId(User);
        if (!await service.WriteAsync(id, language, label, ct))
            return NotFound();
        return NoContent();
    }
}
