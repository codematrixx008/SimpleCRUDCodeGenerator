using ptsOffice.Api.Infrastructure.Text;
using System.ComponentModel.DataAnnotations;
using System.Globalization;
using System.Net;
using System.Text.Json;
using System.Text.RegularExpressions;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Employees;

internal static class EmployeeWriteParser
{
    private sealed record Field(string Name, string Column, string Type, bool Nullable, int Size);
    private static readonly Field[] Fields =
    [
        new("employeeCode", "EmployeeCode", "NVARCHAR", false, 30),
        new("fullName", "FullName", "NVARCHAR", false, 150),
        new("description", "Description", "NVARCHAR", false, 100000),
        new("notesHtml", "NotesHtml", "NVARCHAR", true, 100000),
        new("email", "Email", "NVARCHAR", false, 254),
        new("phone", "Phone", "NVARCHAR", true, 30),
        new("website", "Website", "NVARCHAR", true, 500),
        new("remoteWorkAllowed", "RemoteWorkAllowed", "BIT", false, 0),
        new("preferredContactMethods", "PreferredContactMethodsJson", "ARRAY", false, 0),
        new("isActive", "IsActive", "BIT", false, 0),
        new("consentStatus", "ConsentStatus", "BIT", true, 0),
        new("age", "Age", "INT", true, 0),
        new("largeReferenceNo", "LargeReferenceNo", "BIGINT", true, 0),
        new("quantity", "Quantity", "DECIMAL", false, 3),
        new("salaryAmount", "SalaryAmount", "DECIMAL", false, 4),
        new("salaryCurrencyId", "SalaryCurrencyId", "INT", false, 0),
        new("growthPercent", "GrowthPercent", "DECIMAL", false, 4),
        new("approximateMeasurement", "ApproximateMeasurement", "FLOAT", true, 0),
        new("birthDate", "BirthDate", "DATE", true, 0),
        new("workStartTime", "WorkStartTime", "TIME", true, 0),
        new("meetingLocalAt", "MeetingLocalAt", "DATETIME2", true, 0),
        new("meetingTimeZoneId", "MeetingTimeZoneId", "INT", true, 0),
        new("extraDataJson", "ExtraDataJson", "NVARCHAR", true, 100000),
        new("genderChoiceId", "GenderChoiceId", "INT", true, 0),
        new("statusChoiceId", "StatusChoiceId", "INT", false, 0),
        new("employmentTypeChoiceId", "EmploymentTypeChoiceId", "INT", true, 0),
        new("sourceChoiceId", "SourceChoiceId", "INT", true, 0),
        new("customLabel", "CustomLabel", "NVARCHAR", true, 100),
        new("departmentId", "DepartmentId", "INT", true, 0),
        new("managerEmployeeId", "ManagerEmployeeId", "INT", true, 0),
        new("countryId", "CountryId", "INT", true, 0),
        new("stateId", "StateId", "INT", true, 0),
        new("cityId", "CityId", "INT", true, 0),
        new("photoFileId", "PhotoFileId", "INT", true, 0),
        new("resumeFileId", "ResumeFileId", "INT", true, 0),
    ];
    private static readonly Dictionary<string, Field> ByName = Fields.ToDictionary(field => field.Name);
    internal static Dictionary<string, object?> Parse(JsonElement input, bool patch)
    {
        if (input.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(400, "Expected an Employee object.");
        if (input.GetRawText().Length > 250000)
            throw new ApiProblem(413, "Employee request is too large.");
        var values = new Dictionary<string, object?>(StringComparer.Ordinal);
        var errors = new Dictionary<string, string>();
        var issues = new List<ApiIssue>();
        var keys = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in input.EnumerateObject())
        {
            if (!keys.Add(property.Name))
            {
                AddError(property.Name, "invalid", "Duplicate field.");
                continue;
            }
            if (patch && property.Name == "rowVersion")
                continue;
            if (!ByName.TryGetValue(property.Name, out var field))
            {
                AddError(property.Name, "invalid", "Unknown or read-only field.");
                continue;
            }
            try
            {
                values.Add(field.Column, field.Name == "email"
                    ? ReadEmail(property.Value)
                    : Read(field, property.Value));
            }
            catch (FormatException error) { AddError(field.Name, field.Name == "phone" ? "phone" : "invalid", error.Message); }
        }
        if (!patch)
        {
            values.TryAdd("IsActive", true);
            values.TryAdd("RemoteWorkAllowed", false);
            values.TryAdd("PreferredContactMethodsJson", "[]");
            foreach (var field in Fields.Where(field => !field.Nullable && !values.ContainsKey(field.Column)))
                if (!errors.ContainsKey(field.Name))
                    AddError(field.Name, "required", "Required.");
        }
        if (errors.Count != 0)
            throw new ApiProblem(422, "Correct the Employee fields.", errors, "VALIDATION_FAILED", issues);
        return values;

        void AddError(string field, string code, string message)
        {
            errors[field] = message;
            issues.Add(new ApiIssue(field, code));
        }
    }

