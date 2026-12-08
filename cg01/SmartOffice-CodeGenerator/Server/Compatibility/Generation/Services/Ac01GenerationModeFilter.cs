using CodeGenerator.Api.Models.Generation;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Keep frozen historical templates out of current AC01 HTTP output.</summary>
public sealed class Ac01GenerationModeFilter(ProjectGenerationService projects) : IAsyncActionFilter
{
    public async Task OnActionExecutionAsync(ActionExecutingContext context, ActionExecutionDelegate next)
    {
        var route = context.HttpContext.Request.Path.Value ?? "";
        var historical = route.Contains("/dec01-department-", StringComparison.OrdinalIgnoreCase) ||
            route.Contains("/design-component/", StringComparison.OrdinalIgnoreCase) || route.Contains("/design-schema/", StringComparison.OrdinalIgnoreCase);
        var registered = context.ActionArguments.Values.Any(value => value switch {
            ProjectGenerationRequest request => request.Modules?.Any(projects.IsHistoricalSelection) == true,
            _ => false
        });
        if (historical || registered)
        {
            context.Result = new ObjectResult(new {
                code = "AC01_REVIEWED_MODE_PENDING",
                message = "The selected historical reviewed module/component needs AC01 source guards and specialized bindings. No retired contracts, Options routes or protected module source were generated. New standard modules use the committed metadata flow."
            }) { StatusCode = StatusCodes.Status422UnprocessableEntity };
            return;
        }
        await next();
    }
}
