using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Services.Email;

var pickup = Path.Combine(Path.GetTempPath(), $"pts-email-smoke-{Guid.NewGuid():N}");
var logger = new TestLogger();
try
{
    var options = new EmailOptions();
    options.Profiles.Add("General", Pickup("general@example.test", Path.Combine(pickup, "general")));
    options.Profiles.Add("Alternate", Pickup("alternate@example.test", Path.Combine(pickup, "alternate")));
    var sender = new SmtpEmailService(Options.Create(options), new TestEnvironment(), logger);

    await sender.SendAsync(new EmailMessage
    {
        To = ["plain@example.test"],
        Subject = "Activation fixture",
        TextBody = "Set your password at /activate#test-token"
    });
    var plain = ReadOnlyMail(pickup, "general");
    Require(plain.Contains("general@example.test"), "Default sender");
    Require(plain.Contains("text/plain; charset=utf-8"), "Plain-text MIME");
    Require(plain.Contains("/activate#test-token"), "Original plain-text link body");

    var message = FullMessage();
    await sender.SendAsync(message, "Alternate");
    var alternate = ReadOnlyMail(pickup, "alternate");
    Require(alternate.Contains("alternate@example.test"), "Explicit profile sender");
    Require(alternate.Contains("multipart/mixed") && alternate.Contains("text/html"), "HTML with attachments");
    foreach (var value in message.To.Concat(message.Cc).Concat(message.Bcc).Append(message.ReplyTo!))
        Require(alternate.Contains(value), "Pickup envelope or header includes recipient");
    Require(alternate.Contains("first.txt") && alternate.Contains("second.bin"), "Attachment filenames");
    Require(alternate.Contains(Convert.ToBase64String(message.Attachments[0].Content)), "First attachment bytes");
    Require(alternate.Contains(Convert.ToBase64String(message.Attachments[1].Content)), "Second attachment bytes");

    await sender.SendAsync(new EmailMessage
    {
        Bcc = ["blind@example.test"],
        Subject = "Alternative body",
        TextBody = "Text version",
        HtmlBody = "<p>HTML version</p>"
    });
    var both = Directory.GetFiles(Path.Combine(pickup, "general"))
        .Select(File.ReadAllText).Single(mail => mail.Contains("Alternative body"));
    Require(both.Contains("multipart/alternative") && both.Contains("text/plain") && both.Contains("text/html"),
        "Text and HTML MIME alternatives");

    await ExpectFailure(() => sender.SendAsync(message, "Unknown"), EmailSendFailure.Configuration);
    await ExpectFailure(() => sender.SendAsync(new EmailMessage { Subject = "No recipient", TextBody = "Body" }),
        EmailSendFailure.InvalidMessage);
    await ExpectFailure(() => sender.SendAsync(new EmailMessage { To = ["invalid"], Subject = "Subject", TextBody = "Body" }),
        EmailSendFailure.InvalidMessage);
    await ExpectFailure(() => sender.SendAsync(new EmailMessage { To = ["plain@example.test"], Subject = "", TextBody = "Body" }),
        EmailSendFailure.InvalidMessage);
    await ExpectFailure(() => sender.SendAsync(new EmailMessage { To = ["plain@example.test"], Subject = "No body" }),
        EmailSendFailure.InvalidMessage);
    options.Profiles["General"].MaxAttachmentBytes = message.Attachments[0].Content.LongLength;
    var oversized = await ExpectFailure(() => sender.SendAsync(message), EmailSendFailure.InvalidMessage);
    Require(oversized.Message.Contains("5 bytes"), "Aggregate attachment limit is actionable");
    Require(Directory.GetFiles(Path.Combine(pickup, "general")).Length == 2, "Invalid messages create no mail files");

    using var stall = new TcpListener(IPAddress.Loopback, 0);
    stall.Start();
    var port = ((IPEndPoint)stall.LocalEndpoint).Port;
    var network = new EmailProfileOptions
    {
        SenderAddress = "general@example.test",
        Smtp = new SmtpConnectionOptions { Host = "127.0.0.1", Port = port },
        SendTimeoutSeconds = 1
    };
    options.Profiles.Add("Stall", network);
    var started = Stopwatch.GetTimestamp();
    var stalledSend = sender.SendAsync(message, "Stall");
    using (var accepted = await stall.AcceptTcpClientAsync().WaitAsync(TimeSpan.FromSeconds(5)))
        await ExpectFailure(() => stalledSend, EmailSendFailure.Timeout);
    Require(Stopwatch.GetElapsedTime(started) < TimeSpan.FromSeconds(8), "Stalled async send ended");

    network.SendTimeoutSeconds = 10;
    using var canceled = new CancellationTokenSource();
    var canceledSend = sender.SendAsync(message, "Stall", canceled.Token);
    using (var accepted = await stall.AcceptTcpClientAsync().WaitAsync(TimeSpan.FromSeconds(5)))
    {
        canceled.Cancel();
        try
        {
            await canceledSend.WaitAsync(TimeSpan.FromSeconds(5));
            throw new InvalidOperationException("Expected caller cancellation");
        }
        catch (OperationCanceledException)
        {
        }
    }

    options.Profiles.Add("BadPickup", Pickup("general@example.test",
        Directory.GetFiles(Path.Combine(pickup, "general"))[0]));
    await ExpectFailure(() => sender.SendAsync(message, "BadPickup"), EmailSendFailure.Transport);
    Require(logger.Entries.Any(entry => entry.Contains("PickupSaved") && entry.Contains("Alternate")), "Pickup log");
    Require(logger.Entries.Any(entry => entry.Contains("Timeout")), "Timeout log");
    Require(logger.Entries.Any(entry => entry.Contains("Canceled")), "Caller cancellation log");
    Require(logger.Entries.All(entry => !entry.Contains("@example.test") && !entry.Contains("test-token")), "Safe log fields");

    if (args is ["--smtp", var host, var portText])
    {
        options.Profiles.Add("SmtpTest", new EmailProfileOptions
        {
            SenderAddress = "general@example.test",
            SenderName = "PTS Office",
            Smtp = new SmtpConnectionOptions { Host = host, Port = int.Parse(portText) }
        });
        await sender.SendAsync(message, "SmtpTest");
        await ExpectFailure(() => sender.SendAsync(new EmailMessage
        {
            To = ["reject@example.test"],
            Subject = "SMTP rejection fixture",
            TextBody = "Body"
        }, "SmtpTest"), EmailSendFailure.Transport);
        Require(logger.Entries.Any(entry => entry.Contains("SmtpAccepted")), "SMTP acceptance log");
        Console.WriteLine("PASS STARTTLS submission and SMTP recipient rejection");
    }

    Console.WriteLine("PASS email profiles, MIME bodies, recipients, reply-to, attachments, validation, pickup, timeout, cancellation and logs");
}
finally
{
    if (Directory.Exists(pickup))
        Directory.Delete(pickup, recursive: true);
}

