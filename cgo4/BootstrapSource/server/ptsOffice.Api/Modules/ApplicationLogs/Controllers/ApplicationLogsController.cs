using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Services.Logging;

namespace ptsOffice.Api.Modules.ApplicationLogs;

[ApiController]
[Authorize(AuthenticationSchemes = AuthSession.Scheme)]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
[Route("api/application-logs")]
public sealed class ApplicationLogsController(ApplicationLogsAccess access, ApplicationLogContexts contexts,
    IApplicationLogService service, ApplicationIdentity identity, IUtilLog log) : ControllerBase
{
    private string Application => identity.Code;

    [HttpGet("access")]
    public object Access()
    {
        using var trace = log.Track(nameof(ApplicationLogsController), nameof(Access));
        return new
        {
            allowed = access.CanView(User)
        };
    }

    [HttpGet("context")]
    public async Task<object> Context([FromQuery] ApplicationLogQuery query, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogsController), nameof(Context));
        try
        {
            var userId = access.Require(User);
            foreach (var key in new[] { "FromUtc", "ToUtc" })
                if (Request.Query.TryGetValue(key, out var value) &&
                    (value.Count != 1 || !Regex.IsMatch(value.ToString(), @"(Z|[+-]\d{2}:\d{2})$", RegexOptions.IgnoreCase)))
                    throw new ApiProblem(400, "Log dates require an explicit UTC or timezone offset.");
            var until = query.ToUtc?.UtcDateTime ?? DateTime.UtcNow;
            var from = query.FromUtc?.UtcDateTime ?? until.AddHours(-24);
            if (from >= until || until - from > TimeSpan.FromDays(31))
                throw new ApiProblem(400, "Choose a valid date range of at most 31 days.");
            if (query.UserId is <= 0 || query.StatusCode is < 100 or > 599)
                throw new ApiProblem(400, "Invalid account ID or HTTP status.");
            if (query.LogType is { Length: > 0 } && !new[] { "Debug", "Information", "Warning", "Error", "Critical" }.Contains(query.LogType))
                throw new ApiProblem(400, "Invalid log level.");
            if (new[] { query.Module, query.Source, query.EventKind }.Any(x => x?.Length > 128) || query.Search?.Length > 200 || query.EventKind?.Length > 32)
                throw new ApiProblem(400, "Log filter text is too long.");
            var scope = new ApplicationLogScope
            {
                UserId = userId,
                Application = Application,
                FromUtc = from,
                ToUtc = until,
                HighWatermark = await service.HighWatermark(Application, ct),
                ExpiresUtc = DateTime.UtcNow.AddHours(4),
                Module = Blank(query.Module),
                Source = Blank(query.Source),
                Search = Blank(query.Search),
                LogType = Blank(query.LogType),
                EventKind = Blank(query.EventKind),
                FilterUserId = query.UserId,
                StatusCode = query.StatusCode
            };
            return new
            {
                token = contexts.Protect(scope),
                fromUtc = Utc(from),
                toUtc = Utc(until),
                highWatermark = scope.HighWatermark.ToString(CultureInfo.InvariantCulture),
                expiresUtc = Utc(scope.ExpiresUtc)
            };
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    [HttpGet("summary")]
    public async Task<object> Summary([FromQuery] string token, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogsController), nameof(Summary));
        try
        {
            return await service.Summary(contexts.Read(token, User, "list"), ct);
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    [HttpGet("{id:long}/reference")]
    public async Task<object> Reference(long id, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogsController), nameof(Reference));
        try
        {
            access.Require(User);
            if (id <= 0)
                throw new ApiProblem(400, "Invalid log ID.");
            return new
            {
                id = await service.Reference(id, Application, ct)
            };
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    [HttpGet("{id:long}")]
    public async Task<object> Detail(long id, CancellationToken ct)
    {
        await using var trace = await log.TrackAsync(nameof(ApplicationLogsController), nameof(Detail));
        try
        {
            var userId = access.Require(User);
            if (id <= 0)
                throw new ApiProblem(400, "Invalid log ID.");
            var selected = await service.Detail(id, Application, ct);
            var related = await service.Related(selected, ct);
            var timeline = string.IsNullOrEmpty(selected.RequestId) ? null : contexts.Protect(new ApplicationLogScope
            {
                UserId = userId,
                Application = Application,
                Kind = "timeline",
                SelectedId = id,
                HighWatermark = await service.HighWatermark(Application, ct),
                ExpiresUtc = DateTime.UtcNow.AddHours(4)
            });
            return new
            {
                log = ToDto(selected),
                relatedApiRequest = related.Row is null ? null : ToDto(related.Row),
                relatedRequestCount = related.Count,
                timelineToken = timeline,
                partialTimeline = true,
                frontendReport = selected.EventKind == "FrontendError"
            };
        }
        catch (Exception ex) { trace.Failed(ex); throw; }
    }

    private static string? Blank(string? value) => string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    private static string Utc(DateTime value) => DateTime.SpecifyKind(value, DateTimeKind.Utc).ToString("O", CultureInfo.InvariantCulture);
    private static object ToDto(ApplicationLogDetailRow row) => new
    {
        id = row.ApplicationLogId.ToString(CultureInfo.InvariantCulture),
        row.EventId,
        createdUtc = Utc(row.CreatedUtc),
        row.Application,
        row.EventKind,
        row.LogType,
        row.Severity,
        row.Source,
        row.RequestId,
        row.UserId,
        row.Module,
        message = LogSafety.Text(row.Message, 4000),
        exception = row.Exception is null ? null : LogSafety.Text(row.Exception, 65536),
        otherInfo = LogSafety.DisplayContext(row.OtherInfo, 65536),
        row.ExceptionTruncated,
        row.ContextTruncated,
        row.DurationMs,
        row.Outcome,
        row.HttpMethod,
        row.Route,
        row.StatusCode
    };
}
