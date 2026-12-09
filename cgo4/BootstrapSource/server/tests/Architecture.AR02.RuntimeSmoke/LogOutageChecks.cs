using System.Text.Json;
using Microsoft.AspNetCore.Http;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Services.Logging;

internal static class LogOutageChecks
{
    internal static async Task Run(string cs, string output)
    {
        var directory = Path.Combine(output, "log-outage-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        var missing = new SqlConnectionStringBuilder(cs) { InitialCatalog = "AR02_Missing_" + Guid.NewGuid().ToString("N"), ConnectTimeout = 1 };
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = missing.ConnectionString,
            ["Application:Code"] = "AR02_TEST", ["Application:Name"] = "AR02 disposable test"
        }).Build();
        var identity = ApplicationIdentity.FromConfiguration(config);
        var options = Options.Create(new UtilLogOptions { FallbackDirectory = directory, ConnectionTimeoutSeconds = 1, CommandTimeoutSeconds = 1 });
        var fallback = new FallbackFileLogWriter(new TestEnvironment { ContentRootPath = directory }, options, identity);
        var http = new HttpContextAccessor { HttpContext = new DefaultHttpContext { TraceIdentifier = "AR02-fallback-probe" } };
        var log = new UtilLog(new SqlApplicationLogWriter(config, options, identity), fallback, http, options, identity);
        await log.ErrorAsync("AR02Fixture", "DatabaseOutage", "Controlled database logging outage", new InvalidOperationException("Controlled diagnostic failure"));
        var files = Directory.GetFiles(directory, "*.jsonl", SearchOption.AllDirectories);
        if (files.Length != 1) throw new InvalidOperationException("Real SQL writer outage did not reach file fallback.");
        using var json = JsonDocument.Parse((await File.ReadAllLinesAsync(files[0])).Single());
        var entry = json.RootElement.GetProperty("applicationLog");
        var text = json.RootElement.GetRawText();
        if (!text.Contains("AR02-fallback-probe") || text.Contains(missing.Password) || !text.Contains("Controlled database logging outage"))
            throw new InvalidOperationException("Fallback correlation/content/redaction mismatch.");
        Console.WriteLine("PASS: real SqlApplicationLogWriter fails against missing disposable database; fallback JSON file persists correlated event without replacing caller outcome");
        Console.WriteLine("PASS: fallback event has valid JSON, request correlation and no connection credential");
    }

    private sealed class TestEnvironment : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Test";
        public string ApplicationName { get; set; } = "AR02Fixture";
        public string ContentRootPath { get; set; } = "";
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