    private static string ReadEmail(JsonElement value)
    {
        if (value.ValueKind is not (JsonValueKind.Null or JsonValueKind.String))
            throw new FormatException("Enter a valid email address.");
        var email = value.GetString()?.Trim();
        var model = new EmployeeEmailWrite { Email = email };
        var results = new List<ValidationResult>();
        if (!Validator.TryValidateObject(model, new ValidationContext(model), results, validateAllProperties: true))
            throw new FormatException(results[0].ErrorMessage);
        if (email is null || !System.Net.Mail.MailAddress.TryCreate(email, out var address) ||
            address.Address != email || !address.Host.Contains('.'))
            throw new FormatException("Enter a valid email address.");
        return email;
    }

    private static object? Read(Field field, JsonElement value)
    {
        if (value.ValueKind == JsonValueKind.Null)
        {
            if (field.Nullable)
                return null;
            throw new FormatException("Required.");
        }
        if (field.Type == "ARRAY")
        {
            if (value.ValueKind != JsonValueKind.Array || value.GetArrayLength() > 3)
                throw new FormatException("Choose valid contact methods.");
            var methods = value.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String ? x.GetString()! : "").ToArray();
            if (methods.Any(x => x is not ("email" or "phone" or "sms")) || methods.Distinct().Count() != methods.Length)
                throw new FormatException("Choose distinct valid contact methods.");
            return JsonSerializer.Serialize(methods.Order());
        }
        var text = value.ValueKind == JsonValueKind.String ? value.GetString() : null;
        var numberText = value.ValueKind == JsonValueKind.Number ? value.GetRawText() : text;
        switch (field.Type)
        {
            case "NVARCHAR" when text is not null && text.Length <= field.Size:
                if (field.Name == "phone")
                    return PhoneNumberText.Normalize(text);
                if (field.Name is "employeeCode" or "fullName" && string.IsNullOrWhiteSpace(text))
                    throw new FormatException("Required.");
                if (field.Name == "website" && text.Length > 0 &&
                    (!Uri.TryCreate(text, UriKind.Absolute, out var url) || url.Scheme is not ("https" or "http")))
                    throw new FormatException("Enter an HTTP or HTTPS URL.");
                if (field.Name == "extraDataJson")
                {
                    try
                    {
                        using var document = JsonDocument.Parse(text);
                        if (document.RootElement.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array))
                            throw new FormatException("Enter a JSON object or array.");
                    }
                    catch (JsonException) { throw new FormatException("Enter valid JSON."); }
                }
                if (field.Name == "notesHtml")
                    return RichTextSanitizer.Sanitize(text);
                return field.Name is "employeeCode" or "fullName" ? text.Trim() : text;
            case "BIT" when value.ValueKind is JsonValueKind.True or JsonValueKind.False:
                return value.GetBoolean();
            case "INT" when value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var id):
                if (field.Name == "age" ? id >= 0 : id > 0)
                    return id;
                break;
            case "BIGINT" when long.TryParse(numberText, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var big):
                return big;
            case "DECIMAL" when decimal.TryParse(numberText, NumberStyles.AllowDecimalPoint | NumberStyles.AllowLeadingSign,
                CultureInfo.InvariantCulture, out var exact):
                var bound = field.Name == "growthPercent" ? 100000m :
                    field.Name == "salaryAmount" ? 1000000000000000m : 1000000000000000m;
                if (exact > -bound && exact < bound && decimal.Round(exact, field.Size) == exact)
                    return exact;
                break;
            case "FLOAT" when value.ValueKind == JsonValueKind.Number && value.TryGetDouble(out var approximate) && double.IsFinite(approximate):
                return approximate;
            case "DATE" when DateTime.TryParseExact(text, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var date):
                return date;
            case "TIME" when TimeSpan.TryParseExact(text, [@"hh\:mm", @"hh\:mm\:ss"], CultureInfo.InvariantCulture, out var time)
                && time < TimeSpan.FromDays(1):
                return time;
            case "DATETIME2" when DateTime.TryParseExact(text, ["yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd'T'HH:mm:ss.FFF"],
                CultureInfo.InvariantCulture, DateTimeStyles.None, out var local):
                return local;
        }
        throw new FormatException("Enter a valid value in the expected format.");
    }

}
