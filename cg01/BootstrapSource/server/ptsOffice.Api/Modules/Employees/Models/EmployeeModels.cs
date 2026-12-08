using System.ComponentModel.DataAnnotations;

namespace ptsOffice.Api.Modules.Employees;

public sealed class EmployeeDto
{
    public int EmployeeId
    {
        get; init;
    }
    public string EmployeeCode { get; init; } = string.Empty;
    public string FullName { get; init; } = string.Empty;
    public string Description { get; init; } = string.Empty;
    public string? NotesHtml
    {
        get; init;
    }
    public string? Email
    {
        get; init;
    }
    public string? Phone
    {
        get; init;
    }
    public string? Website
    {
        get; init;
    }
    public bool IsActive
    {
        get; init;
    }
    public bool RemoteWorkAllowed
    {
        get; init;
    }
    [System.Text.Json.Serialization.JsonIgnore]
    public string PreferredContactMethodsJson { get; init; } = "[]";
    public string[] PreferredContactMethods => System.Text.Json.JsonSerializer.Deserialize<string[]>(PreferredContactMethodsJson) ?? [];
    public bool? ConsentStatus
    {
        get; init;
    }
    public int? Age
    {
        get; init;
    }
    public string? LargeReferenceNo
    {
        get; init;
    }
    public string Quantity { get; init; } = string.Empty;
    public string SalaryAmount { get; init; } = string.Empty;
    public int SalaryCurrencyId
    {
        get; init;
    }
    public string GrowthPercent { get; init; } = string.Empty;
    public double? ApproximateMeasurement
    {
        get; init;
    }
    public string? BirthDate
    {
        get; init;
    }
    public string? WorkStartTime
    {
        get; init;
    }
    public string? MeetingLocalAt
    {
        get; init;
    }
    public int? MeetingTimeZoneId
    {
        get; init;
    }
    public string CreatedUtc { get; init; } = string.Empty;
    public string? RecordedAt
    {
        get; init;
    }
    public string? ExternalGuid
    {
        get; init;
    }
    public string? ExtraDataJson
    {
        get; init;
    }
    public byte[] RowVersion { get; init; } = [];
    public int? GenderChoiceId
    {
        get; init;
    }
    public int StatusChoiceId
    {
        get; init;
    }
    public int? EmploymentTypeChoiceId
    {
        get; init;
    }
    public int? SourceChoiceId
    {
        get; init;
    }
    public string? CustomLabel
    {
        get; init;
    }
    public int? DepartmentId
    {
        get; init;
    }
    public int? ManagerEmployeeId
    {
        get; init;
    }
    public int? CountryId
    {
        get; init;
    }
    public int? StateId
    {
        get; init;
    }
    public int? CityId
    {
        get; init;
    }
    public int? PhotoFileId
    {
        get; init;
    }
    public int? ResumeFileId
    {
        get; init;
    }
    public int? CreatedByUserId
    {
        get; init;
    }
    public int? ModifiedByUserId
    {
        get; init;
    }
    public string? ModifiedUtc
    {
        get; init;
    }
}


internal sealed class EmployeeEmailWrite
{
    [Required]
    [EmailAddress]
    [StringLength(254)]
    public string? Email
    {
        get; init;
    }
}
