namespace ptsOffice.Api.Modules.Notifications;

/// <summary>Maps application-registered API routes to persisted module scope codes.</summary>
public sealed class NotificationModuleScope
{
    private readonly Dictionary<string, string> routes = new(StringComparer.OrdinalIgnoreCase);

    public NotificationModuleScope(IConfiguration configuration)
    {
        foreach (var entry in configuration.GetSection("Notifications:ModuleRoutes").GetChildren())
        {
            var code = entry.Value;
            if (string.IsNullOrWhiteSpace(code) || code.Length > 32 ||
                !code.All(c => char.IsAsciiLetterOrDigit(c) || c == '_') ||
                string.IsNullOrWhiteSpace(entry.Key) ||
                !entry.Key.All(c => char.IsAsciiLetterOrDigit(c) || c == '-') ||
                !routes.TryAdd(entry.Key, code))
                throw new InvalidOperationException("Invalid notification module registration.");
        }
        if (routes.Values.Distinct(StringComparer.Ordinal).Count() !=
            routes.Values.Distinct(StringComparer.OrdinalIgnoreCase).Count())
            throw new InvalidOperationException("Notification module codes differ only by case.");
        LegacyModule = configuration["Notifications:LegacyModuleScope"];
        if (LegacyModule is not null && !IsSupported(LegacyModule))
            throw new InvalidOperationException("The legacy notification scope is not registered.");
    }

    public string? LegacyModule { get; }
    public string[] Codes => routes.Values.Distinct(StringComparer.Ordinal).ToArray();
    public bool IsSupported(string? module) => module is not null && routes.Values.Contains(module, StringComparer.Ordinal);

    public string? FromPath(string path)
    {
        var segments = path.Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (segments.Length == 4 && segments[0].Equals("api", StringComparison.OrdinalIgnoreCase) &&
            segments[1].Equals("record-previews", StringComparison.OrdinalIgnoreCase) &&
            segments[2].Equals("employees", StringComparison.OrdinalIgnoreCase))
            return routes.TryGetValue("employees", out var employeeModule) ? employeeModule : null;
        return segments.Length >= 2 && segments[0].Equals("api", StringComparison.OrdinalIgnoreCase) &&
            routes.TryGetValue(segments[1], out var module) ? module : null;
    }
}
