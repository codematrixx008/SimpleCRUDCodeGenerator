using System.Security.Cryptography;
using Microsoft.AspNetCore.WebUtilities;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Services.Email;
using ptsOffice.Api.Infrastructure.Http;
namespace ptsOffice.Api.Modules.Users;
public sealed class UserSecurityService(IUserRepository users, IUserSecurityRepository security, IAccountActivationDelivery activation, IEmailService email, IConfiguration configuration, IWebHostEnvironment environment, IUtilLog? appLog = null) : IUserSecurityService
{
    // Read Operations

    public async Task<UserSecurityDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var scope = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityService), nameof(GetAsync));
        try { return MethodLogScope.Result<UserSecurityDto?>(scope, await security.GetAsync(id, ct)); }
        catch (Exception error) { scope?.Failed(error); throw; }
    }

    // Existing write / specialized operations
    public async Task<bool> Send(int id, int actor, string action, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityService), nameof(Send));
        try
        {
            var user = await users.GetAsync(id, ct) ?? throw new ApiProblem(404, "User not found.");
            if (action == "send-activation")
            {
                if (string.IsNullOrWhiteSpace(user.Email) || user.ActivatedUtc is not null || !user.IsActive)
                    throw new ApiProblem(422, "Activation requires an active pending account with an email address.");
                var sent = await activation.SendForUser(id, ct);
                await security.Record(id, actor, "ActivationDelivery", sent ? "Succeeded" : "Failed", ct);
                return sent;
            }
            if (action != "send-password-reset")
                throw new ApiProblem(422, "Unsupported delivery action.");
            if (!Uri.TryCreate(configuration["ActivationEmail:PublicAppUrl"], UriKind.Absolute, out var origin) || (origin.Scheme != Uri.UriSchemeHttps && !(environment.IsDevelopment() && origin.IsLoopback && origin.Scheme == Uri.UriSchemeHttp)))
                throw new ApiProblem(422, "Configure the public application URL before sending a reset.");
            var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
            var reset = await security.IssueReset(id, actor, AccountActivationService.Hash(token), ct);
            bool delivered = false;
            try
            {
                await email.SendAsync(new EmailMessage { To = [reset.RecipientEmail], Subject = "Reset your PTS Office password", TextBody = $"Open this link to set a new password: {new Uri(origin, "/reset-password#" + token)}\nThis link expires in30 minutes and can be used once." }, cancellationToken: ct);
                delivered = true;
            }
            catch (Exception e) when (e is EmailSendException or InvalidOperationException) {/* No token or raw delivery exception is written to diagnostics. */}
            await security.ResetDelivery(reset.Id, id, actor, delivered, ct);
            return delivered;
        }
        catch (Exception e) { trace?.Failed(e); throw; }
    }
    /// <summary>Preserves the existing repository-owned rowVersion, session revocation and audit transaction.</summary>
    public async Task<int> ApplyAsync(int id, int actor, UserSecurityAction action, CancellationToken ct)
    {
        await using var trace = appLog is null ? null : await appLog.TrackAsync(nameof(UserSecurityService), nameof(ApplyAsync));
        try { return MethodLogScope.Result<int>(trace, await security.Apply(id, actor, action, ct)); }
        catch (Exception error) { trace?.Failed(error); throw; }
    }

}
