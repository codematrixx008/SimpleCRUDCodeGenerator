using CodeGenerator.Api.Designer.Metadata;
using System.Data;
using Microsoft.Data.SqlClient;
using System.Text.Json;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.Services.Designer;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/designer")]
public sealed class DesignerController(DesignerReadRepository reader, DesignerService service,
    DesignerSchemaValidator validator, CodeGenerator.Api.Data.DbConnectionFactory factory) : ControllerBase
{
    // The wire contract matches SQL-style Pascal-case names, independent of other APIs.
    private static readonly JsonSerializerOptions ContractOptions = new() { PropertyNamingPolicy = null };

    [HttpGet("schema-compatibility")]
    public async Task<IActionResult> SchemaCompatibility(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        return Ok(await DesignerSchemaPrerequisites.InspectAsync(connection, null, cancellationToken));
    }

    [HttpGet("crud-modules")]
    public async Task<IActionResult> CrudModules(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        var modules = await CrudModuleMetadataRepository.ListAsync(connection, null, cancellationToken);
        return new JsonResult(modules.Where(m => m.IsActive).Select(m => new { m.CrudModuleID, m.TableID, m.ModuleKey, m.GeneratedSymbol, m.IsDefault }), ContractOptions);
    }

    [HttpGet("crud-modules/capability")]
    public async Task<IActionResult> CrudModuleCapability(CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        return new JsonResult(new { Installed = await CrudModuleMetadataRepository.IsInstalledAsync(connection, null, cancellationToken) }, ContractOptions);
    }

    [HttpPost("crud-modules")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<IActionResult> CreateCrudModule(CreateCrudModuleRequest request, CancellationToken cancellationToken)
    {
        await using var connection = factory.CreateConnection();
        await connection.OpenAsync(cancellationToken);
        await using var transaction = (SqlTransaction)await connection.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        await MetadataTransactionLock.AcquireAsync(connection, transaction, cancellationToken);
        await DesignerSchemaPrerequisites.RequireAsync(connection, transaction, cancellationToken);
        var module = await CrudModuleMetadataRepository.CreateAsync(connection, transaction, request, cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new JsonResult(new { module.CrudModuleID, module.TableID, module.ModuleKey, module.GeneratedSymbol, module.IsDefault }, ContractOptions) { StatusCode = 201 };
    }

    [HttpGet("pages")]
    public async Task<IActionResult> Pages(CancellationToken cancellationToken) =>
        new JsonResult(await reader.ListAsync(cancellationToken), ContractOptions);

    [HttpGet("designs")]
    public async Task<IActionResult> Designs(CancellationToken cancellationToken) =>
        new JsonResult(await reader.ListDesignsAsync(cancellationToken), ContractOptions);

    [HttpGet("pages/{pageId:int}")]
    public async Task<IActionResult> Page(int pageId, CancellationToken cancellationToken)
    {
        var document = await reader.LoadAsync(pageId, cancellationToken);
        return document is null ? NotFound() : new JsonResult(document, ContractOptions);
    }

    [HttpGet("entity-types")]
    public async Task<IActionResult> EntityTypes(CancellationToken cancellationToken) =>
        new JsonResult(await reader.ListEntityTypesAsync(cancellationToken), ContractOptions);

    [HttpGet("grids")]
    public async Task<IActionResult> Grids(CancellationToken cancellationToken) =>
        new JsonResult(await reader.ListGridsAsync(cancellationToken), ContractOptions);

    [HttpGet("grid-relations")]
    public async Task<IActionResult> GridRelations(CancellationToken cancellationToken) =>
        new JsonResult(await reader.ListGridRelationsAsync(cancellationToken), ContractOptions);

    [HttpGet("grids/{gridId:int}")]
    public async Task<IActionResult> Grid(int gridId, CancellationToken cancellationToken)
    {
        var grid = await reader.LoadGridAsync(gridId, cancellationToken);
        return grid is null ? NotFound() : new JsonResult(grid, ContractOptions);
    }

    [HttpPost("validate")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public IActionResult Validate(DesignerDocument document)
    {
        validator.Validate(document);
        return Ok(new { valid = true });
    }

    [HttpPost("final-save")]
    [ServiceFilter(typeof(MetadataWriteFilter))]
    public async Task<IActionResult> FinalSave(DesignerDocument document, CancellationToken cancellationToken) =>
        new JsonResult(await service.SaveAsync(document, cancellationToken), ContractOptions);
}
