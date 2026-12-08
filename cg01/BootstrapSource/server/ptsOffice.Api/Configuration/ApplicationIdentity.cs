using System.Text.RegularExpressions;

namespace ptsOffice.Api.Configuration;

public sealed class ApplicationIdentity
{
    public string Code { get; }
    public string Name { get; }

    private ApplicationIdentity(string code, string name)
    {
        Code = code;
        Name = name;
    }

    public static ApplicationIdentity FromConfiguration(IConfiguration configuration)
    {
        var code = configuration["Application:Code"];
        var name = configuration["Application:Name"];
        if (code is null || !Regex.IsMatch(code, @"\A[A-Z][A-Z0-9_]{0,63}\z") ||
            Regex.IsMatch(code, @"\A(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])\z"))
            throw new InvalidOperationException("Application:Code must be a safe uppercase identifier (1–64 characters).");
        if (string.IsNullOrWhiteSpace(name) || name.Length > 80 || name != name.Trim() || name.Any(char.IsControl))
            throw new InvalidOperationException("Application:Name must be a trimmed display name (1–80 characters).");
        var legacy = configuration["ApplicationLogViewer:Application"];
        if (legacy is not null && !string.Equals(legacy, code, StringComparison.Ordinal))
            throw new InvalidOperationException("Remove the conflicting ApplicationLogViewer:Application setting; use Application:Code.");
        return new ApplicationIdentity(code, name);
    }
}
