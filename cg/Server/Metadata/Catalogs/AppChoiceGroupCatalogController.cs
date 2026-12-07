using CodeGenerator.Api.Repositories;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/metadata/choice-groups")]
public sealed class AppChoiceGroupCatalogController(AppChoiceGroupCatalogReader reader) : ControllerBase
{
    [HttpGet]
    public async Task<AppChoiceGroupCatalogEntry[]> Get(CancellationToken ct) => await reader.ReadAsync(ct);
}
