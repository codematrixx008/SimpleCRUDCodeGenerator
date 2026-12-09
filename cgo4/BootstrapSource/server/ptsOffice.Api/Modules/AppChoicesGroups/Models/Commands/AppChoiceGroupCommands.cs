namespace ptsOffice.Api.Modules.AppChoicesGroups;

public sealed record CreateAppChoiceGroupCommand(
    string? GroupKey, string? GroupName, string? Notes, bool? IsActive)
{
    public static CreateAppChoiceGroupCommand From(AppChoiceGroupWrite request) =>
        new(request.GroupKey, request.GroupName, request.Notes, request.IsActive);
}

// Current PATCH retains notes/name/active values when their request value is null.
public sealed record PatchAppChoiceGroupCommand(
    string? GroupKey, string? GroupName, string? Notes, bool? IsActive)
{
    public static PatchAppChoiceGroupCommand From(AppChoiceGroupWrite request) =>
        new(request.GroupKey, request.GroupName, request.Notes, request.IsActive);
}
