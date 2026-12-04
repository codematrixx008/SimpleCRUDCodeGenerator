namespace ptsOffice.Api.Modules.Auth;

/// <summary>Pure authentication rules shared by HTTP, application and CLI entrypoints.</summary>
internal static class AuthCredentialRules
{
    public static bool ValidPassword(string? password) => password is { Length: >= 12 and <= 128 };
    public static DateTimeOffset UtcNow()
        => DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());
}
