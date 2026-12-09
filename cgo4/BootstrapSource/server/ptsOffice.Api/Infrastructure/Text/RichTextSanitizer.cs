using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace ptsOffice.Api.Infrastructure.Text;

internal static class RichTextSanitizer
{
    private static readonly Regex HtmlTags = new(@"<[^>]*>", RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(150));
    private static readonly Regex AllowedTag = new(
        @"^</?(?:p|div|br|hr|strong|b|em|i|u|s|ul|ol|li|h[1-6]|blockquote|pre|code|span|sub|sup|table|tbody|tr|td|th)\s*/?>$",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(150));
    private static readonly Regex Anchor = new(
        """^<a(?<attrs>(?:\s+[a-z][a-z0-9:_-]*\s*=\s*(?:"[^"]*"|'[^']*'))+)\s*>$""",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(150));
    private static readonly Regex Attribute = new(
        """(?<name>[a-z][a-z0-9:_-]*)\s*=\s*(?:"(?<value>[^"]*)"|'(?<value>[^']*)')""",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromMilliseconds(150));

    internal static string Sanitize(string text)
    {
        var result = new StringBuilder(text.Length);
        var cursor = 0;
        var linkOpen = false;
        foreach (Match tag in HtmlTags.Matches(text))
        {
            result.Append(WebUtility.HtmlEncode(WebUtility.HtmlDecode(text[cursor..tag.Index])));
            if (AllowedTag.IsMatch(tag.Value)) result.Append(tag.Value);
            else if (string.Equals(tag.Value, "</a>", StringComparison.OrdinalIgnoreCase))
            {
                if (linkOpen) result.Append("</a>");
                linkOpen = false;
            }
            else if (!linkOpen && TryReadLink(tag.Value) is { } link)
            {
                result.Append("<a href=\"").Append(WebUtility.HtmlEncode(link.Href)).Append('"');
                if (link.NewTab) result.Append(" target=\"_blank\" rel=\"noopener noreferrer\"");
                result.Append('>');
                linkOpen = true;
            }
            cursor = tag.Index + tag.Length;
        }
        result.Append(WebUtility.HtmlEncode(WebUtility.HtmlDecode(text[cursor..])));
        if (linkOpen) result.Append("</a>");
        return result.ToString();
    }

    private static (string Href, bool NewTab)? TryReadLink(string tag)
    {
        var anchor = Anchor.Match(tag);
        if (!anchor.Success) return null;
        string? href = null;
        var newTab = false;
        foreach (Match attribute in Attribute.Matches(anchor.Groups["attrs"].Value))
        {
            var name = attribute.Groups["name"].Value;
            var value = WebUtility.HtmlDecode(attribute.Groups["value"].Value).Trim();
            if (name.Equals("href", StringComparison.OrdinalIgnoreCase))
            {
                if (href is not null) return null;
                href = value;
            }
            else if (name.Equals("target", StringComparison.OrdinalIgnoreCase))
                newTab = value.Equals("_blank", StringComparison.OrdinalIgnoreCase);
        }
        if (href is null || href.Any(char.IsControl) ||
            !Uri.TryCreate(href, UriKind.Absolute, out var uri)) return null;
        var supported = uri.Scheme switch
        {
            "http" or "https" => !string.IsNullOrEmpty(uri.Host) &&
                href.StartsWith(uri.Scheme + "://", StringComparison.OrdinalIgnoreCase),
            "mailto" or "tel" => href.Length > uri.Scheme.Length + 1,
            _ => false
        };
        return supported ? (href, newTab) : null;
    }
}
