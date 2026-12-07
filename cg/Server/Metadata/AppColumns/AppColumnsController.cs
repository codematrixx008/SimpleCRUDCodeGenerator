using CodeGenerator.Api.Models;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/appColumns")]
[Produces("application/json")]
public sealed class AppColumnsController(AppColumnsRepository repository, MetadataWriteRepository writer) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<AppColumn>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AppColumn>>> GetAll(CancellationToken cancellationToken)
    {
        return Ok(await repository.GetAllAsync(cancellationToken));
    }

    [HttpGet("{columnId:int}")]
    [ProducesResponseType(typeof(AppColumn), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AppColumn>> GetById(int columnId, CancellationToken cancellationToken)
    {
        var column = await repository.GetByIdAsync(columnId, cancellationToken);
        return column is null ? NotFound() : Ok(column);
    }

    [HttpGet("{columnId:int}/validations")]
    [ProducesResponseType(typeof(ColumnValidationSettings), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<ColumnValidationSettings>> GetValidations(int columnId, CancellationToken cancellationToken)
    {
        var column = await repository.GetByIdAsync(columnId, cancellationToken);
        return column is null ? NotFound() : Ok(new ColumnValidationSettings(column.TableId, column.ColumnId, column.ValidationSettingsJson));
    }

    [HttpPost]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<ActionResult<AppColumn>> Create(AppColumn column, CancellationToken cancellationToken)
    {
        var result = await writer.SaveColumnsAsync(column.TableId, [new(null, column)], cancellationToken);
        return CreatedAtAction(nameof(GetById), new { columnId = column.ColumnId }, result[0]);
    }

    [HttpPut("{columnId:int}")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<ActionResult<AppColumn>> Update(int columnId, MetadataChange<AppColumn> request, CancellationToken cancellationToken)
    {
        if (request.Value is null || request.Value.ColumnId != columnId || request.Original is null)
        {
            return BadRequest();
        }

        var result = await writer.SaveColumnsAsync(request.Value.TableId, [request], cancellationToken);
        return Ok(result[0]);
    }
}
