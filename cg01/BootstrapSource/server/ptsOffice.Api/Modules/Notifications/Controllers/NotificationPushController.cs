using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

[ApiController]
[Authorize(AuthenticationSchemes = AuthSession.Scheme)]
[EnableRateLimiting("NotificationConnection")]
[RequestSizeLimit(4096)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/notifications/push")]
public sealed class NotificationPushController(INotificationPushService subscriptions, IUtilLog log) : ControllerBase
{
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public sealed record EndpointInput(string Endpoint);

    [HttpGet("config")]
    public object Config()
    {
        using var diagnosticScope = log.Track(nameof(NotificationPushController), nameof(Config));
        try
        {
            return new
            {
                enabled = subscriptions.Enabled,
                publicKey = subscriptions.Enabled ? subscriptions.PublicKey : null
            };

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpPut("subscription")]
    public async Task<IActionResult> Subscribe(BrowserPushSubscription body, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationPushController), nameof(Subscribe));
        try
        {
            if (!AuthSession.TryRead(User, out var userId, out var sessionId))
                return Unauthorized();
            await subscriptions.Subscribe(NotificationAccountScope.Require(HttpContext, userId), sessionId, body, ct);
            return NoContent();

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpPost("subscription/check")]
    public async Task<IActionResult> CheckSubscription(EndpointInput body, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationPushController), nameof(CheckSubscription));
        try
        {
            if (!AuthSession.TryRead(User, out var userId, out _))
                return Unauthorized();
            return Ok(new
            {
                requiresRenewal = await subscriptions.RequiresRenewal(
                NotificationAccountScope.Require(HttpContext, userId), body.Endpoint, ct)
            });

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpDelete("subscription")]
    public async Task<IActionResult> Unsubscribe(EndpointInput body, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationPushController), nameof(Unsubscribe));
        try
        {
            if (!AuthSession.TryRead(User, out var userId, out var sessionId))
                return Unauthorized();
            await subscriptions.Unsubscribe(NotificationAccountScope.Require(HttpContext, userId), sessionId, body.Endpoint, ct);
            return NoContent();

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }
}
