namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>Internal options query; constructed by the existing HTTP adapter.</summary>
public sealed record AppChoiceOptionsRequest(int GroupId, string? CurrentValue, string ValueMode);
