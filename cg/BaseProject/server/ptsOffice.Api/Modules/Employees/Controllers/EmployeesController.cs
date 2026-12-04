using System.Globalization;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Infrastructure.UserContext;

namespace ptsOffice.Api.Modules.Employees;
[ApiController]
[Route("api/employees")]
public sealed class EmployeesController(IEmployeeService service, AccountActivationService activation, ILogger<EmployeesController> logger, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeesController), nameof(Get));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.GetAsync(id, ct) is { } employee ? Ok(employee) : Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    /// <summary>Lightweight employee summary shared by Employee and Phone grids.</summary>
    [HttpGet("/api/record-previews/employees/{id}")]
    [ProducesResponseType(typeof(RecordPreviewDocument), 200)]
    [ProducesResponseType(typeof(RecordPreviewProblem), 400)]
    [ProducesResponseType(typeof(RecordPreviewProblem), 404)]
    public async Task<IActionResult> Preview(string id, CancellationToken ct)
    {
        await using var log = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeesController), nameof(Preview));
        try
        {
            if (!int.TryParse(id, NumberStyles.None, CultureInfo.InvariantCulture, out var employeeId) ||
                employeeId <= 0 || employeeId.ToString(CultureInfo.InvariantCulture) != id ||
                Request.Query["view"].FirstOrDefault() != "employee-summary")
                return MethodLogScope.Result<IActionResult>(log, PreviewProblem(400, "Invalid preview request", "BAD_PREVIEW"));
            if (Request.Query.Any(pair => pair.Key != "view" || pair.Value.Count != 1))
                return MethodLogScope.Result<IActionResult>(log, PreviewProblem(400, "Invalid query parameters", "BAD_QUERY"));

            var row = await service.GetPreviewAsync(employeeId, ct);
            if (row is null)
                return MethodLogScope.Result<IActionResult>(log, PreviewProblem(404, "Preview not found", "NOT_FOUND"));
            var document = new RecordPreviewDocument(1, "employees", id, "employee-summary", row.Name,
                "Employee", "live", [new("basic", "fields", "Employee Details",
                    [new("company", "Employee Code", row.Company ?? ""), new("advisor", "Email", row.Advisor ?? "")])]);
            return MethodLogScope.Result<IActionResult>(log, PreviewResponse(200, document));
        }
        catch (Exception exception)
        {
            log?.Failed(exception);
            throw;
        }
    }

    private static readonly JsonSerializerOptions PreviewJsonOptions = new(JsonSerializerDefaults.Web);

    private JsonResult PreviewResponse(int status, object value, bool problem = false)
    {
        Response.Headers["Cache-Control"] = "private, no-store";
        return new JsonResult(value, PreviewJsonOptions)
        {
            StatusCode = status,
            ContentType = problem ? "application/problem+json" : "application/json"
        };
    }

    private JsonResult PreviewProblem(int status, string title, string code) =>
        PreviewResponse(status, new RecordPreviewProblem(status, title, title, code, HttpContext.TraceIdentifier), true);

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] JsonElement input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeesController), nameof(Create));
        try
        {
            var actorId = ActiveUserId();
            var command = EmployeeHttpRequestReader.Create(input);
            var saved = await service.CreateAsync(command, actorId, ct);
            if (saved!.IsActive)
            {
                try
                {
                    if (await HttpContext.RequestServices.GetRequiredService<EmployeeAccountLink>().FindUserIdAsync(saved.EmployeeId, ct) is int userId)
                        await activation.SendForUser(userId, ct);
                }
                catch (Exception ex) when (ex is not OperationCanceledException)
                {
                    if (appLog is not null)
                        await appLog.WarningAsync(nameof(EmployeesController), nameof(Create), "Activation must be resent after a committed Employee Save.", ESeverity.Medium, new
                        {
                            saved.EmployeeId,
                            errorType = ex.GetType().Name
                        });
                    logger.LogWarning("Activation must be resent for Employee {EmployeeId}. Error type: {ErrorType}.", saved.EmployeeId, ex.GetType().Name);
                }
            }

            return MethodLogScope.Result<IActionResult>(_methodLog, CreatedAtAction(nameof(Get), new
            {
                id = saved!.EmployeeId
            }, saved));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPatch("{id:int}")]
    public async Task<IActionResult> Patch(int id, [FromBody] JsonElement input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeesController), nameof(Patch));
        try
        {
            var actorId = ActiveUserId();
            var command = EmployeeHttpRequestReader.Patch(input);
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.PatchAsync(id, command, actorId, ct) is { } employee ? Ok(employee) : Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeesController), nameof(Delete));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.DeleteAsync(id, ActiveUserId(), ct) ? Ok(new
            {
                ok = true
            }) : Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private int ActiveUserId() => LocalizedAccount.UserId(User);
    private NotFoundObjectResult Missing() => NotFound(new { error = "Employee not found", code = "NOT_FOUND" });
}
