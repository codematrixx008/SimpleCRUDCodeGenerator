using Microsoft.AspNetCore.Mvc;

namespace ptsOffice.Api.Modules.Toolbar;
[ApiController]
[Route("api")]
public sealed class ToolbarController(IToolbarService service, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet("toolbar-actions")]
    [ProducesResponseType(typeof(PageToolbarOverridesResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> PageActions(int childTabId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(ToolbarController), nameof(PageActions));
        try
        {
            if (childTabId <= 0)
                return MethodLogScope.Result<IActionResult>(_methodLog, BadRequest());
            var actions = await service.ReadAsync(childTabId, "", ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(new PageToolbarOverridesResponse(childTabId, actions)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("section-toolbar-actions")]
    [ProducesResponseType(typeof(SectionToolbarOverridesResponse), StatusCodes.Status200OK)]
    public async Task<IActionResult> SectionActions(int childTabId, string sectionId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(ToolbarController), nameof(SectionActions));
        try
        {
            if (childTabId <= 0 || string.IsNullOrWhiteSpace(sectionId) || sectionId.Length > 100)
                return MethodLogScope.Result<IActionResult>(_methodLog, BadRequest());
            var actions = await service.ReadAsync(childTabId, sectionId, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(new SectionToolbarOverridesResponse(childTabId, sectionId, actions)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

}
