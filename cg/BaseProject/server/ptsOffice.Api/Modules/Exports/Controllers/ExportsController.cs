using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.UserContext;
using ptsOffice.Api.Infrastructure.RelatedRecords;
using ptsOffice.Api.Localization;

namespace ptsOffice.Api.Modules.Exports;
[ApiController]
[Route("api/exports")]
public sealed class ExportsController(GridExportService exports, UiLanguageCatalog languages, EntityOwnerAccess owners, IUtilLog? appLog = null) : ControllerBase
{
    [HttpPost("download")]
    [RequestSizeLimit(1100000)]
    public async Task<IActionResult> Download(ExportRequest input, CancellationToken cancellationToken)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(ExportsController), nameof(Download));
        try
        {
            var criteria = GridExportCriteria.FromRequest(input, languages);
            var userId = LocalizedAccount.UserId(User);
            await owners.RequireGrid(User, input.GridQuery, cancellationToken);
            var file = await exports.Generate(criteria, userId, cancellationToken);
            Response.Headers.CacheControl = "no-store";
            return MethodLogScope.Result<IActionResult>(_methodLog, File(file.Content, file.ContentType, file.FileName));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }
}
