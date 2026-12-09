namespace ptsOffice.Api.Modules.AppChoicesGroups;

public sealed class AppChoiceGroupDto
{
    public int Id
    {
        get; set;
    }
    public string GroupKey { get; set; } = string.Empty;
    public string GroupName { get; set; } = string.Empty;
    public string? Notes
    {
        get; set;
    }
    public bool IsActive
    {
        get; set;
    }
    public bool IsDeleted
    {
        get; set;
    }
    private DateTime createdDate;
    private DateTime? modifiedDate;
    public DateTime CreatedDate
    {
        get => createdDate;
        set => createdDate = DateTime.SpecifyKind(value, DateTimeKind.Utc);
    }
    public DateTime? ModifiedDT
    {
        get => modifiedDate;
        set => modifiedDate = value is { } date ? DateTime.SpecifyKind(date, DateTimeKind.Utc) : null;
    }
}

public sealed record AppChoiceGroupWrite(
    string? GroupKey,
    string? GroupName,
    string? Notes,
    bool? IsActive);
