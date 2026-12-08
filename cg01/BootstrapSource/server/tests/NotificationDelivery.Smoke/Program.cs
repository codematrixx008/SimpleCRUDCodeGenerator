using System.Net;
using System.Globalization;
using System.Text.Json;
using System.Security.Cryptography;
using Dapper;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Modules.Notifications;
using ptsOffice.Api.Configuration;

if (Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL") != "1")
    throw new InvalidOperationException("Use a disposable and seeded SQL Server test database.");
var connection = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
    ?? throw new InvalidOperationException("Set the disposable test connection string.");
await PushFixture.Run(new SqlConnectionStringBuilder(connection));

internal static class PushFixture
{
    private static void Check(bool matched, string message)
    {
        if (!matched) throw new InvalidOperationException(message);
    }

    private static string Encode(byte[] value) => WebEncoders.Base64UrlEncode(value);

    public static async Task Run(SqlConnectionStringBuilder connection)
    {
        using var privateKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var vapid = privateKey.ExportParameters(true);
        string Public(ECParameters key) => Encode([4, .. key.Q.X!, .. key.Q.Y!]);
        var settings = new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = connection.ConnectionString,
            ["Application:Code"] = "PTS_OFFICE_EMPLOYEE",
            ["Application:Name"] = "PTS Office Employee",
            ["Notifications:WebPush:Enabled"] = "true",
            ["Notifications:WebPush:PublicKey"] = Public(vapid),
            ["Notifications:WebPush:PrivateKey"] = Encode(vapid.D!),
            ["Notifications:WebPush:Subject"] = "mailto:fixture@example.test",
        };
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(settings).Build();
        var connections = new SqlConnectionFactory(configuration);
        var accounts = new AccountRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections));
        var a = (await accounts.FindLogin("EMP-001", default))!;
        var b = (await accounts.FindLogin("EMP-002", default))!;
        var now = DateTime.UtcNow;
        var aSession = Guid.NewGuid();
        var bSession = Guid.NewGuid();
        Check(await accounts.CreateSession(a, aSession, false, now, now.AddMinutes(15), now.AddHours(1), default), "Unable to create push session.");
        Check(await accounts.CreateSession(b, bSession, false, now, now.AddMinutes(15), now.AddHours(1), default), "Unable to create second push session.");
        using var browserKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var endpoint = new BrowserPushSubscription("https://fcm.googleapis.com/fcm/send/disposable-pts-fixture",
            Public(browserKey.ExportParameters(false)), Encode(RandomNumberGenerator.GetBytes(16)));
        var protection = new EphemeralDataProtectionProvider();
        var subscriptions = new NotificationSubscriptions(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections), protection, configuration, ApplicationIdentity.FromConfiguration(configuration));
        Check(!subscriptions.ValidEndpoint("https://127.0.0.1/private") &&
            !subscriptions.ValidEndpoint("https://fcm.googleapis.com.example.test/private") &&
            !subscriptions.ValidEndpoint("https://fcm.googleapis.com:8443/private") &&
            !subscriptions.ValidEndpoint("http://fcm.googleapis.com/private"), "Unexpected push endpoint was accepted.");
        await subscriptions.Save(a.UserId, aSession, endpoint, default);
        try
        {
            await subscriptions.Save(b.UserId, bSession, endpoint, default);
            throw new InvalidOperationException("Another account claimed a live endpoint.");
        }
        catch (ApiProblem) { }
        await subscriptions.Disable(b.UserId, bSession, endpoint.Endpoint, default);

        await using var db = connections.Create();
        var job = await db.QuerySingleAsync<NotificationWork>("""
            DECLARE @NotificationEvent UNIQUEIDENTIFIER=NEWID(), @Lease UNIQUEIDENTIFIER=NEWID();
            INSERT dbo.AppNotifications(EventId,EventType,MessageKey,Severity,PanelKey)
            VALUES(@NotificationEvent,'OfficeAnnouncement','NotificationOfficeNotice','Normal','Announcement');
            DECLARE @Id BIGINT=SCOPE_IDENTITY();
            INSERT dbo.AppNotificationRecipients(NotificationId,UserId,ActivatedUtc) VALUES(@Id,@UserId,SYSUTCDATETIME());
            INSERT dbo.AppNotificationOutbox(EventId,EventType,UserId,NotificationId,SubscriptionId,Status,LeaseId,LeaseUntilUtc,Attempts)
            OUTPUT INSERTED.WorkId,INSERTED.EventId,INSERTED.EventType,INSERTED.UserId,
                TODATETIMEOFFSET(INSERTED.OccurredUtc,'+00:00') AS OccurredUtc,INSERTED.Attempts,INSERTED.LeaseId,INSERTED.NotificationId,INSERTED.SubscriptionId
            SELECT NEWID(),'BrowserPush',@UserId,@Id,SubscriptionId,'Processing',@Lease,DATEADD(second,-5,SYSUTCDATETIME()),1
            FROM dbo.NotificationPushCandidates(@UserId,SYSUTCDATETIME());
            """, new { a.UserId });
        var repository = new NotificationRepository(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections));
        var claims = await Task.WhenAll(repository.Claim(10, 5, true, default), repository.Claim(10, 5, true, default));
        var claimed = claims.SelectMany(batch => batch).Where(work => work.WorkId == job.WorkId).ToArray();
        Check(claimed.Length == 1 && claimed[0].Attempts == 2 && claimed[0].LeaseId != job.LeaseId,
            "Workers did not reclaim the expired push lease exactly once.");
        job = claimed[0];
        Check(await db.ExecuteScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppNotificationPushSubscriptions WHERE SubscriptionId=@SubscriptionId
                AND ProtectedSubscription NOT LIKE '%fcm.googleapis.com%';
            """, job) == 1, "Endpoint was stored in plaintext.");
        var handler = new Stub();
        var sender = new NotificationWebPush(subscriptions, accounts, handler);
        Check(await sender.Send(job, default) == "Sent", "The encrypted push request did not succeed.");
        Check(NotificationQuietHours.IsQuiet(JsonSerializer.Serialize("22:00-07:00"), JsonSerializer.Serialize("Asia/Kolkata"), DateTimeOffset.Parse("2026-11-20T20:00:00Z")),
            "Overnight local time was not quiet.");
        Check(!NotificationQuietHours.IsQuiet(JsonSerializer.Serialize("22:00-07:00"), JsonSerializer.Serialize("Asia/Kolkata"), DateTimeOffset.Parse("2026-11-20T08:00:00Z")),
            "Daytime was erroneously muted.");
        Check(NotificationQuietHours.IsQuiet(JsonSerializer.Serialize("01:30-03:00"), JsonSerializer.Serialize("Europe/London"), DateTimeOffset.Parse("2026-07-10T00:45:00Z")),
            "Daylight time was not used.");
        var utcNow = DateTime.UtcNow;
        var range = utcNow.AddMinutes(-5).ToString("HH:mm", CultureInfo.InvariantCulture) + "-" +
            utcNow.AddMinutes(5).ToString("HH:mm", CultureInfo.InvariantCulture);
        await db.ExecuteAsync("""
            INSERT dbo.AppUserPreferences(UserId,SettingKey,ValueJson) VALUES(@UserId,'notification.quietHours',@Preference);
            """, new { a.UserId, Preference = JsonSerializer.Serialize(range) });
        var callsBeforeQuiet = handler.Calls;
        Check(await sender.Send(job, default) == "Cancelled" && handler.Calls == callsBeforeQuiet,
            "Optional browser delivery was not muted during quiet hours.");
        await db.ExecuteAsync("""
            UPDATE dbo.AppNotifications SET IsMandatory=1,PanelKey='Acknowledgement',Severity='CriticalL2',
                ExpiresUtc=DATEADD(hour,1,SYSUTCDATETIME()) WHERE NotificationId=@NotificationId;
            """, job);
        Check(await sender.Send(job, default) == "Sent" && handler.Calls == callsBeforeQuiet + 1,
            "Mandatory delivery did not bypass quiet hours.");
        await db.ExecuteAsync("DELETE dbo.AppUserPreferences WHERE UserId=@UserId AND SettingKey='notification.quietHours';", new { a.UserId });

        handler.Response = HttpStatusCode.NotFound;
        Check(await sender.Send(job, default) == "Cancelled", "HTTP 404 did not retire the endpoint.");
        Check(await subscriptions.RequiresRenewal(a.UserId, endpoint.Endpoint, default), "Retired browser endpoint did not require renewal.");
        Check(!await subscriptions.RequiresRenewal(b.UserId, endpoint.Endpoint, default), "Renewal leaked another account's subscription.");
        var callsAfter404 = handler.Calls;
        Check(await sender.Send(job, default) == "Cancelled" && handler.Calls == callsAfter404, "The retired endpoint was contacted.");
        await subscriptions.Save(a.UserId, aSession, endpoint, default);

        using var nextKey = ECDsa.Create(ECCurve.NamedCurves.nistP256);
        var rotated = nextKey.ExportParameters(true);
        var nextConfiguration = new ConfigurationBuilder().AddInMemoryCollection(
            new Dictionary<string,string?>(settings) {
                ["Notifications:WebPush:PublicKey"] = Public(rotated),
                ["Notifications:WebPush:PrivateKey"] = Encode(rotated.D!),
            }).Build();
        var nextSubscriptions = new NotificationSubscriptions(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections), protection, nextConfiguration, ApplicationIdentity.FromConfiguration(nextConfiguration));
        var nextSender = new NotificationWebPush(nextSubscriptions, accounts, handler);
        Check(await nextSender.Send(job, default) == "Cancelled" && handler.Calls == callsAfter404,
            "Obsolete key fingerprint sent a delivery.");
        await nextSubscriptions.Save(a.UserId, aSession, endpoint, default);
        handler.Response = HttpStatusCode.Created;
        Check(await nextSender.Send(job, default) == "Sent", "Re-registering with the rotated key did not recover delivery.");
        await subscriptions.Save(a.UserId, aSession, endpoint, default);
        handler.Response = HttpStatusCode.TooManyRequests;
        Check(await sender.Send(job, default) == "Pending", "HTTP 429 was not left for the durable retry.");
        handler.Response = HttpStatusCode.Gone;
        Check(await sender.Send(job, default) == "Cancelled", "An expired subscription was not cancelled.");
        var total = handler.Calls;
        Check(await sender.Send(job, default) == "Cancelled" && handler.Calls == total, "A disabled endpoint was contacted.");
        await subscriptions.Save(a.UserId, aSession, endpoint, default);
        await accounts.RevokeSession(a.UserId, aSession, default);
        Check(await sender.Send(job, default) == "Cancelled" && handler.Calls == total, "A revoked session was contacted.");
        await repository.Complete(job, "Cancelled", 0, default);
        Console.WriteLine("PASS Push endpoint ownership and encryption, RFC 8291 HTTP request, quiet-hour boundaries and mandatory bypass, key rotation/renewal, 429/404/410 behavior and revoked-session suppression via a stub provider.");
    }

    private sealed class Stub : HttpMessageHandler, IHttpClientFactory
    {
        public int Calls;
        public HttpStatusCode Response = HttpStatusCode.Created;
        public HttpClient CreateClient(string name) => new(this, disposeHandler: false);
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            Calls++;
            Check(request.Method == HttpMethod.Post && request.RequestUri?.Host == "fcm.googleapis.com",
                "Unexpected push target.");
            Check(request.Headers.Authorization is not null && request.Headers.Contains("TTL") && request.Headers.Contains("Topic"),
                "Required push headers missing.");
            Check(request.Content is not null && request.Content.Headers.ContentEncoding.Contains("aes128gcm"),
                "Missing RFC 8291 encryption.");
            Check((await request.Content!.ReadAsByteArrayAsync(ct)).Length > 32, "Missing encrypted payload.");
            return new HttpResponseMessage(Response) { RequestMessage = request };
        }
    }
}
