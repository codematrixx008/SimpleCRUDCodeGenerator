using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.PhoneNumbers;
[ApiController]
[Route("api/phones")]
public sealed class PhoneNumbersController(IPhoneService service, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<object> List([FromQuery] RelatedListQuery query, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneNumbersController), nameof(List));
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (service.ListAsync(query, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("distinct")]
    public async Task<object> Distinct([FromQuery] RelatedListQuery query, [FromQuery] string columnId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneNumbersController), nameof(Distinct));
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (service.DistinctAsync(query, columnId, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost("export")]
    public async Task<object> Export([FromBody] RelatedExportRequest query, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneNumbersController), nameof(Export));
        try
        {
            return MethodLogScope.Result<object>(_methodLog, await (service.ExportAsync(query, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Get(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneNumbersController), nameof(Get));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, await ScopedRecord(id, ct) is { } phone ? Ok(phone) : Missing());
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPost]
    public async Task<IActionResult> Create([FromBody] JsonElement body, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneNumbersController), nameof(Create));
        try
        {
            var owner = ScopedOwner();
            if (owner is int employee && (body.ValueKind != JsonValueKind.Object || !body.TryGetProperty("employeeId", out var supplied) || supplied.ToString() != employee.ToString()))
                throw new ApiProblem(404, "Record is outside this Employee.");
            var phone = await service.CreateAsync(PhoneHttpRequestReader.Create(body), ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, CreatedAtAction(nameof(Get), new
            {
                id = phone.PhoneId
            }, phone));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPatch("{id:int}")]
    public async Task<IActionResult> Patch(int id, [FromBody] JsonElement body, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneNumbersController), nameof(Patch));
        try
        {
            if (ScopedOwner().HasValue && await ScopedRecord(id, ct) is null)
                return MethodLogScope.Result<IActionResult>(_methodLog, Missing());
            // Preserve related-engine precedence: invalid id fails before PATCH parsing
            // after any scoped-owner missing-record check above.
            PhoneRecordSchema.Definition.RequireId(id);
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.PatchAsync(id, PhoneHttpRequestReader.Patch(body), ct) is { } phone ? Ok(phone) : Missing());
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(PhoneNumbersController), nameof(Delete));
        try
        {
            if (ScopedOwner().HasValue && await ScopedRecord(id, ct) is null)
                return MethodLogScope.Result<IActionResult>(_methodLog, Missing());
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.DeleteAsync(id, ct) ? Ok(new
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

    private int? ScopedOwner()
    {
        if (!Request.Headers.TryGetValue("X-PTS-Employee-Owner", out var supplied))
            return null;
        if (supplied.Count != 1 || !int.TryParse(supplied[0], out var owner) || owner <= 0)
            throw new ApiProblem(400, "Invalid Employee scope.");
        return owner;
    }

    private async Task<PhoneDto?> ScopedRecord(int id, CancellationToken ct)
    {
        var owner = ScopedOwner();
        var record = await service.GetAsync(id, ct);
        return record is not null && owner.HasValue && record.EmployeeId != owner ? null : record;
    }

    private NotFoundObjectResult Missing() => NotFound(new { error = "Phone not found" });
}
