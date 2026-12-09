using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Dapper;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Notifications;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record BrowserPushSubscription(string Endpoint, string P256dh, string Auth);
public sealed record BrowserPushDelivery(string ProtectedSubscription, byte[] KeyFingerprint, Guid SessionId,
    int Ttl, Guid NotificationEventId, bool IsMandatory, string QuietHoursJson, string TimeZoneJson);

public sealed class NotificationSubscriptions(DbExecutor commands, IDataProtectionProvider protection,
    IConfiguration configuration, ApplicationIdentity identity) : INotificationPushSubscriptions
{
    private readonly IDataProtector protector = protection.CreateProtector("PTS.Office.Employee.Notifications.WebPush.v1");
    private static readonly string[] StandardHosts = ["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"];
    public string ApplicationTitle => configuration["Notifications:ApplicationTitle"] is { Length: > 0 and <= 80 } title &&
        !string.IsNullOrWhiteSpace(title) && !title.Any(char.IsControl) ? title : identity.Name;

    public string? PublicKey => configuration["Notifications:WebPush:PublicKey"];
    public string? PrivateKey => configuration["Notifications:WebPush:PrivateKey"];
    public string? Subject => configuration["Notifications:WebPush:Subject"];
    public bool Enabled => configuration.GetValue("Notifications:WebPush:Enabled", false)
        && ValidKey(PublicKey, 65) && ValidKey(PrivateKey, 32) && Uri.TryCreate(Subject, UriKind.Absolute, out var subject)
        && subject.Scheme is "mailto" or "https";
    private byte[] KeyFingerprint => Hash(PublicKey!);

    public static bool ValidKey(string? key, int length)
    {
        if (string.IsNullOrEmpty(key) || key.Length > 100 || !key.All(c => char.IsAsciiLetterOrDigit(c) || c is '-' or '_'))
            return false;
        try
        {
            var bytes = WebEncoders.Base64UrlDecode(key);
            return bytes.Length == length && (length != 65 || bytes[0] == 4);
        }
        catch (FormatException) { return false; }
    }

    public bool ValidEndpoint(string? endpoint)
    {
        if (endpoint is null || endpoint.Length > 900 || endpoint.Trim() != endpoint || !Uri.TryCreate(endpoint, UriKind.Absolute, out var uri)
            || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length != 0
            || uri.Fragment.Length != 0 || uri.AbsolutePath.Length < 2 || uri.HostNameType != UriHostNameType.Dns)
            return false;
        var allowed = configuration.GetSection("Notifications:WebPush:AdditionalEndpointHosts").Get<string[]>() ?? [];
        return StandardHosts.Concat(allowed).Contains(uri.IdnHost, StringComparer.OrdinalIgnoreCase);
    }

    public async Task Save(int userId, Guid sessionId, BrowserPushSubscription subscription, CancellationToken ct)
    {
        if (!Enabled)
            throw new ApiProblem(503, "Browser notifications are unavailable.");
        if (!ValidEndpoint(subscription.Endpoint) || !ValidKey(subscription.P256dh, 65) || !ValidKey(subscription.Auth, 16))
            throw new ApiProblem(422, "Invalid browser push subscription.");
        await commands.ExecuteMasterDataAsync(async token =>
        {
            var result = await commands.ExecuteScalarAsync<int>("""
                DECLARE @Existing BIGINT = (SELECT SubscriptionId FROM dbo.AppNotificationPushSubscriptions WHERE EndpointHash=@EndpointHash);
                IF EXISTS(SELECT 1 FROM dbo.AppNotificationPushSubscriptions p
                    JOIN dbo.UserSessions s ON s.SessionId=p.SessionId AND s.UserId=p.UserId
                    WHERE p.SubscriptionId=@Existing AND p.DisabledUtc IS NULL AND p.UserId<>@UserId
                       AND s.RevokedUtc IS NULL AND s.ExpiresUtc>SYSUTCDATETIME() AND s.AbsoluteExpiresUtc>SYSUTCDATETIME())
                    SELECT 0;
                ELSE IF NOT EXISTS(SELECT 1 FROM dbo.UserSessions WHERE SessionId=@SessionId AND UserId=@UserId
                    AND RevokedUtc IS NULL AND ExpiresUtc>SYSUTCDATETIME() AND AbsoluteExpiresUtc>SYSUTCDATETIME())
                    SELECT 0;
                ELSE IF @Existing IS NULL AND (SELECT COUNT(*) FROM dbo.NotificationPushCandidates(@UserId,SYSUTCDATETIME()))>=10
                    SELECT 0;
                ELSE
                BEGIN
                    IF @Existing IS NULL
                        INSERT dbo.AppNotificationPushSubscriptions(EndpointHash,UserId,SessionId,ProtectedSubscription,KeyFingerprint)
                        VALUES (@EndpointHash,@UserId,@SessionId,@ProtectedSubscription,@KeyFingerprint);
                    ELSE
                        UPDATE dbo.AppNotificationPushSubscriptions SET UserId=@UserId,SessionId=@SessionId,
                            ProtectedSubscription=@ProtectedSubscription,KeyFingerprint=@KeyFingerprint,DisabledUtc=NULL,UpdatedUtc=SYSUTCDATETIME()
                        WHERE SubscriptionId=@Existing;
                    SELECT 1;
                END;
                """, new
            {
                userId,
                sessionId,
                EndpointHash = Hash(subscription.Endpoint),
                ProtectedSubscription = protector.Protect(JsonSerializer.Serialize(subscription)),
                KeyFingerprint
            }, ct: token);
            if (result != 1)
                throw new ApiProblem(409, "The browser subscription is unavailable for this session.");
            return true;
        }, ct);
    }

    public async Task<bool> RequiresRenewal(int userId, string endpoint, CancellationToken ct)
    {
        if (!Enabled || !ValidEndpoint(endpoint))
            throw new ApiProblem(422, "Invalid browser push subscription.");
        return await commands.ExecuteScalarAsync<bool>("""
            SELECT CONVERT(bit, CASE WHEN EXISTS (
                SELECT 1 FROM dbo.AppNotificationPushSubscriptions
                WHERE UserId=@UserId AND EndpointHash=@EndpointHash
                    AND (DisabledUtc IS NOT NULL OR KeyFingerprint<>@KeyFingerprint)
            ) THEN 1 ELSE 0 END);
            """, new
        {
            userId,
            EndpointHash = Hash(endpoint),
            KeyFingerprint
        }, ct: ct);
    }

    public async Task Disable(int userId, Guid sessionId, string endpoint, CancellationToken ct)
    {
        if (string.IsNullOrEmpty(endpoint) || endpoint.Length > 900)
            throw new ApiProblem(422, "Invalid push endpoint.");
        await commands.ExecuteAsync("""
            UPDATE dbo.AppNotificationPushSubscriptions SET DisabledUtc=SYSUTCDATETIME()
            WHERE EndpointHash=@EndpointHash AND UserId=@UserId AND SessionId=@SessionId AND DisabledUtc IS NULL;
            """, new
        {
            userId,
            sessionId,
            EndpointHash = Hash(endpoint)
        }, ct: ct);
    }

    public async Task DisableDelivery(NotificationWork work, Guid sessionId, CancellationToken ct)
    {
        await commands.ExecuteAsync("""
            UPDATE dbo.AppNotificationPushSubscriptions SET DisabledUtc=SYSUTCDATETIME()
            WHERE SubscriptionId=@SubscriptionId AND UserId=@UserId AND SessionId=@SessionId AND DisabledUtc IS NULL
                AND KeyFingerprint=@KeyFingerprint;
            """, new
        {
            work.SubscriptionId,
            work.UserId,
            sessionId,
            KeyFingerprint
        }, ct: ct);
    }

    public async Task<BrowserPushDelivery?> FindDelivery(NotificationWork work, CancellationToken ct)
    {
        return await commands.QuerySingleOrDefaultAsync<BrowserPushDelivery>("""
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            SELECT p.ProtectedSubscription,p.KeyFingerprint,p.SessionId,
                DATEDIFF(second,@Now,CASE WHEN n.ExpiresUtc<w.DueUntil THEN n.ExpiresUtc ELSE w.DueUntil END) Ttl,
                n.EventId NotificationEventId,n.IsMandatory,
                COALESCE(quiet.EffectiveJson,N'"off"') QuietHoursJson,COALESCE(zone.EffectiveJson,N'"UTC"') TimeZoneJson
            FROM dbo.NotificationPushCandidates(@UserId,@Now) p
            JOIN dbo.NotificationUserState(@UserId,@Now) state ON state.NotificationId=@NotificationId
            JOIN dbo.AppNotifications n ON n.NotificationId=state.NotificationId
            JOIN dbo.AppNotificationOutbox o ON o.WorkId=@WorkId AND o.LeaseId=@LeaseId AND o.Status='Processing'
            CROSS APPLY (SELECT DATEADD(minute,30,o.EnqueuedUtc) DueUntil) w
            OUTER APPLY (SELECT COALESCE(CASE WHEN s.IsUserOverridable=1 THEN u.ValueJson END,s.ValueJson,s.DefaultValueJson) EffectiveJson
                FROM dbo.AppSettings s LEFT JOIN dbo.AppUserPreferences u ON u.SettingKey=s.SettingKey AND u.UserId=@UserId
                WHERE s.SettingKey='notification.quietHours') quiet
            OUTER APPLY (SELECT COALESCE(CASE WHEN s.IsUserOverridable=1 THEN u.ValueJson END,s.ValueJson,s.DefaultValueJson) EffectiveJson
                FROM dbo.AppSettings s LEFT JOIN dbo.AppUserPreferences u ON u.SettingKey=s.SettingKey AND u.UserId=@UserId
                WHERE s.SettingKey='format.timeZone') zone
            WHERE p.SubscriptionId=@SubscriptionId AND state.ReadUtc IS NULL
                AND state.State NOT IN ('Closed','Resolved','Expired','Postponed') AND w.DueUntil>@Now;
            """, work, ct: ct);
    }

    public BrowserPushSubscription? OpenDelivery(BrowserPushDelivery item)
    {
        if (!item.KeyFingerprint.AsSpan().SequenceEqual(KeyFingerprint))
            return null;
        var subscription = JsonSerializer.Deserialize<BrowserPushSubscription>(protector.Unprotect(item.ProtectedSubscription));
        return subscription is not null && ValidEndpoint(subscription.Endpoint) ? subscription : null;
    }

    private static byte[] Hash(string value) => SHA256.HashData(Encoding.UTF8.GetBytes(value));
}
