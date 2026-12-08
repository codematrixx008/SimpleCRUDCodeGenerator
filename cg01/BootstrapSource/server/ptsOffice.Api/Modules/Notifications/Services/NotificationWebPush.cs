using System.Net;
using System.Security.Cryptography;
using System.Text.Json;
using ptsOffice.Api.Modules.Auth;
using Lib.Net.Http.WebPush;
using Lib.Net.Http.WebPush.Authentication;

namespace ptsOffice.Api.Modules.Notifications;

public sealed class NotificationWebPush(NotificationSubscriptions subscriptions, AccountRepository accounts,
    IHttpClientFactory clients)
{
    public async Task<string> Send(NotificationWork work, CancellationToken ct)
    {
        var item = await subscriptions.FindDelivery(work, ct);
        if (item is null || item.Ttl <= 0)
            return "Cancelled";
        if (!item.IsMandatory && NotificationQuietHours.IsQuiet(item.QuietHoursJson, item.TimeZoneJson, DateTimeOffset.UtcNow))
            return "Cancelled";
        BrowserPushSubscription? endpoint;
        try
        {
            endpoint = subscriptions.OpenDelivery(item);
        }
        catch (Exception error) when (error is CryptographicException or JsonException)
        {
            return "Failed";
        }
        if (endpoint is null || await accounts.FindSession(work.UserId, item.SessionId, ct) is null)
            return "Cancelled";

        using var http = clients.CreateClient("NotificationWebPush");
        var sender = new PushServiceClient(http) { AutoRetryAfter = false };
        var recipient = new PushSubscription { Endpoint = endpoint.Endpoint };
        recipient.SetKey(PushEncryptionKeyName.P256DH, endpoint.P256dh);
        recipient.SetKey(PushEncryptionKeyName.Auth, endpoint.Auth);
        var message = new PushMessage(JsonSerializer.Serialize(new
        {
            id = item.NotificationEventId,
            appTitle = subscriptions.ApplicationTitle
        }))
        {
            TimeToLive = Math.Min(1800, item.Ttl),
            Topic = item.NotificationEventId.ToString("N")
        };
        using var vapid = new VapidAuthentication(subscriptions.PublicKey, subscriptions.PrivateKey) { Subject = subscriptions.Subject };
        try
        {
            await sender.RequestPushMessageDeliveryAsync(recipient, message, vapid, ct);
            return "Sent";
        }
        catch (PushServiceClientException error) when (error.StatusCode is HttpStatusCode.NotFound or HttpStatusCode.Gone)
        {
            await subscriptions.DisableDelivery(work, item.SessionId, ct);
            return "Cancelled";
        }
        catch (PushServiceClientException error) when (error.StatusCode is HttpStatusCode.RequestTimeout or HttpStatusCode.TooManyRequests
                                             || (int)error.StatusCode >= 500)
        {
            return "Pending";
        }
        catch (Exception error) when (error is PushServiceClientException or ArgumentException or CryptographicException)
        {
            return "Failed";
        }
    }
}
