using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Security.Claims;
using Microsoft.AspNetCore.DataProtection;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Modules.Grids;

namespace ptsOffice.Api.Modules.ApplicationLogs;

/// <summary>Opaque, user-bound, expiring query boundaries; no log data is stored in the browser token.</summary>
public sealed class ApplicationLogContexts(IDataProtectionProvider protection, ApplicationLogsAccess access, ApplicationIdentity identity)
{
    private readonly IDataProtector protector = protection.CreateProtector("PTS.ApplicationLogViewer.Query.v2", identity.Code);
    public string Protect(ApplicationLogScope scope) => protector.Protect(JsonSerializer.Serialize(scope));
    public ApplicationLogScope Read(string token, ClaimsPrincipal user, params string[] kinds)
    {
        var userId = access.Require(user);
        try
        {
            if (string.IsNullOrEmpty(token) || token.Length > 8192)
                throw new InvalidOperationException();
            var scope = JsonSerializer.Deserialize<ApplicationLogScope>(protector.Unprotect(token));
            if (scope is null || scope.UserId != userId ||
                !string.Equals(scope.Application, identity.Code, StringComparison.Ordinal) || !kinds.Contains(scope.Kind) || scope.ExpiresUtc <= DateTime.UtcNow)
                throw new InvalidOperationException();
            return scope;
        }
        catch (Exception ex) when (ex is System.Security.Cryptography.CryptographicException or JsonException or InvalidOperationException or FormatException)
        {
            throw new ApiProblem(400, "The log query expired or is invalid. Apply the filters again.", code: "LOG_QUERY_EXPIRED");
        }
    }

    public JsonElement PrepareGrid(JsonElement input, ClaimsPrincipal user)
    {
        var gridId = GridQueryInput.RequiredId(input, "GridId");
        if (!ApplicationLogsAccess.IsViewerGrid(gridId))
            return input;
        access.Require(user);
        var context = GridQueryInput.Property(input, "ContextIds");
        if (context.ValueKind != JsonValueKind.Object || context.EnumerateObject().Count() != 1 ||
            !context.TryGetProperty("logQuery", out var token) || token.ValueKind != JsonValueKind.String)
            throw new ApiProblem(400, "A log query context is required.");
        var scope = gridId switch
        {
            1021 => Read(token.GetString()!, user, "list"),
            1022 => Read(token.GetString()!, user, "timeline"),
            _ => throw new ApiProblem(404, "Unregistered GridId")
        };
        var pageSize = GridQueryInput.Property(input, "PageSize");
        var pageNumber = GridQueryInput.Property(input, "PageNumber");
        if (pageSize.ValueKind != JsonValueKind.Undefined && (pageSize.ValueKind != JsonValueKind.Number || !pageSize.TryGetInt32(out var size) || size is < 1 or > 100))
            throw new ApiProblem(400, "Log page size must be between 1 and 100.");
        if (pageNumber.ValueKind != JsonValueKind.Undefined && (pageNumber.ValueKind != JsonValueKind.Number || !pageNumber.TryGetInt32(out var page) || page is < 1 or > 100000))
            throw new ApiProblem(400, "Invalid log page number.");
        var node = JsonNode.Parse(input.GetRawText())!.AsObject();
        foreach (var key in node.Select(pair => pair.Key).Where(key => key.Equals("ContextIds", StringComparison.OrdinalIgnoreCase)).ToArray())
            node.Remove(key);
        node["ContextIds"] = JsonSerializer.SerializeToNode(new
        {
            application = scope.Application,
            fromUtc = scope.FromUtc.ToString("O", CultureInfo.InvariantCulture),
            toUtc = scope.ToUtc.ToString("O", CultureInfo.InvariantCulture),
            maxId = scope.HighWatermark.ToString(CultureInfo.InvariantCulture),
            module = scope.Module,
            source = scope.Source,
            search = scope.Search,
            level = scope.LogType,
            eventKind = scope.EventKind,
            userId = scope.FilterUserId,
            status = scope.StatusCode,
            selectedId = scope.SelectedId?.ToString(CultureInfo.InvariantCulture)
        });
        return JsonSerializer.SerializeToElement(node);
    }
}