static EmailProfileOptions Pickup(string from, string directory) => new()
{
    SenderAddress = from,
    SenderName = "PTS Office",
    PickupDirectory = directory
};

static EmailMessage FullMessage() => new()
{
    To = ["first@example.test", "second@example.test"],
    Cc = ["copy-one@example.test", "copy-two@example.test"],
    Bcc = ["blind-one@example.test", "blind-two@example.test"],
    ReplyTo = "replies@example.test",
    Subject = "HTML report",
    HtmlBody = "<html><body><p>Report</p></body></html>",
    Attachments =
    [
        new EmailAttachment("first.txt", "text/plain", "hello"u8.ToArray()),
        new EmailAttachment("second.bin", "application/octet-stream", [1, 2, 3, 4])
    ]
};

static string ReadOnlyMail(string pickup, string profile) =>
    File.ReadAllText(Directory.GetFiles(Path.Combine(pickup, profile)).Single());

static async Task<EmailSendException> ExpectFailure(Func<Task> attempt, EmailSendFailure reason)
{
    try
    {
        await attempt();
    }
    catch (EmailSendException ex) when (ex.Failure == reason)
    {
        return ex;
    }
    throw new InvalidOperationException($"Expected email failure {reason}.");
}

static void Require(bool condition, string message)
{
    if (!condition)
        throw new InvalidOperationException(message);
}

sealed class TestEnvironment : IHostEnvironment
{
    public string EnvironmentName { get; set; } = Environments.Development;
    public string ApplicationName { get; set; } = "EmailService.Smoke";
    public string ContentRootPath { get; set; } = Directory.GetCurrentDirectory();
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}

sealed class TestLogger : ILogger<SmtpEmailService>
{
    public List<string> Entries { get; } = [];
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => true;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception,
        Func<TState, Exception?, string> formatter) => Entries.Add(formatter(state, exception));
}
