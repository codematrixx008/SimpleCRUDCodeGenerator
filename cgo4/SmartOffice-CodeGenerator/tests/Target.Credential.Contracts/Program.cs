using System.Security.Cryptography;
using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Auth;

using var service = new CredentialEnvelopeService();
var json = new JsonSerializerOptions(JsonSerializerDefaults.Web);
var checks = 0;
void Check(bool condition, string label)
{
    if (!condition) throw new InvalidOperationException(label);
    checks++;
    Console.WriteLine("PASS credential: " + label);
}
void Reject(Action action, string label)
{
    try { action(); }
    catch (ApiProblem) { Check(true, label); return; }
    throw new InvalidOperationException("Accepted invalid credential: " + label);
}
CredentialEnvelope Seal(CredentialChallenge challenge, string operation)
{
    var key = RandomNumberGenerator.GetBytes(32);
    var iv = RandomNumberGenerator.GetBytes(12);
    var body = JsonSerializer.SerializeToUtf8Bytes(new CredentialCommand(operation, challenge.ChallengeId,
        "TEST", "disposable-token", "密碼-test", true), json);
    var ciphertext = new byte[body.Length];
    var tag = new byte[16];
    using var rsa = RSA.Create();
    rsa.ImportSubjectPublicKeyInfo(Convert.FromBase64String(challenge.PublicKey), out _);
    using var aes = new AesGcm(key, tag.Length);
    try
    {
        aes.Encrypt(iv, body, ciphertext, tag);
        return new(challenge.ChallengeId, challenge.KeyId, Convert.ToBase64String(rsa.Encrypt(key, RSAEncryptionPadding.OaepSHA256)),
            Convert.ToBase64String(iv), Convert.ToBase64String(ciphertext), Convert.ToBase64String(tag));
    }
    finally { CryptographicOperations.ZeroMemory(key); CryptographicOperations.ZeroMemory(body); }
}
foreach (var operation in new[] { "login", "activate", "reset-password" })
{
    var challenge = service.Issue(operation);
    var envelope = Seal(challenge, operation);
    var opened = service.Open(envelope, operation);
    Check(opened.Password == "密碼-test" && opened.Operation == operation && opened.RememberMe, operation + " envelope round-trip");
    Reject(() => service.Open(envelope, operation), operation + " challenge replay rejected");
}
var wrongOperation = Seal(service.Issue("login"), "login");
Reject(() => service.Open(wrongOperation, "activate"), "cross-operation challenge rejected");
var valid = Seal(service.Issue("login"), "login");
var modifiedTag = Convert.FromBase64String(valid.Tag!);
modifiedTag[0] ^= 1;
Reject(() => service.Open(valid with { Tag = Convert.ToBase64String(modifiedTag) }, "login"), "tampered tag rejected");
Reject(() => service.Issue("logout"), "unknown operation rejected");
try
{
    JsonSerializer.Deserialize<CredentialEnvelope>("{\"password\":\"plaintext\"}", json);
    throw new InvalidOperationException("Plaintext property accepted");
}
catch (JsonException) { Check(true, "plaintext property rejected by JSON contract"); }
Console.WriteLine($"Credential contracts: {checks} checks; no live HTTP or SQL.");
