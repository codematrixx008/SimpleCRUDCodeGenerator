using System.ComponentModel.DataAnnotations;

namespace ptsOffice.Api.Shared.Application;

/// <summary>
/// Applies the same scalar DataAnnotations used by a typed request to an explicitly
/// supplied PATCH value. Does not validate missing fields or recursively validate
/// nested objects. Callers map ValidationResults through the endpoint's error policy.
/// </summary>
public static class ScalarAnnotations
{
    public static IReadOnlyList<ValidationResult> ValidateSupplied<TRequest, TValue>(
        TRequest request,
        string memberName,
        FieldChange<TValue> change)
        where TRequest : class
    {
        ArgumentNullException.ThrowIfNull(request);
        ArgumentException.ThrowIfNullOrWhiteSpace(memberName);
        if (!change.IsSpecified) return Array.Empty<ValidationResult>();

        var member = typeof(TRequest).GetProperty(memberName);
        if (member is null || member.GetIndexParameters().Length > 0)
            throw new ArgumentException("The annotated request member does not exist.", nameof(memberName));

        var results = new List<ValidationResult>();
        var context = new ValidationContext(request) { MemberName = memberName };
        Validator.TryValidateProperty(change.Value, context, results);
        return results;
    }
}
