using CodeGenerator.Api.Models;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/appTables")]
[Produces("application/json")]
public sealed class AppTablesController(
    AppTablesRepository tablesRepository,
    AppColumnsRepository columnsRepository,
    MetadataWriteRepository writer) : ControllerBase
{
    [HttpGet]
    [ProducesResponseType(typeof(IReadOnlyList<AppTable>), StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<AppTable>>> GetAll(CancellationToken cancellationToken)
    {
        return Ok(await tablesRepository.GetAllAsync(cancellationToken));
    }

    [HttpGet("{tableId:int}")]
    [ProducesResponseType(typeof(AppTable), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<AppTable>> GetById(int tableId, CancellationToken cancellationToken)
    {
        var table = await tablesRepository.GetByIdAsync(tableId, cancellationToken);
        return table is null ? NotFound() : Ok(table);
    }

    [HttpGet("{tableId:int}/columns")]
    [ProducesResponseType(typeof(IReadOnlyList<AppColumn>), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<IReadOnlyList<AppColumn>>> GetColumns(
        int tableId, CancellationToken cancellationToken)
    {
        if (await tablesRepository.GetByIdAsync(tableId, cancellationToken) is null)
        {
            return NotFound();
        }

        return Ok(await columnsRepository.GetByTableIdAsync(tableId, cancellationToken));
    }

    [HttpPost]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<ActionResult<AppTable>> Create(RegisterTableRequest request, CancellationToken cancellationToken)
    {
        if (request.Table is null || request.PrimaryColumn is null)
        {
            return BadRequest();
        }

        var result = await writer.RegisterTableAsync(request, cancellationToken);
        return CreatedAtAction(nameof(GetById), new { tableId = result.TableId }, result);
    }

    [HttpPut("{tableId:int}")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<ActionResult<AppTable>> Update(int tableId, MetadataChange<AppTable> request, CancellationToken cancellationToken)
    {
        if (request.Value is null || request.Original is null)
        {
            return BadRequest();
        }

        return Ok(await writer.UpdateTableAsync(tableId, request, cancellationToken));
    }

    [HttpPut("{tableId:int}/columns")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<ActionResult<IReadOnlyList<AppColumn>>> SaveColumns(int tableId, MetadataChange<AppColumn>[] changes, CancellationToken cancellationToken)
    {
        if (changes.Any(change => change is null || change.Value is null))
        {
            return BadRequest();
        }

        return Ok(await writer.SaveColumnsAsync(tableId, changes, cancellationToken));
    }
}
