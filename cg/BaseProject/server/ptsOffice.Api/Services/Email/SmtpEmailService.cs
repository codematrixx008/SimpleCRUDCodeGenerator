using System.Diagnostics;
using System.Net;
using System.Net.Mail;
using System.Net.Mime;
using System.Text;
using Microsoft.Extensions.Options;

namespace ptsOffice.Api.Services.Email;
public sealed class SmtpEmailService(IOptions<EmailOptions> options, IHostEnvironment environment, ILogger<SmtpEmailService> logger, IUtilLog? appLog = null) : IEmailService
{
    public async Task SendAsync(EmailMessage message, string? profileName = null, CancellationToken cancellationToken = default)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(SmtpEmailService), nameof(SendAsync));
        try
        {
            ArgumentNullException.ThrowIfNull(message);
            var started = Stopwatch.GetTimestamp();
            string? selectedProfile = null;
            var outcome = "Failed";
            try
            {
                cancellationToken.ThrowIfCancellationRequested();
                var settings = GetOptions();
                var requestedProfile = profileName ?? settings.DefaultProfile;
                if (string.IsNullOrWhiteSpace(requestedProfile) || !settings.Profiles.TryGetValue(requestedProfile, out var profile))
                    throw new EmailSendException(EmailSendFailure.Configuration, "The requested email profile is not configured.");
                selectedProfile = requestedProfile;
                using var mail = BuildMessage(message, profile);
                using var smtp = CreateClient(profile);
                using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
                timeout.CancelAfter(TimeSpan.FromSeconds(profile.SendTimeoutSeconds));
                try
                {
                    await smtp.SendMailAsync(mail, timeout.Token);
                }
                catch (OperationCanceledException)when (!cancellationToken.IsCancellationRequested && timeout.IsCancellationRequested)
                {
                    throw new EmailSendException(EmailSendFailure.Timeout, "The email send timed out. SMTP acceptance is unconfirmed.");
                }

                outcome = smtp.DeliveryMethod == SmtpDeliveryMethod.Network ? "SmtpAccepted" : "PickupSaved";
            }
            catch (EmailSendException ex)
            {
                outcome = ex.Failure.ToString();
                throw;
            }
            catch (OperationCanceledException)
            {
                outcome = "Canceled";
                throw;
            }
            catch (Exception ex)when (ex is SmtpException or IOException or UnauthorizedAccessException)
            {
                outcome = nameof(EmailSendFailure.Transport);
                throw new EmailSendException(EmailSendFailure.Transport, "The email transport did not confirm submission.");
            }
            finally
            {
                if (appLog is not null)
                    await appLog.InformationAsync(nameof(SmtpEmailService), nameof(SendAsync), "Email send finished.", ESeverity.Low, new { outcome, profile = selectedProfile, recipients = message.To.Count + message.Cc.Count + message.Bcc.Count, attachments = message.Attachments.Count });
                logger.LogInformation("Email send {Outcome}. Profile {ProfileName}, recipients {RecipientCount}, attachments {AttachmentCount}, elapsed {DurationMs} ms.", outcome, selectedProfile, message.To.Count + message.Cc.Count + message.Bcc.Count, message.Attachments.Count, Stopwatch.GetElapsedTime(started).TotalMilliseconds);
            }
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private EmailOptions GetOptions()
    {
        try
        {
            return options.Value;
        }
        catch (InvalidOperationException)
        {
            throw new EmailSendException(EmailSendFailure.Configuration, "The email profile settings could not be read.");
        }
    }

    private static MailMessage BuildMessage(EmailMessage message, EmailProfileOptions profile)
    {
        if (profile.SendTimeoutSeconds <= 0 || profile.SendTimeoutSeconds > (uint.MaxValue - 1) / 1000 || profile.MaxAttachmentBytes < 0)
            throw new EmailSendException(EmailSendFailure.Configuration, "The email profile has an invalid timeout or attachment limit.");
        if (HasLineBreak(profile.SenderAddress) || !MailAddress.TryCreate(profile.SenderAddress, out var sender) || HasLineBreak(profile.SenderName))
            throw new EmailSendException(EmailSendFailure.Configuration, "The email profile requires a valid sender address and display name.");
        if (message.To.Count + message.Cc.Count + message.Bcc.Count == 0)
            throw new EmailSendException(EmailSendFailure.InvalidMessage, "At least one email recipient is required.");
        if (string.IsNullOrWhiteSpace(message.Subject) || HasLineBreak(message.Subject))
            throw new EmailSendException(EmailSendFailure.InvalidMessage, "A single-line email subject is required.");
        var hasText = !string.IsNullOrWhiteSpace(message.TextBody);
        var hasHtml = !string.IsNullOrWhiteSpace(message.HtmlBody);
        if (!hasText && !hasHtml)
            throw new EmailSendException(EmailSendFailure.InvalidMessage, "An email body is required.");
        long totalBytes = 0;
        foreach (var attachment in message.Attachments)
        {
            if (attachment?.Content is null || string.IsNullOrWhiteSpace(attachment.FileName) || HasLineBreak(attachment.FileName) || string.IsNullOrWhiteSpace(attachment.ContentType) || HasLineBreak(attachment.ContentType))
                throw new EmailSendException(EmailSendFailure.InvalidMessage, "Every attachment requires a filename, content type and content.");
            totalBytes += attachment.Content.LongLength;
            if (totalBytes > profile.MaxAttachmentBytes)
                throw new EmailSendException(EmailSendFailure.InvalidMessage, $"Email attachments exceed the configured total limit of {profile.MaxAttachmentBytes} bytes.");
        }

        var mail = new MailMessage();
        try
        {
            mail.From = string.IsNullOrWhiteSpace(profile.SenderName) ? sender : new MailAddress(sender.Address, profile.SenderName, Encoding.UTF8);
            mail.Subject = message.Subject;
            mail.SubjectEncoding = Encoding.UTF8;
            mail.BodyEncoding = Encoding.UTF8;
            AddRecipients(mail.To, message.To, nameof(message.To));
            AddRecipients(mail.CC, message.Cc, nameof(message.Cc));
            AddRecipients(mail.Bcc, message.Bcc, nameof(message.Bcc));
            if (message.ReplyTo is not null)
                AddRecipients(mail.ReplyToList, [message.ReplyTo], nameof(message.ReplyTo));
            if (hasText && hasHtml)
            {
                mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(message.TextBody!, Encoding.UTF8, MediaTypeNames.Text.Plain));
                mail.AlternateViews.Add(AlternateView.CreateAlternateViewFromString(message.HtmlBody!, Encoding.UTF8, MediaTypeNames.Text.Html));
            }
            else
            {
                mail.Body = hasHtml ? message.HtmlBody! : message.TextBody!;
                mail.IsBodyHtml = hasHtml;
                mail.BodyTransferEncoding = TransferEncoding.QuotedPrintable;
            }

            foreach (var attachment in message.Attachments)
            {
                ContentType contentType;
                try
                {
                    contentType = new ContentType(attachment.ContentType);
                }
                catch (FormatException)
                {
                    throw new EmailSendException(EmailSendFailure.InvalidMessage, "An attachment has an invalid content type.");
                }

                mail.Attachments.Add(new Attachment(new MemoryStream(attachment.Content, writable: false), contentType) { Name = attachment.FileName, NameEncoding = Encoding.UTF8 });
            }

            return mail;
        }
        catch
        {
            mail.Dispose();
            throw;
        }
    }

    private static void AddRecipients(MailAddressCollection addresses, IReadOnlyList<string> input, string field)
    {
        foreach (var value in input)
        {
            if (HasLineBreak(value) || !MailAddress.TryCreate(value, out var address))
                throw new EmailSendException(EmailSendFailure.InvalidMessage, $"An address in {field} is invalid.");
            addresses.Add(address);
        }
    }

    private SmtpClient CreateClient(EmailProfileOptions profile)
    {
        if (environment.IsDevelopment() && !string.IsNullOrWhiteSpace(profile.PickupDirectory))
        {
            string directory;
            try
            {
                directory = Path.GetFullPath(profile.PickupDirectory);
            }
            catch (ArgumentException)
            {
                throw new EmailSendException(EmailSendFailure.Configuration, "The email profile has an invalid pickup directory.");
            }

            Directory.CreateDirectory(directory);
            return new SmtpClient
            {
                DeliveryMethod = SmtpDeliveryMethod.SpecifiedPickupDirectory,
                PickupDirectoryLocation = directory
            };
        }

        var connection = profile.Smtp;
        var host = connection.Host?.Trim();
        var port = connection.Port ?? 587;
        if (string.IsNullOrWhiteSpace(host) || Uri.CheckHostName(host) == UriHostNameType.Unknown || port is < 1 or > 65535)
            throw new EmailSendException(EmailSendFailure.Configuration, "The email profile requires a valid SMTP host and port.");
        var useCredentials = !string.IsNullOrWhiteSpace(connection.Username);
        if (useCredentials && string.IsNullOrEmpty(connection.Password))
            throw new EmailSendException(EmailSendFailure.Configuration, "The email profile requires the configured SMTP user's password.");
        return new SmtpClient(host, port)
        {
            EnableSsl = true,
            Credentials = useCredentials ? new NetworkCredential(connection.Username, connection.Password) : null
        };
    }

    private static bool HasLineBreak(string? value) => value?.Contains('\r') == true || value?.Contains('\n') == true;
}
