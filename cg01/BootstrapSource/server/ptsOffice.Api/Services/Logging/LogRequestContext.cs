using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc.Controllers;
using Microsoft.AspNetCore.Routing;
using Microsoft.AspNetCore.Http.Features;

namespace ptsOffice.Api.Services.Logging;

// Only route templates and developer-owned module names, never raw path values.
internal sealed record LogRequestContext(string? Route, string? Module)
{
    private static readonly object ItemKey = new();
    private static readonly Dictionary<string, string> Modules = new(StringComparer.OrdinalIgnoreCase)
    {
        ["AccountPreferences"] = "AccountPreference", ["Addresses"] = "Address",
        ["AppChoiceGroups"] = "AppChoiceGroup", ["AppChoiceTranslations"] = "AppChoice",
        ["AppChoices"] = "AppChoice", ["ApplicationLogs"] = "ApplicationLogs",
        ["Auth"] = "Auth", ["AuthSession"] = "Auth", ["Cities"] = "City",
        ["ClientErrors"] = "Diagnostics", ["Countries"] = "Country", ["Departments"] = "Department",
        ["Documents"] = "Document", ["DropdownOptions"] = "DropdownOption", ["EmployeeFiles"] = "Employee",
        ["Employees"] = "Employee", ["EntityTypes"] = "EntityType", ["Exports"] = "Export",
        ["Grid"] = "Grid", ["GridPreferences"] = "GridPreference", ["Notes"] = "Note",
        ["NotificationOperations"] = "Notification", ["NotificationPublishing"] = "Notification",
        ["NotificationPush"] = "Notification", ["Notifications"] = "Notification",
        ["PhoneNumbers"] = "PhoneNumber", ["Roles"] = "Role", ["Skills"] = "Skill", ["States"] = "State",
        ["Toolbar"] = "Toolbar", ["UserLanguage"] = "User", ["UserRoles"] = "User",
        ["UserSecurity"] = "User", ["Users"] = "User"
    };

    internal static LogRequestContext Capture(HttpContext context)
    {
        if (context.Items.TryGetValue(ItemKey, out var existing) && existing is LogRequestContext saved && saved.Route is not null)
            return saved;
        var failure = context.Features.Get<IExceptionHandlerFeature>();
        var endpoint = failure?.Endpoint ?? context.GetEndpoint();
        var route = (endpoint as RouteEndpoint)?.RoutePattern.RawText;
        var controller = endpoint?.Metadata.GetMetadata<ControllerActionDescriptor>()?.ControllerName
            ?? (failure?.RouteValues is { } values && values.TryGetValue("controller", out var name) ? name?.ToString() : null)
            ?? context.GetRouteValue("controller")?.ToString();
        var module = controller is not null && Modules.TryGetValue(controller, out var mapped) ? mapped : null;
        if (module is null && route?.TrimStart('/').StartsWith("api/notifications/hub", StringComparison.OrdinalIgnoreCase) == true)
            module = "Notification";
        var snapshot = new LogRequestContext(route, module);
        if (route is not null) context.Items[ItemKey] = snapshot;
        return snapshot;
    }

    internal static string? ModuleFromClass(string className)
    {
        var simple = className.Split('.').Last();
        foreach (var suffix in new[] { "Controller", "Repository", "Service" })
            if (simple.EndsWith(suffix, StringComparison.Ordinal))
            {
                var key = simple[..^suffix.Length];
                if (Modules.TryGetValue(key, out var module)) return module;
                if (Modules.Values.Contains(key, StringComparer.Ordinal)) return key;
            }
        return null;
    }
}
