using System.Security.Claims;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.UserContext;

namespace ptsOffice.Api.Modules.Auth;
[ApiController]
[Route("api/auth")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AuthController(IAuthService auth, IAntiforgery antiforgery, CredentialEnvelopeService credentials, IUtilLog? appLog = null) : ControllerBase
{
    public sealed record ChallengeInput(string? Operation);
    [AllowAnonymous]
    [EnableRateLimiting("CredentialChallenge")]
    [HttpPost("credential-challenge")]
    [SessionObservation]
    [RequestSizeLimit(1024)]
    public IActionResult CredentialChallenge(ChallengeInput input) => Ok(credentials.Issue(input.Operation));
    [AllowAnonymous]
    [HttpGet("antiforgery")]
    public IActionResult AntiforgeryToken()
    {
        using var _methodLog = appLog?.Track(nameof(AuthController), nameof(AntiforgeryToken));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(new
            {
                token = antiforgery.GetAndStoreTokens(HttpContext).RequestToken
            }));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [AllowAnonymous]
    [EnableRateLimiting("AccountAuthentication")]
    [HttpPost("login")]
    [RequestSizeLimit(16384)]
    public async Task<IActionResult> Login(CredentialEnvelope envelope, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AuthController), nameof(Login));
        try
        {
            var input = credentials.Open(envelope, "login");
            var loggedIn = await auth.LoginAsync(new AuthLoginCommand(input.UserCode, input.Password,
                input.RememberMe, DeviceLabel(Request.Headers.UserAgent.ToString())), ct);
            if (loggedIn is null)
                return MethodLogScope.Result<IActionResult>(_methodLog, InvalidLogin());
            if (AuthSession.TryRead(User, out var previousUser, out var previousSession))
                await auth.RevokeSessionAsync(previousUser, previousSession, ct);
            var principal = await AuthSession.BuildPrincipal(HttpContext, loggedIn.UserId, loggedIn.UserCode,
                loggedIn.DisplayName, loggedIn.SessionId, loggedIn.Roles);
            await HttpContext.SignInAsync(AuthSession.Scheme, principal,
                AuthSession.CookieProperties(loggedIn.CreatedUtc, loggedIn.ExpiresUtc, loggedIn.RememberMe));
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(AuthSession.PublicAccount(HttpContext, principal, loggedIn.UserId, loggedIn.UserCode, loggedIn.DisplayName, loggedIn.Roles)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public sealed record ForgotPasswordInput(string? Identifier);
    [AllowAnonymous]
    [EnableRateLimiting("AccountAuthentication")]
    [HttpPost("forgot-password")]
    public async Task<IActionResult> ForgotPassword(ForgotPasswordInput input, [FromServices] IAccountRecoveryRequests recovery, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(AuthController), nameof(ForgotPassword));
        if (input.Identifier?.Trim() is not { Length: > 0 and <= 50 } identifier || identifier.Any(char.IsControl))
            throw new ApiProblem(422, "Enter a valid account identifier.");
        await recovery.Request(identifier, ct);
        return Accepted(new
        {
            message = "If this account is eligible, password reset instructions will be sent."
        });
    }
    private static string DeviceLabel(string agent)
    {
        if (agent.Length > 2048)
            return "Unknown";
        var browser = agent.Contains("Edg/") ? "Edge" : agent.Contains("Firefox/") ? "Firefox" : agent.Contains("Chrome/") ? "Chrome" : agent.Contains("Safari/") ? "Safari" : "Browser";
        var device = agent.Contains("Android") ? "Android" : agent.Contains("iPhone") || agent.Contains("iPad") ? "iOS" : agent.Contains("Windows") ? "Windows" : agent.Contains("Macintosh") ? "macOS" : agent.Contains("Linux") ? "Linux" : "Unknown";
        return string.IsNullOrWhiteSpace(agent) ? "Unknown" : browser + " / " + device;
    }

    [HttpGet("me")]
    public IActionResult Me()
    {
        using var _methodLog = appLog?.Track(nameof(AuthController), nameof(Me));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(AuthSession.PublicAccount(HttpContext, User, LocalizedAccount.UserId(User),
                User.FindFirstValue("pts_user_code"), User.Identity?.Name, AuthSession.Roles(HttpContext))));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    /// <summary>Refresh role state without renewing or recording background session activity.</summary>
    [HttpGet("me/observe"), SessionObservation]
    public IActionResult ObserveMe() => Me();

    [AllowAnonymous]
    [HttpPost("logout")]
    public async Task<IActionResult> Logout(CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AuthController), nameof(Logout));
        try
        {
            if (AuthSession.TryRead(User, out var userId, out var sessionId))
                await auth.RevokeSessionAsync(userId, sessionId, ct);
            await HttpContext.SignOutAsync(AuthSession.Scheme);
            return MethodLogScope.Result<IActionResult>(_methodLog, NoContent());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [AllowAnonymous]
    [EnableRateLimiting("AccountAuthentication")]
    [HttpPost("activate")]
    [RequestSizeLimit(16384)]
    public async Task<IActionResult> Activate(CredentialEnvelope envelope, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AuthController), nameof(Activate));
        try
        {
            var input = credentials.Open(envelope, "activate");
            var outcome = await auth.ActivateAsync(input.Token, input.Password, ct);
            if (outcome == AuthPasswordOutcome.InvalidPassword)
                throw new ApiProblem(422, "Choose a password of 12 to 128 characters.");
            if (outcome != AuthPasswordOutcome.Succeeded)
                throw new ApiProblem(422, "This activation link is invalid, expired, or already used.");
            return MethodLogScope.Result<IActionResult>(_methodLog, NoContent());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }


    [AllowAnonymous]
    [EnableRateLimiting("AccountAuthentication")]
    [HttpPost("reset-password")]
    [RequestSizeLimit(16384)]
    public async Task<IActionResult> ResetPassword(CredentialEnvelope envelope, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(AuthController), nameof(ResetPassword));
        try
        {
            var input = credentials.Open(envelope, "reset-password");
            var outcome = await auth.ResetPasswordAsync(input.Token, input.Password, ct);
            if (outcome == AuthPasswordOutcome.InvalidPassword)
                throw new ApiProblem(422, "Choose a password of12 to128 characters.");
            if (outcome != AuthPasswordOutcome.Succeeded)
                throw new ApiProblem(422, "This reset link is invalid, expired or already used.");
            if (AuthSession.TryRead(User, out var currentUser, out var currentSession))
                await auth.RevokeSessionAsync(currentUser, currentSession, ct);
            await HttpContext.SignOutAsync(AuthSession.Scheme);
            return NoContent();
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }

    private UnauthorizedObjectResult InvalidLogin() => Unauthorized(new { error = "Invalid user code or password." });
}
