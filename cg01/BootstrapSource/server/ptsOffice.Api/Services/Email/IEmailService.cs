namespace ptsOffice.Api.Services.Email;

public interface IEmailService
{
    Task SendAsync(
        EmailMessage message,
        string? profileName = null,
        CancellationToken cancellationToken = default);
}
