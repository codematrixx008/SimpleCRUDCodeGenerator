using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Auth;

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed record CredentialEnvelope(string? ChallengeId, string? KeyId, string? WrappedKey, string? Iv, string? Ciphertext, string? Tag);
public sealed record CredentialCommand(string? Operation, string? ChallengeId, string? UserCode, string? Token, string? Password, bool RememberMe);
public sealed record CredentialChallenge(string ChallengeId, string KeyId, string PublicKey, DateTimeOffset ExpiresUtc);

public sealed class CredentialEnvelopeService : IDisposable
{
    private readonly object gate = new();
    private readonly Dictionary<string, (string Operation, DateTimeOffset Expires)> pending = new();
    private RSA rsa = RSA.Create(3072);
    private string keyId = Guid.NewGuid().ToString("N");
    private DateTimeOffset rotateAt = DateTimeOffset.UtcNow.AddHours(1);
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);
    private static ApiProblem Invalid() => new(400, "Credential request is invalid or expired. Please try again.", code: "CREDENTIAL_ENVELOPE_INVALID");

    public CredentialChallenge Issue(string? operation)
    {
        if (operation is not ("login" or "activate" or "reset-password")) throw Invalid();
        lock (gate)
        {
            var now = DateTimeOffset.UtcNow;
            if (now >= rotateAt)
            {
                var replacement = RSA.Create(3072);
                rsa.Dispose(); rsa = replacement;
                keyId = Guid.NewGuid().ToString("N");
                rotateAt = now.AddHours(1); pending.Clear();
            }
            foreach (var id in pending.Where(p => p.Value.Expires <= now).Select(p => p.Key).ToArray()) pending.Remove(id);
            if (pending.Count >= 4096) throw new ApiProblem(429, "Too many credential requests. Please try again later.");
            var challenge = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
            var expiry = now.AddMinutes(2);
            pending.Add(challenge, (operation, expiry));
            return new(challenge, keyId, Convert.ToBase64String(rsa.ExportSubjectPublicKeyInfo()), expiry);
        }
    }

    public CredentialCommand Open(CredentialEnvelope envelope, string operation)
    {
        byte[]? key = null, plaintext = null;
        try
        {
            var wrapped = Decode(envelope.WrappedKey, 384, 384);
            var iv = Decode(envelope.Iv, 12, 12);
            var ciphertext = Decode(envelope.Ciphertext, 1, 4096);
            var tag = Decode(envelope.Tag, 16, 16);
            lock (gate)
            {
                if (envelope.KeyId != keyId || envelope.ChallengeId is not { Length: 64 } id ||
                    !pending.Remove(id, out var challenge) || challenge.Expires <= DateTimeOffset.UtcNow || challenge.Operation != operation)
                    throw Invalid();
                key = rsa.Decrypt(wrapped, RSAEncryptionPadding.OaepSHA256);
            }
            if (key.Length != 32) throw Invalid();
            plaintext = new byte[ciphertext.Length];
            using (var aes = new AesGcm(key, 16)) aes.Decrypt(iv, ciphertext, tag, plaintext);
            var command = JsonSerializer.Deserialize<CredentialCommand>(plaintext, Json);
            if (command is null || command.Operation != operation || command.ChallengeId != envelope.ChallengeId || command.Password is null) throw Invalid();
            return command;
        }
        catch (Exception e) when (e is CryptographicException or FormatException or JsonException or ArgumentException) { throw Invalid(); }
        finally
        {
            if (key is not null) CryptographicOperations.ZeroMemory(key);
            if (plaintext is not null) CryptographicOperations.ZeroMemory(plaintext);
        }
    }

    private static byte[] Decode(string? value, int min, int max)
    {
        if (value is null || value.Length > ((max + 2) / 3) * 4) throw Invalid();
        var bytes = Convert.FromBase64String(value);
        if (bytes.Length < min || bytes.Length > max) throw Invalid();
        return bytes;
    }
    public void Dispose() { lock (gate) { rsa.Dispose(); pending.Clear(); } }
}
