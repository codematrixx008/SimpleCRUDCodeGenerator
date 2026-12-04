namespace ptsOffice.Api.Modules.AppChoices;

// Application commands deliberately do not expose HTTP body binding or SQL types.
// The current API request record is retained to preserve wire names/defaults.
public sealed record CreateAppChoiceCommand(
    int? GroupId, string? ChoiceCode,
    string? ChoiceName, string? Notes, bool? IsActive)
{
    public static CreateAppChoiceCommand From(AppChoiceWrite request) =>
        new(request.GroupId, request.ChoiceCode,
            request.ChoiceName, request.Notes, request.IsActive);
}

// PATCH uses the existing replacement/retain-on-null semantics, NOT sparse null-clearing.
public sealed record PatchAppChoiceCommand(
    int? GroupId, string? ChoiceCode,
    string? ChoiceName, string? Notes, bool? IsActive)
{
    public static PatchAppChoiceCommand From(AppChoiceWrite request) =>
        new(request.GroupId, request.ChoiceCode,
            request.ChoiceName, request.Notes, request.IsActive);
}
