using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.WebUtilities;
using ptsOffice.Api.Services.Email;

namespace ptsOffice.Api.Modules.Auth;
public sealed class AccountActivationService(IAccountRepository accounts, IConfiguration configuration, IWebHostEnvironment environment, IEmailService email, ILogger<AccountActivationService> logger, IUtilLog? appLog = null) : IAccountActivationDelivery
{
    public async Task<bool> SendForUser(int userId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountActivationService), nameof(SendForUser));
        try
        {
            var token = WebEncoders.Base64UrlEncode(RandomNumberGenerator.GetBytes(32));
            var activation = await accounts.IssueActivation(userId, Hash(token), ct);
            if (activation is null)
                return MethodLogScope.Result<bool>(_methodLog, false);
            var delivered = false;
            try
            {
                var message = CreateMessage(activation.RecipientEmail, token);
                await email.SendAsync(message, cancellationToken: ct);
                delivered = true;
            }
            catch (Exception ex) when (ex is EmailSendException or InvalidOperationException)
            {
                var outcome = ex is EmailSendException sendFailure ? sendFailure.Failure.ToString() : "ActivationConfiguration";
                if (appLog is not null)
                    await appLog.WarningAsync(nameof(AccountActivationService), nameof(SendForUser), "Account activation delivery failed.", ESeverity.Medium, new
                    {
                        activation.ActivationId,
                        outcome
                    });
                logger.LogWarning("Account activation delivery failed for activation {ActivationId}. Outcome: {Outcome}.", activation.ActivationId, outcome);
            }

            await accounts.SetDeliveryStatus(activation.ActivationId, delivered, ct);
            return MethodLogScope.Result<bool>(_methodLog, delivered);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    internal static byte[] Hash(string token) => SHA256.HashData(Encoding.UTF8.GetBytes(token));
    private EmailMessage CreateMessage(string recipient, string token)
    {
        if (!Uri.TryCreate(configuration["ActivationEmail:PublicAppUrl"], UriKind.Absolute, out var origin) || (origin.Scheme != Uri.UriSchemeHttps && !(environment.IsDevelopment() && origin.IsLoopback && origin.Scheme == Uri.UriSchemeHttp)))
            throw new InvalidOperationException("An activation app URL is required.");
        var link = new Uri(origin, "/activate#" + token);
        return new EmailMessage
        {
            To = [recipient],
            Subject = "Activate your PTS Office account",
            TextBody = $"Open this link to set your password: {link}\nThis link expires in 24 hours and can be used once."
        };
    }
}
