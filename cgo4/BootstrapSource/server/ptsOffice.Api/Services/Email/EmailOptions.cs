namespace ptsOffice.Api.Services.Email;

public sealed class EmailOptions
{
    public string DefaultProfile { get; set; } = "General";
    public Dictionary<string, EmailProfileOptions> Profiles { get; set; } = new(StringComparer.OrdinalIgnoreCase);
}

public sealed class EmailProfileOptions
{
    public string? SenderAddress { get; set; }
    public string? SenderName { get; set; }
    public SmtpConnectionOptions Smtp { get; set; } = new();
    public string? PickupDirectory { get; set; }
    public int SendTimeoutSeconds { get; set; } = 15;
    public long MaxAttachmentBytes { get; set; } = 10 * 1024 * 1024;
}

public sealed class SmtpConnectionOptions
{
    public string? Host { get; set; }
    public int? Port { get; set; }
    public string? Username { get; set; }
    public string? Password { get; set; }
}
