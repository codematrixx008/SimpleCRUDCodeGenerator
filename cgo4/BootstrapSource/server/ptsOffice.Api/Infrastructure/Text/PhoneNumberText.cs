using System.Text.RegularExpressions;

namespace ptsOffice.Api.Infrastructure.Text;

internal static partial class PhoneNumberText
{
    // Keep the stored grouping and country prefix aligned with the browser rule.
    internal static string? Normalize(string value)
    {
        var text = value.Trim();
        if (text.Length == 0) return null;

        var digits = text.Count(character => character is >= '0' and <= '9');
        if (digits is < 7 or > 15 || !EditablePhonePattern().IsMatch(text) ||
            (text[0] == '+' && text[1] is not (>= '1' and <= '9')))
            throw new FormatException("Enter a valid phone number.");

        return text;
    }

    [GeneratedRegex(@"^\+?(?:[0-9]+|\([0-9]+\)[0-9]*)(?:[ .-][0-9]+|[ .-]?\([0-9]+\)[0-9]*)*$",
        RegexOptions.CultureInvariant | RegexOptions.NonBacktracking)]
    private static partial Regex EditablePhonePattern();
}
