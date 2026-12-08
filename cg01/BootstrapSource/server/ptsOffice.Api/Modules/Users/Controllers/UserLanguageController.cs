using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.UserContext;

namespace ptsOffice.Api.Modules.Users;
[ApiController]
[Authorize(Policy = "Account")]
[Route("api/account/ui-language")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class UserLanguageController(IUserLanguageService service, IUtilLog? appLog = null) : ControllerBase
{
    public sealed record LanguageWrite(string? Language);
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(UserLanguageController), nameof(Get));
        try
        {
            var selection = await service.GetAsync(LocalizedAccount.UserId(User), ct);
            if (!selection.IsActive)
                return MethodLogScope.Result<IActionResult>(_methodLog, Forbid());
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(new
            {
                userId = selection.UserId,
                language = selection.Language
            }));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPut]
    public async Task<IActionResult> Put(LanguageWrite input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(UserLanguageController), nameof(Put));
        try
        {
            var selection = await service.PutAsync(LocalizedAccount.UserId(User), input.Language, ct);
            if (!selection.IsActive)
                return MethodLogScope.Result<IActionResult>(_methodLog, Forbid());
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(new
            {
                language = selection.Language
            }));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
