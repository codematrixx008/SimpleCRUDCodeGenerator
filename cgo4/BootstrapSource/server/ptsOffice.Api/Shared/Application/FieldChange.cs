namespace ptsOffice.Api.Shared.Application;

/// <summary>
/// Explicit PATCH presence: default means absent; Set(null) means a supplied null.
/// Do not infer presence from nullable values, zero, false, or empty strings.
/// </summary>
public readonly record struct FieldChange<T>(bool IsSpecified, T? Value)
{
    public static FieldChange<T> Set(T? value) => new(true, value);
}
