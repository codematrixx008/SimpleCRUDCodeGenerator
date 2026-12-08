using System.Text.Json;
using System.Globalization;
using System.Security.Claims;
using ptsOffice.Api.Infrastructure.UserContext;
using ptsOffice.Api.Modules.Users;

namespace ptsOffice.Api.Modules.DropdownOptions;

public sealed class DropdownOptionsQueryService(IDropdownOptionsRepository repository, UserManagementAccess management)
{
    private static readonly JsonSerializerOptions Wire = new(JsonSerializerDefaults.Web);
    public async Task<OptionBatchResult> QueryAsync(OptionQuery[] queries, ClaimsPrincipal user, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        var actorId = LocalizedAccount.UserId(user);
        var canManage = management.CanManage(user);
        var allowed = queries.Where(q => q.SourceKey != "Role" || canManage).ToArray();
        // Canonicalize only validated internal fields, retaining numeric/string JSON identity.
        var groups = allowed.GroupBy(q => JsonSerializer.Serialize(q with { RequestKey = "" }, Wire)).ToArray();
        var representative = groups.Select(g => g.First()).ToArray();
        var rows = representative.Length == 0 ? Array.Empty<OptionSqlRow>() :
            (await repository.QueryAsync(representative, actorId, canManage, ct)).ToArray();
        ct.ThrowIfCancellationRequested();
        var map = rows.ToDictionary(r => r.RequestKey, StringComparer.Ordinal);
        if (map.Count != representative.Length || representative.Any(q => !map.ContainsKey(q.RequestKey)))
            throw new InvalidOperationException("Options SQL correlation mismatch.");
        var results = new Dictionary<string, OptionSourceResult>(StringComparer.Ordinal);
        foreach (var group in groups)
        {
            ct.ThrowIfCancellationRequested();
            var first = group.First();
            var items = JsonSerializer.Deserialize<OptionItem[]>(map[first.RequestKey].ItemsJson, Wire)
                ?? throw new InvalidOperationException("Missing options items.");
            if (items.Length > first.Limit + 1 || items.Any(i => !ValidItem(i, first)) ||
                items.Select(i => i.Id.GetInt32()).Distinct().Count() != items.Length)
                throw new InvalidOperationException("Invalid options SQL result.");
            foreach (var q in group)
                results.Add(q.RequestKey, new(q.RequestKey, q.SourceKey, "ok", items.Take(q.Limit).ToArray(), items.Length > q.Limit));
        }
        return new(queries.Select(q => results.TryGetValue(q.RequestKey, out var r) ? r :
            new OptionSourceResult(q.RequestKey, q.SourceKey, "error", Code: "SOURCE_UNAVAILABLE", Retryable: false)).ToArray());
    }

    // This validation is for the current predefined identity-backed SQL sources only.
    // The generic wire contract remains capable of other string/number values.
    private static bool ValidItem(OptionItem? item, OptionQuery query)
    {
        if (item is null || item.Id.ValueKind != JsonValueKind.Number || !item.Id.TryGetInt32(out var id) || id <= 0 ||
            item.Value.ValueKind != DropdownOptionsHttpRequestReader.ExpectedValueKind(query.SourceKey) || item.DisplayText is null ||
            (query.Mode != "resolve" && item.Disabled)) return false;
        if (item.Value.ValueKind == JsonValueKind.Number)
        {
            if (!item.Value.TryGetInt32(out var value) || value != id) return false;
        }
        else if (item.Value.GetString() != id.ToString(CultureInfo.InvariantCulture)) return false;
        if (query.ParentId is int parent)
        {
            var key = query.SourceKey is "State" or "StateByCountry" ? "countryId" : "stateId";
            if (item.Cells is null || !item.Cells.TryGetValue(key, out var cell) || cell.ValueKind != JsonValueKind.Number ||
                !cell.TryGetInt32(out var actualParent) || actualParent != parent) return false;
        }
        return query.Mode != "resolve" || query.SelectedValues is not null && query.SelectedValues.Any(value =>
            value.ValueKind == item.Value.ValueKind && (value.ValueKind == JsonValueKind.Number
                ? value.TryGetInt32(out var number) && number == id : value.GetString() == item.Value.GetString()));
    }
}
