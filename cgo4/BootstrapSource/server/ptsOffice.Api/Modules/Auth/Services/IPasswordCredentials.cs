namespace ptsOffice.Api.Modules.Auth;

/// <summary>Credential hashing/verification abstraction; keeps framework Identity APIs out of AuthService.</summary>
public interface IPasswordCredentials
{
    bool Verify(string accountCode, string passwordHash, string password);
    string Hash(string context, string password);
}
