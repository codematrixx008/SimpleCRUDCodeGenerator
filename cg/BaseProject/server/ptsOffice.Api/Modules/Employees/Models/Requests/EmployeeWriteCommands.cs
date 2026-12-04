using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Employees;

/// <summary>
/// Explicit, type-safe set of Employee changes. A default FieldChange is absent;
/// Set(null), Set(false), Set(0) and empty strings are all supplied values.
/// The HTTP adapter uses the existing strict parser as the temporary wire
/// compatibility boundary. Raw JSON and SQL column names never enter services.
/// </summary>
public sealed record EmployeeChanges
{
    internal EmployeeChanges() { }

    public FieldChange<string> EmployeeCode { get; internal init; }
    public FieldChange<string> FullName { get; internal init; }
    public FieldChange<string> Description { get; internal init; }
    public FieldChange<string?> NotesHtml { get; internal init; }
    public FieldChange<string> Email { get; internal init; }
    public FieldChange<string?> Phone { get; internal init; }
    public FieldChange<string?> Website { get; internal init; }
    public FieldChange<bool> RemoteWorkAllowed { get; internal init; }
    public FieldChange<string> PreferredContactMethodsJson { get; internal init; }
    public FieldChange<bool> IsActive { get; internal init; }
    public FieldChange<bool?> ConsentStatus { get; internal init; }
    public FieldChange<int?> Age { get; internal init; }
    public FieldChange<long?> LargeReferenceNo { get; internal init; }
    public FieldChange<decimal> Quantity { get; internal init; }
    public FieldChange<decimal> SalaryAmount { get; internal init; }
    public FieldChange<int> SalaryCurrencyId { get; internal init; }
    public FieldChange<decimal> GrowthPercent { get; internal init; }
    public FieldChange<double?> ApproximateMeasurement { get; internal init; }
    public FieldChange<DateTime?> BirthDate { get; internal init; }
    public FieldChange<TimeSpan?> WorkStartTime { get; internal init; }
    public FieldChange<DateTime?> MeetingLocalAt { get; internal init; }
    public FieldChange<int?> MeetingTimeZoneId { get; internal init; }
    public FieldChange<string?> ExtraDataJson { get; internal init; }
    public FieldChange<int?> GenderChoiceId { get; internal init; }
    public FieldChange<int> StatusChoiceId { get; internal init; }
    public FieldChange<int?> EmploymentTypeChoiceId { get; internal init; }
    public FieldChange<int?> SourceChoiceId { get; internal init; }
    public FieldChange<string?> CustomLabel { get; internal init; }
    public FieldChange<int?> DepartmentId { get; internal init; }
    public FieldChange<int?> ManagerEmployeeId { get; internal init; }
    public FieldChange<int?> CountryId { get; internal init; }
    public FieldChange<int?> StateId { get; internal init; }
    public FieldChange<int?> CityId { get; internal init; }
    public FieldChange<int?> PhotoFileId { get; internal init; }
    public FieldChange<int?> ResumeFileId { get; internal init; }

    /// <summary>
    /// Accepts ONLY values from EmployeeWriteParser.Parse, which performs the
    /// exhaustive allowlist/type/format checks. Never call with raw client data.
    /// </summary>
    internal static EmployeeChanges FromValidatedColumns(IReadOnlyDictionary<string, object?> columns)
    {
        static FieldChange<T> Read<T>(IReadOnlyDictionary<string, object?> source, string column) =>
            source.TryGetValue(column, out var value)
                ? FieldChange<T>.Set((T)value!)
                : default;
        return new EmployeeChanges
        {
            EmployeeCode = Read<string>(columns, "EmployeeCode"),
            FullName = Read<string>(columns, "FullName"),
            Description = Read<string>(columns, "Description"),
            NotesHtml = Read<string?>(columns, "NotesHtml"),
            Email = Read<string>(columns, "Email"),
            Phone = Read<string?>(columns, "Phone"),
            Website = Read<string?>(columns, "Website"),
            RemoteWorkAllowed = Read<bool>(columns, "RemoteWorkAllowed"),
            PreferredContactMethodsJson = Read<string>(columns, "PreferredContactMethodsJson"),
            IsActive = Read<bool>(columns, "IsActive"),
            ConsentStatus = Read<bool?>(columns, "ConsentStatus"),
            Age = Read<int?>(columns, "Age"),
            LargeReferenceNo = Read<long?>(columns, "LargeReferenceNo"),
            Quantity = Read<decimal>(columns, "Quantity"),
            SalaryAmount = Read<decimal>(columns, "SalaryAmount"),
            SalaryCurrencyId = Read<int>(columns, "SalaryCurrencyId"),
            GrowthPercent = Read<decimal>(columns, "GrowthPercent"),
            ApproximateMeasurement = Read<double?>(columns, "ApproximateMeasurement"),
            BirthDate = Read<DateTime?>(columns, "BirthDate"),
            WorkStartTime = Read<TimeSpan?>(columns, "WorkStartTime"),
            MeetingLocalAt = Read<DateTime?>(columns, "MeetingLocalAt"),
            MeetingTimeZoneId = Read<int?>(columns, "MeetingTimeZoneId"),
            ExtraDataJson = Read<string?>(columns, "ExtraDataJson"),
            GenderChoiceId = Read<int?>(columns, "GenderChoiceId"),
            StatusChoiceId = Read<int>(columns, "StatusChoiceId"),
            EmploymentTypeChoiceId = Read<int?>(columns, "EmploymentTypeChoiceId"),
            SourceChoiceId = Read<int?>(columns, "SourceChoiceId"),
            CustomLabel = Read<string?>(columns, "CustomLabel"),
            DepartmentId = Read<int?>(columns, "DepartmentId"),
            ManagerEmployeeId = Read<int?>(columns, "ManagerEmployeeId"),
            CountryId = Read<int?>(columns, "CountryId"),
            StateId = Read<int?>(columns, "StateId"),
            CityId = Read<int?>(columns, "CityId"),
            PhotoFileId = Read<int?>(columns, "PhotoFileId"),
            ResumeFileId = Read<int?>(columns, "ResumeFileId"),
        };
    }
}

public sealed record CreateEmployeeCommand(EmployeeChanges Changes);

/// <summary>
/// Keeps the original rowVersion comparison contract (null/missing/invalid
/// token means a conflict after the locked row is loaded).
/// </summary>
public sealed record PatchEmployeeCommand(EmployeeChanges Changes, string? ExpectedRowVersion);
