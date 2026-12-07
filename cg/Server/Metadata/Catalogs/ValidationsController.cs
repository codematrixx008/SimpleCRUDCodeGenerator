using CodeGenerator.Api.Models;
using CodeGenerator.Api.Services;
using Microsoft.AspNetCore.Mvc;

namespace CodeGenerator.Api.Controllers;

[ApiController]
[Route("api/validations")]
[Produces("application/json")]
public sealed class ValidationsController : ControllerBase
{
    [HttpGet("catalog")]
    [ProducesResponseType(typeof(ValidationCatalog), StatusCodes.Status200OK)]
    public ActionResult<ValidationCatalog> GetCatalog()
    {
        return Ok(ValidationRules.Catalog);
    }
}
