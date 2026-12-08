using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Addresses;
[ApiController]
[Route("api/addresses")]
public sealed class AddressesController(IAddressService service, EntityOwnerAccess owners, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<object> List([FromQuery] RelatedListQuery query, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressesController), nameof(List));
        try
        {
            await RequireListOwner(query.EntityTypeId, query.EntityId, ct);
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressesController), nameof(Distinct));
        try
        {
            await RequireListOwner(query.EntityTypeId, query.EntityId, ct);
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressesController), nameof(Export));
        try
        {
            await RequireListOwner(query.EntityTypeId, query.EntityId, ct);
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressesController), nameof(Get));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, await ScopedRecord(id, ct) is { } address ? Ok(address) : Missing());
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressesController), nameof(Create));
        try
        {
            var scope = await ScopedOwner(ct);
            var command = AddressHttpRequestReader.Create(body);
            if (scope is { } key && (command.EntityTypeId != key.EntityTypeId || command.EntityId != key.EntityId))
                throw new ApiProblem(404, "Record is outside this owner.");
            try { await owners.RequireAddress(User, command.EntityTypeId, command.EntityId, ct); }
            catch (ApiProblem problem) when (problem.Status is 400 or 404)
            {
                throw new ApiProblem(422, "Choose a valid registered Address owner.",
                    new Dictionary<string, string> { ["entityId"] = "Choose a valid registered Address owner." });
            }
            var address = await service.CreateAsync(command, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, CreatedAtAction(nameof(Get), new
            {
                id = address.AddressId
            }, address));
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressesController), nameof(Patch));
        try
        {
            if (await ScopedRecord(id, ct) is null)
                return MethodLogScope.Result<IActionResult>(_methodLog, Missing());
            // Preserve related-engine precedence: invalid id fails before PATCH parsing
            // after any scoped-owner missing-record check above.
            AddressRecordSchema.Definition.RequireId(id);
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.PatchAsync(id, AddressHttpRequestReader.Patch(body), ct) is { } address ? Ok(address) : Missing());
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AddressesController), nameof(Delete));
        try
        {
            if (await ScopedRecord(id, ct) is null)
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

    private async Task RequireListOwner(int? entityTypeId, string? entityId, CancellationToken ct)
    {
        EntityOwnerAccess.RequireDirectory(User);
        if (entityTypeId.HasValue != (entityId is not null))
            throw new ApiProblem(400, "Specify both Address owner keys.");
        var scope = await ScopedOwner(ct);
        if (scope is { } key && (entityTypeId != key.EntityTypeId || entityId != key.EntityId))
            throw new ApiProblem(400, "Address query scope must match the owner headers.");
        if (entityTypeId is int typeId) await owners.RequireAddress(User, typeId, entityId, ct);
    }

    private async Task<(int EntityTypeId, string EntityId)?> ScopedOwner(CancellationToken ct)
    {
        var hasType = Request.Headers.TryGetValue("X-PTS-Owner-Type", out var type);
        var hasId = Request.Headers.TryGetValue("X-PTS-Owner-Id", out var id);
        var legacy = Request.Headers.TryGetValue("X-PTS-Employee-Owner", out var employee);
        if (!hasType && !hasId && !legacy) return null;
        if (legacy && !hasType && !hasId && employee.Count == 1 && int.TryParse(employee[0], out var employeeId) && employeeId > 0)
            return (await owners.EmployeeTypeId(ct), employeeId.ToString(System.Globalization.CultureInfo.InvariantCulture));
        if (legacy || !hasType || !hasId || type.Count != 1 || id.Count != 1 || !int.TryParse(type[0], out var typeId) || typeId <= 0)
            throw new ApiProblem(400, "Invalid Address owner scope.");
        var key = Uri.UnescapeDataString(id[0] ?? string.Empty);
        if (!EntityOwnerAccess.ValidKey(key)) throw new ApiProblem(400, "Invalid Address owner scope.");
        return (typeId, key);
    }

    private async Task<AddressDto?> ScopedRecord(int id, CancellationToken ct)
    {
        EntityOwnerAccess.RequireDirectory(User);
        var scope = await ScopedOwner(ct);
        var record = await service.GetAsync(id, ct);
        if (record is null || (scope is { } key && (record.EntityTypeId != key.EntityTypeId || record.EntityId != key.EntityId))) return null;
        await owners.RequireAddress(User, record.EntityTypeId, record.EntityId, ct);
        return record;
    }

    private NotFoundObjectResult Missing() => NotFound(new { error = "Address not found" });
}
