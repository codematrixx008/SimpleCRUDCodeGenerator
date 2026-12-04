using System.Text.Json;
using System.Text.Json.Serialization;

namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>Stable option envelope; value retains the existing integer-or-string JSON scalar contract.</summary>
public sealed record AppChoiceOptionDto(
    [property: JsonPropertyName("id")] int Id,
    [property: JsonPropertyName("value")] JsonElement Value,
    [property: JsonPropertyName("label")] string Label,
    [property: JsonPropertyName("labels")] Dictionary<string, string>? Labels,
    [property: JsonPropertyName("disabled")] bool Disabled)
{
    // The repository validates valueMode before calling this projection.
    public static AppChoiceOptionDto FromChoice(AppChoiceDto choice, string valueMode) =>
        new(choice.Id,
            valueMode == "id" ? JsonSerializer.SerializeToElement(choice.Id)
                : JsonSerializer.SerializeToElement(valueMode == "code" ? choice.ChoiceCode : choice.ChoiceName),
            choice.ChoiceName, choice.Labels, !choice.IsActive);
}

public sealed record AppChoiceOptionsResult(
    [property: JsonPropertyName("groupId")] int GroupId,
    [property: JsonPropertyName("items")] IEnumerable<AppChoiceOptionDto> Items);
