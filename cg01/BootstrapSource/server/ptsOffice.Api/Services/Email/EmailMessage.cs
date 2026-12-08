namespace ptsOffice.Api.Services.Email;

public sealed class EmailMessage
{
    public IReadOnlyList<string> To { get; init; } = [];
    public IReadOnlyList<string> Cc { get; init; } = [];
    public IReadOnlyList<string> Bcc { get; init; } = [];
    public required string Subject { get; init; }
    public string? HtmlBody { get; init; }
    public string? TextBody { get; init; }
    public string? ReplyTo { get; init; }
    public IReadOnlyList<EmailAttachment> Attachments { get; init; } = [];
}
