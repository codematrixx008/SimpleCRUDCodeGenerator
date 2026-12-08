using System.ComponentModel.DataAnnotations;

namespace ptsOffice.Api.Shared.Application.Validation;

/// <summary>
/// Opt-in DataAnnotations bridge for presence-aware PATCH values. Validates
/// only supplied underlying values (not FieldChange wrappers). It deliberately
/// does not own normalization, parsing, business checks, or precedence.
/// Existing validators/readers stay active until per-module parity is proved.
/// </summary>
public static class SpecifiedFieldAnnotations
{
    public static IReadOnlyList<ValidationResult> Validate<T>(
        FieldChange<T> change,
        string externalFieldName,
        params ValidationAttribute[] attributes)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(externalFieldName);
        ArgumentNullException.ThrowIfNull(attributes);
        if (!change.IsSpecified) return Array.Empty<ValidationResult>();

        var value = change.Value;
        var context = new ValidationContext(value is object instance ? instance : new object())
        {
            MemberName = externalFieldName,
            DisplayName = externalFieldName
        };
        var errors = new List<ValidationResult>();
        foreach (var annotation in attributes)
        {
            ArgumentNullException.ThrowIfNull(annotation);
            var result = annotation.GetValidationResult(value, context);
            if (result is not null && result != ValidationResult.Success)
                errors.Add(result);
        }
        return errors;
    }
}
