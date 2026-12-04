using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Auth;

namespace ptsOffice.Api.Modules.Notifications;

[ApiController]
[Authorize(AuthenticationSchemes = AuthSession.Scheme)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/notifications/publishing")]
public sealed class NotificationPublishingController(INotificationPublishingOperations operations, IConfiguration configuration,
    NotificationModuleScope moduleScopes, NotificationAudienceRules audience) : ControllerBase
{
    public sealed record ReleaseRequest(string? Reason);
    [JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
    public sealed record AudienceRequest(int[]? UserIds, int[]? DepartmentIds, int[]? RoleIds,
        int[]? ManagerEmployeeIds, bool AllActive);

    private int RequireAdministrator()
    {
        var id = NotificationAccountScope.Require(HttpContext, User.GetLocalUserId());
        if (id <= 0 || !User.HasRoleCode(AccountRoleClaims.AdministratorCode) ||
            !configuration.GetValue("Notifications:Publishing:Enabled", false))
            throw new ApiProblem(403, "Notification publishing and emergency release require Administrator access.");
        return id;
    }

    private DelegatedNotificationScope RequireDelegatedSender()
    {
        var id = NotificationAccountScope.Require(HttpContext, User.GetLocalUserId());
        if (!NotificationPublishingAccess.CanDelegate(configuration, User))
            throw new ApiProblem(403, "Delegated notification sending is not enabled for this account.");
        return new(id, NotificationPublishingAccess.RoleCodes(configuration),
            configuration.GetValue("Notifications:Publishing:DelegatedTeamOnly", true));
    }

    [HttpGet("options/{kind}")]
    public async Task<IActionResult> Options(string kind, CancellationToken ct, [FromQuery] string? search = null,
        [FromQuery] int page = 0, [FromQuery] int pageSize = 25, [FromQuery] int? resolveId = null,
        [FromQuery] bool delegated = false)
    {
        var scope = delegated ? RequireDelegatedSender() : null;
        var userId = scope?.SenderUserId ?? RequireAdministrator();
        if (page is < 0 or > 10000 || pageSize is < 1 or > 100 || resolveId is <= 0 || search?.Length > 150)
            throw new ApiProblem(422, "Invalid audience lookup parameters.");
        var (items, totalCount) = await operations.AudienceOptions(kind, search?.Trim() ?? "", page, pageSize, resolveId, scope, ct);
        return Ok(new { viewerUserId = userId, items, totalCount });
    }

    [HttpPost("delegated")]
    [RequestSizeLimit(32768)]
    public async Task<IActionResult> PublishDelegated(NotificationPublish body, CancellationToken ct)
    {
        var scope = RequireDelegatedSender();
        if (body.LockMode != "None" || body.Severity != "Normal" || body.Template != "OfficeAnnouncement" || body.AllActive ||
            string.IsNullOrWhiteSpace(body.Subject) || string.IsNullOrWhiteSpace(body.CustomMessage) ||
            body.StartsUtc.HasValue || body.StartsLocal is not null || body.ExpiresUtc.HasValue || body.ExpiresLocal is not null)
            throw new ApiProblem(422, "Delegated sending allows immediate normal notifications only.");
        var id = await operations.Publish(body, $"User:{scope.SenderUserId}", ct, scope.SenderUserId, scope);
        return Ok(new { id = id.ToString(CultureInfo.InvariantCulture), viewerUserId = scope.SenderUserId });
    }

    [HttpGet("sent/{notificationId:long}/recipients")]
    public async Task<IActionResult> SentRecipients(long notificationId, CancellationToken ct, [FromQuery] int afterUserId = 0)
    {
        var userId = NotificationAccountScope.Require(HttpContext, User.GetLocalUserId());
        if (notificationId <= 0 || afterUserId < 0) throw new ApiProblem(422, "Invalid notification or recipient cursor.");
        if (await operations.PublishedDetail(notificationId, userId, ct) is null) return NotFound();
        return Ok(new { viewerUserId = userId, items = await operations.Recipients(notificationId, afterUserId, ct, userId) });
    }

    public sealed record DraftRequest(JsonElement Content, Guid? Revision);
    public sealed record DraftDeleteRequest(Guid Revision);

    [HttpGet("policies")]
    public async Task<IActionResult> Policies(CancellationToken ct)
    {
        var userId = RequireAdministrator();
        return Ok(new { viewerUserId = userId, items = await operations.WorkspacePolicies(ct),
            moduleScopes = moduleScopes.Codes, businessSelectors = audience.BusinessSelectors?.Keys.ToArray() ?? [] });
    }

    [HttpPost("policies")]
    [RequestSizeLimit(4096)]
    public async Task<IActionResult> SavePolicy(WorkspaceNotificationPolicy body, CancellationToken ct)
    {
        var userId = RequireAdministrator();
        return Ok(new { viewerUserId = userId, item = await operations.SaveWorkspacePolicy(body, userId, ct) });
    }

    [HttpGet("drafts")]
    public async Task<IActionResult> Drafts(CancellationToken ct)
    {
        var userId = RequireAdministrator();
        return Ok(new { viewerUserId = userId, items = await operations.ListDrafts(userId, ct) });
    }

    [HttpGet("draft")]
    public async Task<IActionResult> Draft(CancellationToken ct, [FromQuery] Guid? revision = null)
    {
        var userId = RequireAdministrator();
        var draft = await operations.GetDraft(userId, revision, ct);
        return Ok(new { viewerUserId = userId, draft = draft is null ? null : new { content = JsonSerializer.Deserialize<JsonElement>(draft.Content), draft.Revision } });
    }

    [HttpPost("draft")]
    [RequestSizeLimit(32768)]
    public async Task<IActionResult> SaveDraft(DraftRequest body, CancellationToken ct)
    {
        var userId = RequireAdministrator();
        if (body.Content.ValueKind != JsonValueKind.Object || body.Content.GetRawText().Length > 16000)
            throw new ApiProblem(422, "Invalid draft content.");
        var draft = await operations.SaveDraft(userId, body.Content.GetRawText(), body.Revision, ct);
        return Ok(new { viewerUserId = userId, revision = draft.Revision });
    }

    [HttpPost("draft/discard")]
    public async Task<IActionResult> DiscardDraft(DraftDeleteRequest body, CancellationToken ct)
    {
        var userId = RequireAdministrator();
        if (!await operations.DeleteDraft(userId, body.Revision, ct))
            throw new ApiProblem(409, "Draft changed or was already discarded. Reload.");
        return Ok(new { viewerUserId = userId });
    }

    [HttpGet("{notificationId:long}/activity")]
    public async Task<IActionResult> Activity(long notificationId, CancellationToken ct, [FromQuery] long? before = null)
    {
        var userId = RequireAdministrator();
        if (notificationId <= 0 || before is <= 0) throw new ApiProblem(422, "Invalid activity cursor.");
        var items = await operations.Activity(notificationId, before, ct);
        return Ok(new { viewerUserId = userId, items });
    }

    [HttpPost("{notificationId:long}/withdraw")]
    [RequestSizeLimit(4096)]
    public async Task<IActionResult> Withdraw(long notificationId, ReleaseRequest body, CancellationToken ct)
    {
        var actor = RequireAdministrator();
        var reason = body.Reason?.Trim();
        if (notificationId <= 0 || string.IsNullOrWhiteSpace(reason) || reason.Length > 240 || reason.Any(char.IsControl))
            throw new ApiProblem(422, "A valid notification and withdrawal reason are required.");
        var affected = await operations.Withdraw(notificationId, actor, reason, ct);
        if (affected == 0) throw new ApiProblem(409, "No unresolved active or scheduled recipients remain.");
        return Ok(new { viewerUserId = actor, affected });
    }

    [HttpPost("{notificationId:long}/recipients/{recipientUserId:int}/remind")]
    public async Task<IActionResult> Remind(long notificationId, int recipientUserId, CancellationToken ct)
    {
        var actor = RequireAdministrator();
        if (notificationId <= 0 || recipientUserId <= 0) throw new ApiProblem(422, "Invalid recipient.");
        if (!await operations.Remind(notificationId, recipientUserId, actor, ct))
            throw new ApiProblem(409, "Recipient is not eligible for a reminder or was reminded in the last 15 minutes.");
        return Ok(new { viewerUserId = actor });
    }

    [HttpPost("preview")]
    [RequestSizeLimit(32768)]
    public async Task<IActionResult> Preview(AudienceRequest body, CancellationToken ct)
    {
        var userId = RequireAdministrator();
        var accounts = await operations.PreviewAudience(body.UserIds, body.DepartmentIds, body.RoleIds,
            body.ManagerEmployeeIds, body.AllActive, ct);
        return Ok(new { viewerUserId = userId, accounts });
    }

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct, [FromQuery] long? before = null)
    {
        var userId = RequireAdministrator();
        if (before is <= 0) throw new ApiProblem(422, "Invalid list cursor.");
        var items = await operations.ListPublished(null, before, ct);
        return Ok(new { viewerUserId = userId, items });
    }

    [HttpGet("sent")]
    public async Task<IActionResult> Sent(CancellationToken ct, [FromQuery] long? before = null)
    {
        var userId = NotificationAccountScope.Require(HttpContext, User.GetLocalUserId());
        if (userId <= 0 || before is <= 0) throw new ApiProblem(422, "Invalid account or list cursor.");
        var items = await operations.ListPublished(userId, before, ct);
        return Ok(new { viewerUserId = userId, items });
    }

    [HttpGet("{notificationId:long}")]
    public async Task<IActionResult> Detail(long notificationId, CancellationToken ct)
    {
        var userId = RequireAdministrator();
        var item = await operations.PublishedDetail(notificationId, null, ct);
        return item is null ? NotFound() : Ok(new { viewerUserId = userId, item });
    }

    [HttpGet("sent/{notificationId:long}")]
    public async Task<IActionResult> SentDetail(long notificationId, CancellationToken ct)
    {
        var userId = NotificationAccountScope.Require(HttpContext, User.GetLocalUserId());
        if (userId <= 0) throw new ApiProblem(403, "Local account required.");
        var item = await operations.PublishedDetail(notificationId, userId, ct);
        return item is null ? NotFound() : Ok(new { viewerUserId = userId, item });
    }

    [HttpGet("{notificationId:long}/recipients")]
    public async Task<IActionResult> Recipients(long notificationId, CancellationToken ct, [FromQuery] int afterUserId = 0)
    {
        var userId = RequireAdministrator();
        if (notificationId <= 0 || afterUserId < 0) throw new ApiProblem(422, "Invalid notification or recipient cursor.");
        var items = await operations.Recipients(notificationId, afterUserId, ct);
        return Ok(new { viewerUserId = userId, items });
    }

    [HttpPost]
    [RequestSizeLimit(32768)]
    public async Task<IActionResult> Publish(NotificationPublish body, CancellationToken ct)
    {
        var userId = RequireAdministrator();
        if (body.LockMode is null or "Legacy" || body.AllActive ||
            (body.LockMode == "ModuleWriteLock" && string.IsNullOrWhiteSpace(body.LockModule)) ||
            string.IsNullOrWhiteSpace(body.Subject) ||
            string.IsNullOrWhiteSpace(body.CustomMessage))
            throw new ApiProblem(422, "Supply subject, message, an explicit lock mode and selected recipient IDs from the audience preview.");
        var id = await operations.Publish(body, $"User:{userId}", ct, userId);
        return Ok(new { id = id.ToString(CultureInfo.InvariantCulture), viewerUserId = userId });
    }

    [HttpPost("{notificationId:long}/recipients/{recipientUserId:int}/release")]
    [RequestSizeLimit(4096)]
    public async Task<IActionResult> Release(long notificationId, int recipientUserId, ReleaseRequest body, CancellationToken ct)
    {
        var actorUserId = RequireAdministrator();
        var reason = body.Reason?.Trim();
        if (notificationId <= 0 || recipientUserId <= 0 || string.IsNullOrWhiteSpace(reason) ||
            reason.Length > 240 || reason.Any(char.IsControl))
            throw new ApiProblem(422, "A valid recipient and emergency release reason are required.");
        return await operations.Release(notificationId, recipientUserId, actorUserId, reason, ct)
            ? NoContent() : Conflict(new { error = "The notification is no longer pending." });
    }
}
