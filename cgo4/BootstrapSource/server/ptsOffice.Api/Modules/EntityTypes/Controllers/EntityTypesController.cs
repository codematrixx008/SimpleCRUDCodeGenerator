using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.EntityTypes;
[ApiController]
[Route("api/entity-types")]
public sealed class EntityTypesController(IEntityTypeService service, EntityOwnerAccess owners, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<IReadOnlyList<EntityTypeDto>> List([FromQuery] bool activeOnly, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EntityTypesController), nameof(List));
        try
        {
            return MethodLogScope.Result<IReadOnlyList<EntityTypeDto>>(_methodLog, await (service.ListAsync(activeOnly, ct)));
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
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EntityTypesController), nameof(Get));
        try
        {
            return MethodLogScope.Result<IActionResult>(_methodLog, await service.GetAsync(id, ct) is { } type ? Ok(type) : NotFound(new
            {
                error = "Entity type not found"
            }));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("{id:int}/owners")]
    public async Task<IActionResult> Owners(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EntityTypesController), nameof(Owners));
        try
        {
            var type = await service.GetAsync(id, ct);
            if (type is null)
                return MethodLogScope.Result<IActionResult>(_methodLog, NotFound(new
                {
                    error = "Entity type not found"
                }));
            if (!type.IsActive)
                throw new ApiProblem(422, "No active owner resolver for this entity type");
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(await owners.Options(User, id, ct)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }
}
