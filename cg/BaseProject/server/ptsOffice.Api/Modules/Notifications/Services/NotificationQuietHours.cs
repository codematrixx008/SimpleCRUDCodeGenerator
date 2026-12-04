using System.Globalization;
using System.Text.Json;

namespace ptsOffice.Api.Modules.Notifications;

public static class NotificationQuietHours
{
    public static bool TryParse(string? value, out TimeOnly start, out TimeOnly end)
    {
        start = end = default;
        return value is { Length: 11 } && value[5] == '-' &&
            TimeOnly.TryParseExact(value[..5], "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out start) &&
            TimeOnly.TryParseExact(value[6..], "HH:mm", CultureInfo.InvariantCulture, DateTimeStyles.None, out end) &&
            start != end;
    }

    public static bool IsQuiet(string quietHoursJson, string timeZoneJson, DateTimeOffset now)
    {
        try
        {
            if (!TryParse(JsonSerializer.Deserialize<string>(quietHoursJson), out var start, out var end))
                return false;
            var zone = TimeZoneInfo.FindSystemTimeZoneById(JsonSerializer.Deserialize<string>(timeZoneJson) ?? "UTC");
            var local = TimeOnly.FromDateTime(TimeZoneInfo.ConvertTime(now, zone).DateTime);
            return start < end ? local >= start && local < end : local >= start || local < end;
        }
        catch (Exception exception) when (exception is JsonException or TimeZoneNotFoundException or InvalidTimeZoneException)
        {
            return false;
        }
    }
}
