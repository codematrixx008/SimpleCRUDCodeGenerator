namespace ptsOffice.Api.Services.Email;

public enum EmailSendFailure
{
    Configuration,
    InvalidMessage,
    Transport,
    Timeout
}

public sealed class EmailSendException(EmailSendFailure failure, string message) : Exception(message)
{
    public EmailSendFailure Failure { get; } = failure;
}
