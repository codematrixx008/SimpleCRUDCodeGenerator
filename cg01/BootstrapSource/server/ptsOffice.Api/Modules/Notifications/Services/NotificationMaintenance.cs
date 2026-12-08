using System.Text.Json;
using System.Text.Json.Serialization;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Notifications;

internal static class NotificationMaintenance
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web)
    {
        UnmappedMemberHandling = JsonUnmappedMemberHandling.Disallow
    };

    public static async Task Run(WebApplication app, string[] args)
    {
        await using var scope = app.Services.CreateAsyncScope();
        var operations = scope.ServiceProvider.GetRequiredService<NotificationOperations>();
        var account = Environment.UserName;
        var auditName = account.Length <= 80 ? account : account[..80];
        object result;
        switch (args[0])
        {
            case "--notification-status" when args.Length == 1:
                result = await operations.Status(default);
                break;
            case "--notification-publish" when args.Length == 2:
                using (var input = File.OpenRead(args[1]))
                {
                    if (input.Length > 16_384)
                        throw new ApiProblem(422, "The publish command exceeds the supported size.");
                    var publish = await JsonSerializer.DeserializeAsync<NotificationPublish>(input, Json)
                        ?? throw new ApiProblem(422, "A publish command is required.");
                    result = new
                    {
                        id = await operations.Publish(publish, auditName, default)
                    };
                }
                break;
            case "--notification-replay" when args.Length == 2 && long.TryParse(args[1], out var id) && id > 0:
                if (!await operations.Replay(id, auditName, default))
                    throw new ApiProblem(409, "The work item is unavailable or no longer eligible for replay.");
                result = new
                {
                    replayed = id
                };
                break;
            case "--notification-purge" when args.Length == 2 && int.TryParse(args[1], out var days) && days is >= 30 and <= 3650:
                result = await operations.Purge(days, auditName, default);
                break;
            default:
                throw new ApiProblem(422, "Use --notification-status, --notification-publish <file>, --notification-replay <work-id>, or --notification-purge <30–3650 days>.");
        }
        Console.WriteLine(JsonSerializer.Serialize(result, Json));
    }
}
