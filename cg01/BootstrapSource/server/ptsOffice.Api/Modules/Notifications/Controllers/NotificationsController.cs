using System.Globalization;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.UserContext;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

[ApiController]
[Authorize(AuthenticationSchemes = AuthSession.Scheme)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/notifications")]
public sealed class NotificationsController(INotificationInboxService notifications, IConfiguration configuration, IUtilLog log) : ControllerBase
{
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public sealed record ReadRequest(string? Version);
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public sealed record ActionRequest(string? Version, Guid OperationId, string? Action, int? Minutes, string? Note = null);
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public sealed record ReadAllRequest(string MaxId, DateTimeOffset Cutoff);
    private int UserId => NotificationAccountScope.Require(HttpContext, LocalizedAccount.UserId(User));

    [HttpGet("summary")]
    public async Task<object> Summary(CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(Summary));
        try
        {
            var snapshot = await notifications.Summary(UserId, ct);
            return new
            {
                snapshot.Unread,
                maxId = Id(snapshot.MaxId),
                snapshot.SnapshotUtc,
                operatorAccess = NotificationOperatorAccess.CanView(configuration, User),
                publishingAccess = User.GetLocalUserId() > 0 && User.HasRoleCode(AccountRoleClaims.AdministratorCode) && configuration.GetValue("Notifications:Publishing:Enabled", false),
                delegatedSendingAccess = NotificationPublishingAccess.CanDelegate(configuration, User),
                viewerUserId = UserId
            };

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpGet("restriction")]
    public async Task<object> Restriction(CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(Restriction));
        try
        {
            var item = await notifications.Gate(UserId, ct);
            return new
            {
                item = item is null ? null : Format(item),
                enabled = notifications.GateEnabled || item is not null,
                viewerUserId = UserId
            };

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> Detail(long id, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(Detail));
        try
        {
            var item = await notifications.Detail(UserId, id, ct);
            return item is null ? NotFound() : Ok(Format(item));

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpGet]
    public async Task<object> List(CancellationToken ct, [FromQuery] long? before = null,
        [FromQuery] int limit = 20, [FromQuery] string bucket = "inbox", [FromQuery] bool unread = false)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(List));
        try
        {
            if (limit is < 1 or > 50 || before is <= 0 || bucket is not ("inbox" or "history" or "needs-action" or "postponed"))
                throw new ApiProblem(422, "Invalid notification list options.");
            var (rows, total) = await notifications.List(UserId, before, limit + 1, bucket, unread, ct);
            return new
            {
                items = rows.Take(limit).Select(Format),
                total,
                viewerUserId = UserId,
                nextCursor = rows.Count > limit ? Id(rows[limit - 1].NotificationId) : null,
            };

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [RequestSizeLimit(4096)]
    [HttpPost("{id:long}/read")]
    public async Task<IActionResult> Read(long id, ReadRequest body, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(Read));
        try
        {
            return await notifications.Apply(UserId, id, "Read", Guid.NewGuid(), Version(body.Version), null, ct) ? NoContent() : NotFound();

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [RequestSizeLimit(4096)]
    [HttpPost("{id:long}/actions")]
    public async Task<IActionResult> Change(long id, ActionRequest body, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(Change));
        try
        {
            var note = string.IsNullOrWhiteSpace(body.Note) ? null : body.Note.Trim();
            if (id <= 0 || body.OperationId == Guid.Empty || body.Action is not ("Read" or "Seen" or "Click" or "Acknowledge" or "Close" or "Postpone")
                || (body.Action != "Postpone" && body.Minutes is not null)
                || (note is not null && (body.Action is not ("Acknowledge" or "Close") || note.Length > 240 || note.Any(char.IsControl))))
                throw new ApiProblem(422, "Invalid notification action.");
            return await notifications.Apply(UserId, id, body.Action, body.OperationId, Version(body.Version), body.Minutes, ct, note)
                ? NoContent() : NotFound();

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [RequestSizeLimit(4096)]
    [HttpPost("read-all")]
    public async Task<IActionResult> ReadAll(ReadAllRequest body, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(ReadAll));
        try
        {
            if (!long.TryParse(body.MaxId, NumberStyles.None, CultureInfo.InvariantCulture, out var id) || body.Cutoff == default)
                throw new ApiProblem(422, "A valid notification snapshot is required.");
            await notifications.MarkAll(UserId, id, body.Cutoff, ct);
            return NoContent();

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpGet("{id:long}/history")]
    public async Task<IActionResult> History(long id, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(History));
        try
        {
            var history = await notifications.History(UserId, id, ct);
            return history is null ? NotFound() : Ok(new
            {
                entries = history,
                viewerUserId = UserId
            });

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    [HttpGet("target/{eventId:guid}")]
    public async Task<IActionResult> Target(Guid eventId, CancellationToken ct)
    {
        await using var diagnosticScope = await log.TrackAsync(nameof(NotificationsController), nameof(Target));
        try
        {
            return await notifications.CanOpenPush(UserId, eventId, ct) ? Ok(new
            {
                viewerUserId = UserId
            }) : NotFound();

        }
        catch (Exception exception)
        {
            diagnosticScope.Failed(exception);
            throw;
        }
    }

    private static string Id(long id) => id.ToString(CultureInfo.InvariantCulture);

    private static byte[] Version(string? value)
    {
        var buffer = new byte[8];
        if (value is null || !Convert.TryFromBase64String(value, buffer, out var length) || length != buffer.Length)
            throw new ApiProblem(422, "A valid notification version is required.");
        return buffer;
    }

    private object Format(NotificationView row) => new
    {
        id = Id(row.NotificationId),
        viewerUserId = UserId,
        row.PolicyVersion,
        row.MessageVersion,
        row.LockMode,
        row.LockModule,
        row.Subject,
        row.CustomMessage,
        row.Category,
        row.SenderUserId,
        postponeOptions = AllowedPostponements(row),
        row.EventType,
        row.MessageKey,
        row.Severity,
        row.PanelKey,
        row.RelatedEntityTypeId,
        row.RelatedEntityId,
        row.RelatedEntityName,
        row.IsMandatory,
        row.CreatedUtc,
        row.StartsUtc,
        row.ExpiresUtc,
        row.ReadUtc,
        row.PostponedUntilUtc,
        row.PostponeCount,
        row.State,
        version = Convert.ToBase64String(row.Version),
    };

    private static int[] AllowedPostponements(NotificationView row)
    {
        if (row.LockMode == "ApplicationFullLock" || row.State != "ActionRequired" || row.PostponeCount >= row.MaxPostpones)
            return [];
        return new[] { (Minutes: 15, Allowed: row.Allow15), (Minutes: 60, Allowed: row.Allow60) }
            .Where(item => item.Allowed && (row.ExpiresUtc is null || row.EvaluatedUtc.AddMinutes(item.Minutes) < row.ExpiresUtc))
            .Select(item => item.Minutes).ToArray();
    }
}


internal static class NotificationAccountScope
{
    public static int Require(HttpContext context, int user)
    {
        if (context.Request.Headers.TryGetValue("X-Notification-Account", out var expected) &&
            !string.Equals(expected.ToString(), user.ToString(CultureInfo.InvariantCulture), StringComparison.Ordinal))
            throw new ApiProblem(409, "The notification account has changed.", code: "NOTIFICATION_ACCOUNT_CHANGED");
        return user;
    }
}
