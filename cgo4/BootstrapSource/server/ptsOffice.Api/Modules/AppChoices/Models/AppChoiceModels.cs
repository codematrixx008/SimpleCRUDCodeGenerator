namespace ptsOffice.Api.Modules.AppChoices;

public sealed class AppChoiceDto
{
    public int Id
    {
        get; set;
    }
    public int GroupId
    {
        get; set;
    }
    public string GroupKey { get; set; } = string.Empty;
    public string ChoiceCode { get; set; } = string.Empty;
    public string ChoiceName { get; set; } = string.Empty;
    public string? Notes
    {
        get; set;
    }
    public bool IsActive
    {
        get; set;
    }
    public Dictionary<string, string>? Labels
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

public sealed record AppChoiceWrite(
    int? GroupId,
    string? ChoiceCode,
    string? ChoiceName,
    string? Notes,
    bool? IsActive);
