using ptsOffice.Api.Infrastructure.Files;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.RelatedRecords;

namespace ptsOffice.Api.Modules.Employees;
[ApiController]
[Authorize(Policy = "Account")]
[Route("api/employee-files")]
public sealed class EmployeeFilesController(IEmployeeFileService assets, FileAssetStorage storage, IUtilLog? appLog = null) : ControllerBase
{
    private const int MaxBytes = FileAssetStorage.MaxBytes;

    // DN-01: the profile-file section must not inherit the Documents/Notes privilege.
    [HttpGet("owner-access")]
    public async Task<IActionResult> OwnerAccess(int entityTypeId, string? entityId, [FromServices] EntityOwnerAccess access, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeFilesController), nameof(OwnerAccess));
        try
        {
            EntityOwnerAccess.RequireDirectory(User);
            if (entityTypeId != await access.EmployeeTypeId(ct))
                throw new ApiProblem(400, "Employee profile versions require an Employee owner.");
            var owner = await access.Require(User, entityTypeId, entityId, false, ct);
            Response.Headers.CacheControl = "private, no-store";
            return MethodLogScope.Result<IActionResult>(_methodLog, Ok(new { owner.CanWrite }));
        }
        catch (Exception error)
        {
            _methodLog?.Failed(error);
            throw;
        }
    }

    [HttpPost("{kind}")]
    [RequestSizeLimit(MaxBytes + 65536)]
    public async Task<IActionResult> Upload(string kind, IFormFile file, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeFilesController), nameof(Upload));
        try
        {
            var userId = AccountId();
            if (file.Length <= 0 || file.Length > MaxBytes)
                throw new ApiProblem(422, "Choose a file up to 10 MB.");
            if (!await assets.CanUploadAsync(userId, ct))
                return MethodLogScope.Result<IActionResult>(_methodLog, Forbid());
            await using var source = file.OpenReadStream();
            var fileKind = kind switch
            {
                "photo" => FileAssetKind.Photo,
                "resume" => FileAssetKind.Resume,
                _ => throw new ApiProblem(422, "Unsupported Employee profile file type.")
            };
            await using var staged = await storage.Stage(source, file.FileName, fileKind, ct);
            try
            {
                var asset = await assets.RegisterAsync(new EmployeeFileRegistration(
                    staged.StorageKey, staged.OriginalName, staged.MimeType,
                    staged.ByteLength, staged.Sha256), userId, ct);
                return MethodLogScope.Result<IActionResult>(_methodLog, CreatedAtAction(nameof(Metadata), new
                {
                    id = asset.Id
                }, Describe(asset)));
            }
            catch
            {
                await storage.DiscardUnreferenced(staged);
                throw;
            }
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("{id:int}")]
    public async Task<IActionResult> Metadata(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeFilesController), nameof(Metadata));
        try
        {
            var asset = await Find(id, ct);
            return MethodLogScope.Result<IActionResult>(_methodLog, asset is null ? NotFound() : Ok(Describe(asset)));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpGet("{id:int}/content")]
    public async Task<IActionResult> Content(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeFilesController), nameof(Content));
        try
        {
            var asset = await Find(id, ct);
            if (asset is null || storage.ExistingPath(asset.StorageKey) is not string path)
                return MethodLogScope.Result<IActionResult>(_methodLog, NotFound());
            Response.Headers.CacheControl = "private, no-store";
            Response.Headers["X-Content-Type-Options"] = "nosniff";
            return MethodLogScope.Result<IActionResult>(_methodLog, PhysicalFile(path, asset.MimeType, asset.OriginalName));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private async Task<EmployeeFileAsset?> Find(int id, CancellationToken ct)
    {
        var userId = AccountId();
        var all = User.HasClaim("pts_employees", "all");
        var owners = User.FindAll("pts_employee_id").Select(claim => int.TryParse(claim.Value, out var owner) ? owner : 0).Where(owner => owner > 0).ToArray();
        return await assets.FindVisibleAsync(id, userId, all, owners, ct);
    }

    private int AccountId() => int.TryParse(User.FindFirst("pts_user_id")?.Value, out var result) && result > 0 ? result : throw new ApiProblem(403, "An active account is required.");
    private static object Describe(EmployeeFileAsset asset) => new
    {
        fileId = asset.Id,
        fileName = asset.OriginalName,
        contentType = asset.MimeType,
        fileSize = asset.ByteLength
    };
}
