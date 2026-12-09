using System.ComponentModel.DataAnnotations;
using System.Diagnostics.CodeAnalysis;

namespace ptsOffice.Api.Shared.Application;

/// <summary>Deferred HTTP-shape/token failures. A PATCH still loads its locked
/// record (and checks rowVersion where applicable) before reporting input issues.</summary>
public sealed record MasterDataInputIssue(ApplicationFailureKind Kind, string Message, string? Field = null);

public sealed record MasterDataInputState(
    bool IsObject,
    MasterDataInputIssue? StructureIssue,
    IReadOnlyDictionary<string, string> TokenErrors)
{
    public void ThrowIfInvalid(params string[] orderedFields)
    {
        if (StructureIssue is { } shape)
            throw new ApplicationFailure(shape.Kind, shape.Message,
                fields: shape.Field is null ? null : new Dictionary<string, string> { [shape.Field] = shape.Message });
        foreach (var field in orderedFields)
            if (TokenErrors.TryGetValue(field, out var message))
                MasterDataScalarRules.Fail(field, message);
    }
}

/// <summary>Shared basic annotation evaluation. Database/relationship policies
/// remain in their owning application service, never in an attribute.</summary>
public static class MasterDataScalarRules
{
    public static void Validate<TRequest>(TRequest request, string property, string jsonField)
        where TRequest : class
    {
        ArgumentNullException.ThrowIfNull(request);
        var member = typeof(TRequest).GetProperty(property)
            ?? throw new ArgumentException("Unknown annotated request property.", nameof(property));
        var errors = new List<ValidationResult>();
        var context = new ValidationContext(request) { MemberName = property };
        if (!Validator.TryValidateProperty(member.GetValue(request), context, errors))
            Fail(jsonField, errors[0].ErrorMessage ?? "Invalid value.");
    }

    [DoesNotReturn]
    public static void Fail(string field, string message) =>
        throw new ApplicationFailure(ApplicationFailureKind.Validation, message,
            fields: new Dictionary<string, string> { [field] = message });
}
