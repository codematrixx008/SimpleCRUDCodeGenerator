using Microsoft.AspNetCore.Identity;

namespace ptsOffice.Api.Modules.Auth;

/// <summary>Uses the existing ASP.NET Identity password hasher without changing hash format or options.</summary>
public sealed class IdentityPasswordCredentials(IPasswordHasher<string> hasher) : IPasswordCredentials
{
    public bool Verify(string accountCode, string passwordHash, string password)
        => hasher.VerifyHashedPassword(accountCode, passwordHash, password) != PasswordVerificationResult.Failed;

    public string Hash(string context, string password) => hasher.HashPassword(context, password);
}
