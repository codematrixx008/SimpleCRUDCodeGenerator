using System.Text.Json;
using System.Text.Json.Serialization;

namespace ptsOffice.Api.Modules.DropdownOptions;

public sealed record OptionItem(JsonElement Id, JsonElement Value, string DisplayText,
    bool Disabled = false, Dictionary<string, JsonElement>? Cells = null);
public sealed record OptionQuery(string RequestKey, string SourceKey, string Mode,
    int? ParentId, string? SearchText, int Limit, JsonElement[]? SelectedValues);
public sealed record OptionSourceResult(string RequestKey, string SourceKey, string Status,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] OptionItem[]? Items = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? HasMore = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Code = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] bool? Retryable = null);
public sealed record OptionBatchResult(OptionSourceResult[] Sources);
