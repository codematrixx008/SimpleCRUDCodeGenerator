using System.ComponentModel.DataAnnotations;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Departments;

/// <summary>
/// Pure input/business rules. Error ordering matches the old Department parser:
/// shape, token kind (code/name/isActive/cityName/category), required/length,
/// city length, then category membership. No SQL or HTTP dependencies.
/// </summary>
internal static class DepartmentWriteRules
{
    private static readonly string[] FieldOrder = ["code", "name", "isActive", "cityName", "category"];

    internal static DepartmentWrite Create(CreateDepartmentCommand command)
    {
        ThrowInputIssues(command.StructureIssue, command.TokenErrors);
        var request = command.Request;
        return Validate(new DepartmentWrite(request.Code!, request.Name!,
            request.IsActive, request.CityName, request.Category));
    }

    internal static DepartmentWrite Patch(DepartmentDto current, PatchDepartmentCommand command)
    {
        ThrowInputIssues(command.StructureIssue, command.TokenErrors);
        var merged = new DepartmentWrite(
            command.Code.IsSpecified ? command.Code.Value! : current.Code,
            command.Name.IsSpecified ? command.Name.Value! : current.Name,
            command.IsActive.IsSpecified ? command.IsActive.Value == true : current.IsActive,
            command.CityName.IsSpecified ? command.CityName.Value : current.CityName,
            command.Category.IsSpecified ? command.Category.Value : current.Category);
        return Validate(merged);
    }

    private static DepartmentWrite Validate(DepartmentWrite values)
    {
        var normalized = values with
        {
            Code = values.Code?.Trim()!,
            Name = values.Name?.Trim()!,
            CityName = values.CityName?.Trim(),
            Category = values.Category?.Trim()
        };
        var request = new CreateDepartmentRequest
        {
            Code = normalized.Code,
            Name = normalized.Name,
            IsActive = normalized.IsActive,
            CityName = normalized.CityName,
            Category = normalized.Category
        };
        CheckAnnotation(request, nameof(CreateDepartmentRequest.Code), "code");
        CheckAnnotation(request, nameof(CreateDepartmentRequest.Name), "name");
        CheckAnnotation(request, nameof(CreateDepartmentRequest.CityName), "cityName");

        if (request.Category is not (null or "operations" or "support" or "management"))
            Fail("category", "Choose a valid department category.");
        return normalized;
    }

    private static void CheckAnnotation(CreateDepartmentRequest request, string property, string jsonName)
    {
        var value = typeof(CreateDepartmentRequest).GetProperty(property)!.GetValue(request);
        var results = new List<ValidationResult>();
        var context = new ValidationContext(request) { MemberName = property };
        if (!Validator.TryValidateProperty(value, context, results))
            Fail(jsonName, results[0].ErrorMessage ?? "Invalid value.");
    }

    private static void ThrowInputIssues(DepartmentInputIssue? structure,
        IReadOnlyDictionary<string, string> tokenErrors)
    {
        if (structure is not null)
            throw new ApplicationFailure(structure.Kind, structure.Message,
                fields: structure.Field is null ? null :
                    new Dictionary<string, string> { [structure.Field] = structure.Message });
        foreach (var field in FieldOrder)
            if (tokenErrors.TryGetValue(field, out var message)) Fail(field, message);
    }

    private static void Fail(string field, string message) =>
        throw new ApplicationFailure(ApplicationFailureKind.Validation, message,
            fields: new Dictionary<string, string> { [field] = message });
}
