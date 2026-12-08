using CodeGenerator.Api.Repositories;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CodeGenerator.Api.Services;

public sealed class DesignerSchemaPrerequisiteFilter : IExceptionFilter
{
    public void OnException(ExceptionContext context)
    {
        if (context.Exception is not DesignerSchemaPrerequisiteException error) return;
        context.Result = new ObjectResult(new {
            code = "DESIGNER_SCHEMA_PREREQUISITE", message = error.Message, missingCapabilities = error.MissingCapabilities
        }) { StatusCode = StatusCodes.Status409Conflict };
        context.ExceptionHandled = true;
    }
}
