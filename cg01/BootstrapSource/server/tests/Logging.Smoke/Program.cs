using System.Collections.Concurrent;
using System.Diagnostics;
using System.Net;
using System.Security.Claims;
using System.Text.Json;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.Logging;
using ptsOffice.Api.Services.Logging;
using ptsOffice.Api.Configuration;
using Microsoft.AspNetCore.DataProtection;
using ptsOffice.Api.Modules.ApplicationLogs;
using ptsOffice.Api.Modules.Notifications;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

static ApplicationIdentity Identity(string code = "PTS_OFFICE_EMPLOYEE", string name = "PTS Office Employee", string? legacy = null)
{
    var settings = new Dictionary<string, string?> { ["Application:Code"] = code, ["Application:Name"] = name };
    if (legacy is not null) settings["ApplicationLogViewer:Application"] = legacy;
    return ApplicationIdentity.FromConfiguration(new ConfigurationBuilder().AddInMemoryCollection(settings).Build());
}
var identity = Identity();
var otherIdentity = Identity("PTS_OFFICE_INVENTORY", "PTS Office Inventory");
var checks = 0;
void Check(bool condition, string name) { if (!condition) throw new Exception("FAIL: " + name); checks++; Console.WriteLine("PASS: " + name); }
var directory = Path.Combine(Path.GetTempPath(), "bts-logging-smoke-" + Guid.NewGuid().ToString("N"));
Directory.CreateDirectory(directory);
try
{
    Check(identity.Code == "PTS_OFFICE_EMPLOYEE" && Identity(name: "Renamed").Code == identity.Code, "valid identity and stable code after rename");
    Check(Identity(legacy: identity.Code).Code == identity.Code, "matching legacy viewer setting accepted");
    foreach (var invalid in new[] { "", "lower", "../OTHER", "CON", "LPT9", new string('A', 65), "ABC\n", "ABC " })
    {
        try { Identity(invalid); Check(false, "invalid code accepted"); }
        catch (InvalidOperationException) { Check(true, "invalid code rejected"); }
    }
    foreach (var invalid in new[] { "", " Space", "Bad\nName", new string('A', 81) })
    {
        try { Identity(name: invalid); Check(false, "invalid name accepted"); }
        catch (InvalidOperationException) { Check(true, "invalid name rejected"); }
    }
    try { Identity(legacy: otherIdentity.Code); Check(false, "legacy conflict accepted"); }
    catch (InvalidOperationException) { Check(true, "legacy conflict rejected"); }
    try { ApplicationIdentity.FromConfiguration(new ConfigurationBuilder().Build()); Check(false, "missing identity accepted"); }
    catch (InvalidOperationException) { Check(true, "missing identity rejected"); }
    var viewerConfig = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
    {
        ["ApplicationLogViewer:Enabled"] = "true",
        ["ApplicationLogViewer:AllowedUserIds:0"] = "41"
    }).Build();
    var viewerAccess = new ApplicationLogsAccess(viewerConfig);
    var protection = new EphemeralDataProtectionProvider();
    var viewer = new ApplicationLogContexts(protection, viewerAccess, identity);
    var foreignViewer = new ApplicationLogContexts(protection, viewerAccess, otherIdentity);
    var principal = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("pts_user_id", "41") }, "EmployeeSession"));
    Check(!viewerAccess.CanView(new ClaimsPrincipal(new ClaimsIdentity(
        new[] { new Claim("pts_user_id", "41") }, "foreign-test-scheme"))),
        "non-local identity cannot use the local viewer allowlist");
    var scope = new ApplicationLogScope { Application = identity.Code, UserId = 41, ExpiresUtc = DateTime.UtcNow.AddMinutes(5) };
    var token = viewer.Protect(scope);
    Check(viewer.Read(token, principal, "list").Application == identity.Code, "valid same-application token");
    foreach (var (target, candidate) in new[] { (foreignViewer, token), (viewer, viewer.Protect(scope with { Application = otherIdentity.Code })), (viewer, token + "tampered"), (viewer, "invalid") })
    {
        try { target.Read(candidate, principal, "list"); Check(false, "invalid token accepted"); }
        catch (ApiProblem ex) { Check(ex.Status == 400, "cross-application or tampered token rejected"); }
    }
    var subscriptions = new NotificationSubscriptions(new ptsOffice.Api.Infrastructure.Database.DbExecutor(new SqlConnectionFactory(viewerConfig)), protection, viewerConfig, identity);
    Check(subscriptions.ApplicationTitle == identity.Name, "notification title defaults to shared name");
    viewerConfig["Notifications:ApplicationTitle"] = "Custom Alerts";
    Check(subscriptions.ApplicationTitle == "Custom Alerts", "valid notification title override");
    viewerConfig["Notifications:ApplicationTitle"] = " ";
    Check(subscriptions.ApplicationTitle == identity.Name, "blank notification title falls back");
    Check(!LogSafety.Text("password=\"secret with spaces\" Authorization: Basic abc123").Contains("spaces") &&
        !LogSafety.Text("Cookie: session=secret-cookie").Contains("secret-cookie") &&
        !LogSafety.Text("password=\"boundary secret\"", 25).Contains("boundary"), "quoted credentials, headers and truncation boundary redacted");
    var scopedDirectory = Path.Combine(directory, identity.Code);
    var settings = new UtilLogOptions { FallbackDirectory = directory, MinimumLogLevel = ELogType.Debug, EnableMethodTracking = true };
    var options = Options.Create(settings);
    var writer = new RecordingWriter();
    var fallback = new FallbackFileLogWriter(new TestEnvironment(directory), options, identity);
    var http = new HttpContextAccessor();
    var log = new UtilLog(writer, fallback, http, options, identity);
    await log.InformationAsync("Tests", "Write", "Successful event");
    Check(writer.Entries.Count == 1 && Directory.GetFiles(directory).Length == 0, "healthy database path does not use fallback");
    var cycle = new Node(); cycle.Next = cycle;
    await log.InformationAsync("Tests", "Context", "password=topsecret user@example.test", ESeverity.Low, cycle);
    await log.InformationAsync("Tests", "ThrowingContext", "Safe", ESeverity.Low, new ThrowingContext());
    await log.InformationAsync("Tests", "Mask", "Safe", ESeverity.Low, new { Password = "SECRET", Email = "private@example.test", EmployeeId = 5 });
    var entries = writer.Entries.ToArray();
    Check(entries[1].OtherInfo!.Contains("contextOmitted") && entries[2].OtherInfo!.Contains("contextOmitted"), "cyclic and throwing context never break operation");
    Check(!JsonSerializer.Serialize(entries).Contains("topsecret") && !JsonSerializer.Serialize(entries).Contains("private@example.test") && !entries[3].OtherInfo!.Contains("SECRET"), "message and named context redact secrets/personal fields");
    await log.InformationAsync("Tests", "Bounds", new string('m',5000), ESeverity.Low,
        new { values = Enumerable.Repeat(new string('x',2000),40).ToArray() });
    Check(writer.Entries.Last().Message!.Length == 4000 && writer.Entries.Last().OtherInfo!.Length <= settings.MaxContextCharacters,
        "message/context budgets are enforced before persistence");
    log.Information("Tests", "Sync", "Sync identity");
    await log.WriteEventAsync(new ApplicationLog { Application = otherIdentity.Code, Message = "Foreign payload" });
    Check(writer.Entries.All(e => e.Application == identity.Code), "sync, async and explicit caller payload stamped with configured identity");
    var before = writer.Entries.Count;
    settings.EnableMethodTracking = false;
    await using (await log.TrackAsync("Tests", "Disabled")) { }
    Check(writer.Entries.Count == before, "disabled method tracking writes no entry/exit");
    settings.EnableMethodTracking = true;
    await using (var operation = await log.TrackAsync("Tests", "Failure")) { operation.Failed(new InvalidOperationException()); }
    Check(writer.Entries.Last().Outcome == "Failed" && writer.Entries.Last().DurationMs >= 0, "failed scope records duration and outcome without another exception stack");
    using (var operation = log.Track("Tests", "Denied")) { MethodLogScope.Result(operation, new Microsoft.AspNetCore.Mvc.StatusCodeResult(403)); }
    Check(writer.Entries.Last().Outcome == "Failed", "direct HTTP rejection has failed method outcome");
    async Task EarlyReturn() { await using var operation = await log.TrackAsync("Tests", "EarlyReturn"); return; }
    await EarlyReturn();
    Check(writer.Entries.Last().EventKind == "MethodExit" && writer.Entries.Last().Outcome == "Succeeded", "early return still disposes successful method scope");
    http.HttpContext = new DefaultHttpContext { TraceIdentifier = "request-one", User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("pts_user_id", "41") }, "test")) };
    await log.WarningAsync("Tests", "Actor", "Warning");
    Check(writer.Entries.Last().UserId == 41 && writer.Entries.Last().RequestId == "request-one", "trusted current identity and request reference captured");
    http.HttpContext = null;
    using (log.BeginOperation())
    {
        await log.InformationAsync("Tests", "MaintenanceOne", "One operation");
        var reference = writer.Entries.Last().RequestId;
        await log.WarningAsync("Tests", "MaintenanceTwo", "Same operation");
        Check(reference is not null && reference == writer.Entries.Last().RequestId, "non-HTTP operation keeps one correlation reference");
    }
    await log.InformationAsync("Tests", "AfterOperation", "Operation ended");
    Check(writer.Entries.Last().RequestId is null, "non-HTTP correlation scope restores previous context");

    // LG-01: structured context and exception origin, independent of Debug tracking.
    Check(LogSafety.Text("Microsoft.Data.SqlClient.SqlException: @IsoCode") == "Microsoft.Data.SqlClient.SqlException: @IsoCode", "LG01 namespace and SQL parameter preserved");
    Check(!LogSafety.Text("eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.signature").Contains("signature") &&
        !LogSafety.Text("Server=privatehost;Database=privatecatalog;User Id=privateuser;Password=hidden").Contains("private"), "LG01 JWT and connection fields masked");
    Check(LogSafety.Parameters([], 16384) is null, "LG01 empty parameters remain null");
    using (var json = JsonDocument.Parse(LogSafety.Parameters([10, "IN", true, null, ("Id", 20), ("Id", 30),
        new { Name = "India", Password = "hidden" }, new Dictionary<string, object?> { ["Active"] = false }, ("Ids", new[] { 10, 20 })], 16384)!))
    {
        var data = json.RootElement;
        Check(data.GetProperty("Param1").GetInt32() == 10 && data.GetProperty("Param2").GetString() == "IN" &&
            data.GetProperty("Param3").GetBoolean() && data.GetProperty("Param4").ValueKind == JsonValueKind.Null, "LG01 positional types and explicit null preserved");
        Check(data.GetProperty("Id").GetInt32() == 20 && data.GetProperty("Id_2").GetInt32() == 30 &&
            data.GetProperty("Name").GetString() == "India" && !data.GetProperty("Active").GetBoolean() &&
            data.GetProperty("Ids")[1].GetInt32() == 20 && data.GetProperty("Password").GetString() == "[redacted]", "LG01 mixed context, collisions, collections and named secret redaction");
    }
    using (var json = JsonDocument.Parse(LogSafety.Parameters([("Connection", new Microsoft.Data.SqlClient.SqlConnection()),
        ("Cancellation", CancellationToken.None), ("Nested", new { Connection = new Microsoft.Data.SqlClient.SqlConnection() })], 16384)!))
        Check(json.RootElement.GetProperty("Connection").GetString() == "[excluded]" && json.RootElement.GetProperty("Cancellation").GetString() == "[excluded]" &&
            json.RootElement.GetProperty("Nested").GetProperty("Connection").GetString() == "[excluded]", "LG01 unsafe runtime objects excluded even when nested");
    using (var json = JsonDocument.Parse(LogSafety.DisplayContext("{\"Password\":\"hidden\",\"Number\":137}", 16384)!))
        Check(json.RootElement.GetProperty("Password").GetString() == "[redacted]" && json.RootElement.GetProperty("Number").GetInt32() == 137, "LG01 viewer preserves valid sanitized JSON");
    using (var tracked = log.Track("CountryRepository", "Save", ("Id", 10), true))
    {
        using var json = JsonDocument.Parse(writer.Entries.Last().OtherInfo!);
        Check(json.RootElement.GetProperty("Id").GetInt32() == 10 && json.RootElement.GetProperty("Param1").GetBoolean(), "LG01 entry parameters persisted");
        tracked.SetExitContext(("SavedId", 10));
    }
    using (var json = JsonDocument.Parse(writer.Entries.Last().OtherInfo!))
        Check(writer.Entries.Last().EventKind == "MethodExit" && json.RootElement.GetProperty("SavedId").GetInt32() == 10, "LG01 exit context persisted");
    settings.EnableMethodTracking = false;
    var countBefore = writer.Entries.Count;
    var original = new InvalidOperationException("Microsoft.Data.SqlClient.SqlException: @IsoCode");
    await using (var tracked = await log.TrackAsync("CountryRepository", "Save", ("EntryOnly", "never-copy")))
        tracked.Failed(original, ("Id", 10), ("Operation", "Update"));
    using (var outer = log.Track("CountryService", "Update")) outer.Failed(original, ("Id", 99));
    var wrapped = new InvalidOperationException("Wrapped failure", original);
    using (var outer = log.Track("CountriesController", "Patch")) outer.Failed(wrapped);
    await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => log.WriteFailureAsync("ApiExceptionHandler", "TryHandleAsync", wrapped, 500)));
    var originEvent = writer.Entries.Last();
    Check(writer.Entries.Count == countBefore + 1 && originEvent.Source == "CountryRepository.Save" && originEvent.Module == "Country" && originEvent.StatusCode == 500 && originEvent.Outcome == "Failed", "LG01 origin and dedup preserved with tracking OFF and wrapped concurrent writes");
    using (var json = JsonDocument.Parse(originEvent.OtherInfo!))
        Check(json.RootElement.GetProperty("FailureContext").GetProperty("Id").GetInt32() == 10 && !originEvent.OtherInfo!.Contains("never-copy"), "LG01 only explicit first failure context copied");
    await log.WriteFailureAsync("ApiExceptionHandler", "TryHandleAsync", new ApiProblem(422, "Correct field"), 422, "Correct field");
    Check(writer.Entries.Last().LogType == "Warning" && writer.Entries.Last().Exception is null && writer.Entries.Last().Message == "Correct field", "LG01 expected failure warning has no stack");
    settings.EnableMethodTracking = true;

    var broken = new RecordingWriter { Broken = true };
    var failing = new UtilLog(broken, fallback, http, options, identity);
    await failing.ErrorAsync("Tests", "Fallback", "Original failure", new InvalidOperationException("pwd=hidden"));
    var initialFile = Directory.GetFiles(scopedDirectory).Single();
    Check(!File.ReadAllText(initialFile).Contains("hidden"), "fallback exception text is sanitized too");
    using (var line = JsonDocument.Parse(File.ReadLines(initialFile).Single()))
    {
        Check(line.RootElement.GetProperty("fallbackCreatedUtc").GetDateTime().Year >= 2026, "fallback has actual UTC timestamp");
        Check(line.RootElement.GetProperty("applicationLog").GetProperty("Message").GetString() == "Original failure", "fallback retains original event");
    }
    var calls = broken.Calls;
    await failing.WriteEventAsync(new ApplicationLog { OtherInfo = "invalid-json" });
    Check(File.ReadLines(initialFile).Last().Contains(identity.Code) && File.ReadLines(initialFile).Last().Contains("LoggingFailure"), "preparation failure stamped with trusted identity");
    await failing.WarningAsync("Tests", "Cooldown", "Database cooldown");
    Check(broken.Calls == calls, "DB failure cooldown avoids repeated connection waits");
    var parallel = Enumerable.Range(0, 120).Select(index => index % 2 == 0
        ? Task.Run(() => fallback.Write(new ApplicationLog { Message = "sync " + index }, "test"))
        : fallback.WriteAsync(new ApplicationLog { Message = "async " + index }, "test"));
    await Task.WhenAll(parallel);
    var lines = Directory.GetFiles(scopedDirectory).SelectMany(File.ReadLines).ToArray();
    foreach (var line in lines) using (JsonDocument.Parse(line)) { }
    Check(lines.Length == 123, "mixed sync/async fallback retains all tested JSONL events");
    var blocker = Path.Combine(directory, "not-a-directory"); File.WriteAllText(blocker, "x");
    var deniedOptions = Options.Create(new UtilLogOptions { FallbackDirectory = blocker });
    var denied = new UtilLog(new RecordingWriter { Broken = true }, new FallbackFileLogWriter(new TestEnvironment(directory), deniedOptions, identity), http, deniedOptions, identity);
    await denied.ErrorAsync("Tests", "BothFailed", "Original operation remains safe");
    Check(true, "both destinations failing does not throw into business operation");
    var rolloverRoot = Path.Combine(directory, "rollover");
    var rolloverDirectory = Path.Combine(rolloverRoot, identity.Code); Directory.CreateDirectory(rolloverDirectory);
    var aged = Path.Combine(rolloverDirectory, "fallback-application-log-aged.jsonl"); File.WriteAllText(aged, "{}\n");
    File.SetLastWriteTimeUtc(aged, DateTime.UtcNow.AddDays(-10));
    File.WriteAllText(Path.Combine(rolloverDirectory, "keep.txt"), "unrelated");
    var rolloverOptions = Options.Create(new UtilLogOptions { FallbackDirectory = rolloverRoot, MaxFileBytes = 65536, MaxDirectoryBytes = 131072 });
    var rollover = new FallbackFileLogWriter(new TestEnvironment(directory), rolloverOptions, identity);
    for (var i = 0; i < 6; i++) await rollover.WriteAsync(new ApplicationLog { Message = new string('x',30000) }, "test");
    var retained = new DirectoryInfo(rolloverDirectory).GetFiles("fallback-application-log-*.jsonl");
    Check(!File.Exists(aged) && File.Exists(Path.Combine(rolloverDirectory, "keep.txt")), "retention removes aged log files only");
    Check(retained.All(f => f.Length <= 65536) && retained.Sum(f => f.Length) <= 131072, "rollover and directory budget bound diagnostic storage");

    var foreign = new FallbackFileLogWriter(new TestEnvironment(directory), rolloverOptions, otherIdentity);
    await foreign.WriteAsync(new ApplicationLog { Application = identity.Code, Message = "Other application" }, "test");
    var foreignPath = Directory.GetFiles(Path.Combine(rolloverRoot, otherIdentity.Code)).Single();
    File.SetLastWriteTimeUtc(foreignPath, DateTime.UtcNow.AddDays(-10));
    var legacyPath = Path.Combine(rolloverRoot, "fallback-application-log-legacy.jsonl");
    File.WriteAllText(legacyPath, "{}\n");
    File.SetLastWriteTimeUtc(legacyPath, DateTime.UtcNow.AddDays(-10));
    rollover.Cleanup();
    Check(File.Exists(foreignPath) && File.Exists(legacyPath), "cleanup never touches sibling application or legacy flat files");
    Check(File.ReadAllText(foreignPath).Contains(otherIdentity.Code) && !File.ReadAllText(foreignPath).Contains(identity.Code), "direct fallback writes cannot spoof code");

    var realConfig = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
    { ["ConnectionStrings:DefaultConnection"] = "Server=127.0.0.1,1;Database=NoDatabase;User Id=test;Password=not-a-secret;Encrypt=True;TrustServerCertificate=False" }).Build();
    var realOptions = Options.Create(new UtilLogOptions { FallbackDirectory = Path.Combine(directory, "sql-outage"), ConnectionTimeoutSeconds = 1, CommandTimeoutSeconds = 1 });
    var real = new UtilLog(new SqlApplicationLogWriter(realConfig, realOptions, identity), new FallbackFileLogWriter(new TestEnvironment(directory), realOptions, identity), http, realOptions, identity);
    var clock = Stopwatch.StartNew(); await real.ErrorAsync("Tests", "SqlOutage", "Real SQL connection refused");
    Check(Directory.GetFiles(Path.Combine(realOptions.Value.FallbackDirectory, identity.Code)).Length == 1 && clock.Elapsed < TimeSpan.FromSeconds(8), "actual SQL connection outage uses bounded file fallback");

    // Real HTTP pipeline with real logger/handler and isolated recording DB writer.
    var builder = WebApplication.CreateBuilder(Array.Empty<string>());
    builder.Logging.AddFilter("Microsoft.AspNetCore.Diagnostics.ExceptionHandlerMiddleware", LogLevel.None);
    builder.WebHost.UseUrls("http://127.0.0.1:0");
    builder.Services.AddHttpContextAccessor();
    builder.Services.Configure<UtilLogOptions>(_ => { });
    var apiWriter = new RecordingWriter();
    builder.Services.AddSingleton(identity);
    builder.Services.AddSingleton<IApplicationLogWriter>(apiWriter);
    builder.Services.AddSingleton<IFallbackFileLogWriter>(fallback);
    builder.Services.AddSingleton<IUtilLog, UtilLog>();
    builder.Services.AddExceptionHandler<ApiExceptionHandler>();
    builder.Services.AddProblemDetails();
    await using var app = builder.Build();
    app.UseMiddleware<ApiRequestLoggingMiddleware>(); app.UseExceptionHandler();
    app.Use((context,next) =>
    {
        if (int.TryParse(context.Request.Headers["X-Test-User"], out var testUser))
            context.User = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("pts_user_id", testUser.ToString()) }, "test"));
        return next(context);
    });
    app.MapGet("/api/tests/unexpected", async (IUtilLog requestLog) =>
    {
        await using var outer = await requestLog.TrackAsync("CountriesController", "Patch");
        await using var inner = await requestLog.TrackAsync("CountryRepository", "Save", ("EntryOnly", "not retained"));
        try { throw new InvalidOperationException("password=hidden internal path"); }
        catch (Exception exception)
        {
            inner.Failed(exception, ("Id", 10));
            outer.Failed(exception);
            throw;
        }
    });
    app.MapGet("/api/grids/tests/validation", (Func<IResult>)(() => throw new ApiProblem(422, "Correct the field.", new { name = "Required" }, "VALIDATION_FAILED")));
    app.MapGet("/api/tests/timeout", (Func<IResult>)(() => throw new OperationCanceledException()));
    app.MapGet("/api/tests/direct", () => Results.StatusCode(403));
    app.MapGet("/api/tests/status/{code:int}", (int code) => Results.StatusCode(code));
    app.MapGet("/api/tests/identity", () => Results.Ok());
    app.MapGet("/api/tests/stream", async (HttpContext context) =>
    {
        await context.Response.WriteAsync("partial"); await context.Response.Body.FlushAsync();
        throw new InvalidOperationException("stream failed");
    });
    await app.StartAsync();
    using var client = new HttpClient { BaseAddress = new Uri(app.Urls.Single()) };
    var response = await client.GetAsync("/api/tests/unexpected");
    var body = await response.Content.ReadAsStringAsync();
    Check(response.StatusCode == HttpStatusCode.InternalServerError && !body.Contains("hidden") && !body.Contains("internal path"), "HTTP exception returns safe 500 JSON");
    using (var json = JsonDocument.Parse(body)) Check(response.Headers.GetValues("X-Request-ID").Single() == json.RootElement.GetProperty("traceId").GetString(), "HTTP reference header matches body");
    var grid = await client.GetAsync("/api/grids/tests/validation");
    using (var json = JsonDocument.Parse(await grid.Content.ReadAsStringAsync())) Check((int)grid.StatusCode == 422 && json.RootElement.TryGetProperty("Code", out _) && json.RootElement.TryGetProperty("Message", out _), "GridId exact casing and existing 422 retained");
    var timeoutResponse = await client.GetAsync("/api/tests/timeout");
    Check(timeoutResponse.StatusCode == HttpStatusCode.ServiceUnavailable, "non-request cancellation classified as unavailable, not caller abort");
    var direct = await client.GetAsync("/api/tests/direct");
    Check(direct.StatusCode == HttpStatusCode.Forbidden && direct.Headers.Contains("X-Request-ID"), "status-only response carries reference");
    foreach (var code in new[] {400,401,404,409,429})
    {
        var statusResponse = await client.GetAsync("/api/tests/status/" + code);
        Check((int)statusResponse.StatusCode == code && statusResponse.Headers.Contains("X-Request-ID"), "direct status and reference " + code);
    }
    var identities = await Task.WhenAll(Enumerable.Range(1,10).Select(async user =>
    {
        using var request = new HttpRequestMessage(HttpMethod.Get,"/api/tests/identity"); request.Headers.Add("X-Test-User", user.ToString());
        using var identityResponse = await client.SendAsync(request);
        return (User:user, Reference:identityResponse.Headers.GetValues("X-Request-ID").Single());
    }));
    var interrupted = false;
    try { using var streamResponse = await client.GetAsync("/api/tests/stream"); await streamResponse.Content.ReadAsStringAsync(); }
    catch (HttpRequestException) { interrupted = true; }
    Check(interrupted, "failed partial response is aborted instead of rewritten as successful JSON");
    var cancelledContext = new DefaultHttpContext { RequestAborted = new CancellationToken(true) };
    cancelledContext.Response.Body = new MemoryStream();
    Check(await new ApiExceptionHandler(log).TryHandleAsync(cancelledContext, new OperationCanceledException(), CancellationToken.None)
        && cancelledContext.Response.StatusCode == 499 && cancelledContext.Response.Body.Length == 0,
        "confirmed caller cancellation does not attempt a JSON response");
    await app.StopAsync();
    Check(identities.All(item => apiWriter.Entries.Any(entry => entry.RequestId == item.Reference && entry.UserId == item.User)), "parallel HTTP requests retain isolated actor/reference context");
    var referenceId = response.Headers.GetValues("X-Request-ID").Single();
    var related = apiWriter.Entries.Where(e => e.RequestId == referenceId).ToArray();
    Check(related.Length == 2 && related.Any(e => e.EventKind == "Exception" && e.Source == "CountryRepository.Save" && e.Module == "Country" && e.StatusCode == 500 && e.HttpMethod == "GET") &&
        related.All(e => e.Route?.TrimStart('/') == "api/tests/unexpected"), "LG01 HTTP origin and original route survive exception pipeline");
    Check(apiWriter.Entries.Any(e => e.EventKind == "Exception" && e.LogType == "Warning" && e.StatusCode == 422 && e.Exception is null), "LG01 HTTP validation warning without stack");
    Check(apiWriter.Entries.Count(e => e.Exception is not null) == 3, "one full exception event per unexpected/timeout/stream request");
    Check(apiWriter.Entries.Count(e => e.EventKind == "ApiRequest") == 20, "one API summary per included HTTP request");
    Check(apiWriter.Entries.Where(e => e.EventKind == "ApiRequest").All(e => e.DurationMs >= 0), "API summaries contain elapsed duration");
    Console.WriteLine($"PASS: {checks} logging checks completed. No live SQL schema/data was used.");
}
finally { Directory.Delete(directory, true); }

sealed class RecordingWriter : IApplicationLogWriter
{
    public readonly ConcurrentQueue<ApplicationLog> Entries = new();
    public bool Broken; public int Calls;
    public void Write(ApplicationLog entry) { Interlocked.Increment(ref Calls); if (Broken) throw new IOException("database unavailable"); Entries.Enqueue(entry); }
    public Task WriteAsync(ApplicationLog entry) { Write(entry); return Task.CompletedTask; }
}
sealed class Node { public Node? Next { get; set; } }
sealed class ThrowingContext { public string Value => throw new InvalidOperationException(); }
sealed class TestEnvironment(string directory) : IHostEnvironment
{
    public string EnvironmentName { get; set; } = "Tests";
    public string ApplicationName { get; set; } = "Logging.Smoke";
    public string ContentRootPath { get; set; } = directory;
    public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
}
