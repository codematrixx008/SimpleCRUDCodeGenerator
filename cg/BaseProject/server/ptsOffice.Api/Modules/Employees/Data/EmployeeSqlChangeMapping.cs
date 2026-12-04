namespace ptsOffice.Api.Modules.Employees;

/// <summary>
/// Exhaustive server-owned SQL column mapping for typed Employee changes.
/// No names from JSON or client input become dynamic SQL identifiers.
/// Internal audit fields are appended by EmployeeRepository only.
/// </summary>
internal static class EmployeeSqlChangeMapping
{
    internal static Dictionary<string, object?> ToSqlColumns(EmployeeChanges changes)
    {
        ArgumentNullException.ThrowIfNull(changes);
        var columns = new Dictionary<string, object?>(StringComparer.Ordinal);
        if (changes.EmployeeCode.IsSpecified) columns.Add("EmployeeCode", changes.EmployeeCode.Value);
        if (changes.FullName.IsSpecified) columns.Add("FullName", changes.FullName.Value);
        if (changes.Description.IsSpecified) columns.Add("Description", changes.Description.Value);
        if (changes.NotesHtml.IsSpecified) columns.Add("NotesHtml", changes.NotesHtml.Value);
        if (changes.Email.IsSpecified) columns.Add("Email", changes.Email.Value);
        if (changes.Phone.IsSpecified) columns.Add("Phone", changes.Phone.Value);
        if (changes.Website.IsSpecified) columns.Add("Website", changes.Website.Value);
        if (changes.RemoteWorkAllowed.IsSpecified) columns.Add("RemoteWorkAllowed", changes.RemoteWorkAllowed.Value);
        if (changes.PreferredContactMethodsJson.IsSpecified) columns.Add("PreferredContactMethodsJson", changes.PreferredContactMethodsJson.Value);
        if (changes.IsActive.IsSpecified) columns.Add("IsActive", changes.IsActive.Value);
        if (changes.ConsentStatus.IsSpecified) columns.Add("ConsentStatus", changes.ConsentStatus.Value);
        if (changes.Age.IsSpecified) columns.Add("Age", changes.Age.Value);
        if (changes.LargeReferenceNo.IsSpecified) columns.Add("LargeReferenceNo", changes.LargeReferenceNo.Value);
        if (changes.Quantity.IsSpecified) columns.Add("Quantity", changes.Quantity.Value);
        if (changes.SalaryAmount.IsSpecified) columns.Add("SalaryAmount", changes.SalaryAmount.Value);
        if (changes.SalaryCurrencyId.IsSpecified) columns.Add("SalaryCurrencyId", changes.SalaryCurrencyId.Value);
        if (changes.GrowthPercent.IsSpecified) columns.Add("GrowthPercent", changes.GrowthPercent.Value);
        if (changes.ApproximateMeasurement.IsSpecified) columns.Add("ApproximateMeasurement", changes.ApproximateMeasurement.Value);
        if (changes.BirthDate.IsSpecified) columns.Add("BirthDate", changes.BirthDate.Value);
        if (changes.WorkStartTime.IsSpecified) columns.Add("WorkStartTime", changes.WorkStartTime.Value);
        if (changes.MeetingLocalAt.IsSpecified) columns.Add("MeetingLocalAt", changes.MeetingLocalAt.Value);
        if (changes.MeetingTimeZoneId.IsSpecified) columns.Add("MeetingTimeZoneId", changes.MeetingTimeZoneId.Value);
        if (changes.ExtraDataJson.IsSpecified) columns.Add("ExtraDataJson", changes.ExtraDataJson.Value);
        if (changes.GenderChoiceId.IsSpecified) columns.Add("GenderChoiceId", changes.GenderChoiceId.Value);
        if (changes.StatusChoiceId.IsSpecified) columns.Add("StatusChoiceId", changes.StatusChoiceId.Value);
        if (changes.EmploymentTypeChoiceId.IsSpecified) columns.Add("EmploymentTypeChoiceId", changes.EmploymentTypeChoiceId.Value);
        if (changes.SourceChoiceId.IsSpecified) columns.Add("SourceChoiceId", changes.SourceChoiceId.Value);
        if (changes.CustomLabel.IsSpecified) columns.Add("CustomLabel", changes.CustomLabel.Value);
        if (changes.DepartmentId.IsSpecified) columns.Add("DepartmentId", changes.DepartmentId.Value);
        if (changes.ManagerEmployeeId.IsSpecified) columns.Add("ManagerEmployeeId", changes.ManagerEmployeeId.Value);
        if (changes.CountryId.IsSpecified) columns.Add("CountryId", changes.CountryId.Value);
        if (changes.StateId.IsSpecified) columns.Add("StateId", changes.StateId.Value);
        if (changes.CityId.IsSpecified) columns.Add("CityId", changes.CityId.Value);
        if (changes.PhotoFileId.IsSpecified) columns.Add("PhotoFileId", changes.PhotoFileId.Value);
        if (changes.ResumeFileId.IsSpecified) columns.Add("ResumeFileId", changes.ResumeFileId.Value);
        return columns;
    }
}
