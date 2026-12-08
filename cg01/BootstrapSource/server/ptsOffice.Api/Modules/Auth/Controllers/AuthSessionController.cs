using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
namespace ptsOffice.Api.Modules.Auth;
[ApiController]
[Authorize(AuthenticationSchemes = AuthSession.Scheme)]
[Route("api/auth/session")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AuthSessionController(IUtilLog? appLog = null) : ControllerBase
{
    /// <summary>Observe the validated session without renewing it or recording background activity.</summary>
    [HttpGet("status"), SessionObservation]
    [ProducesResponseType<SessionStatusDto>(200)]
    public IActionResult Status()
    {
        using var trace = appLog?.Track(nameof(AuthSessionController), nameof(Status));
        return Ok(AuthSession.Status(HttpContext));
    }
    /// <summary>Apply the existing sliding/cookie policy; never revive an expired session.</summary>
    [HttpPost("extend")]
    [ProducesResponseType<SessionStatusDto>(200)]
    public IActionResult Extend()
    {
        using var trace = appLog?.Track(nameof(AuthSessionController), nameof(Extend));
        return Ok(AuthSession.Status(HttpContext));
    }
}
