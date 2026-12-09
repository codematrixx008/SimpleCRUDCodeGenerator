using System.Globalization;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Net.Http.Headers;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Infrastructure.UserContext;

namespace ptsOffice.Api.Modules.Settings;
[ApiController]
[Route("api/account/preferences")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class AccountPreferencesController(IAccountPreferenceService preferences, IUtilLog? appLog = null) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountPreferencesController), nameof(Get));
        try
        {
            var snapshot = await preferences.GetAsync(RequirePreferenceAccount(), ct);
            var version = SetVersion(snapshot);
            var matches = Request.GetTypedHeaders().IfNoneMatch?.Any(candidate =>
                candidate.Equals(EntityTagHeaderValue.Any) || candidate.Compare(version, useStrongComparison: false)) == true;
            return MethodLogScope.Result<IActionResult>(_methodLog,
                matches ? StatusCode(StatusCodes.Status304NotModified) : Ok(snapshot));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpPatch]
    public async Task<PreferencesSnapshot> Patch(JsonElement input, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountPreferencesController), nameof(Patch));
        try
        {
            var userId = RequirePreferenceAccount();
            var snapshot = await preferences.PatchAsync(userId, input, ct);
            SetVersion(snapshot);
            return MethodLogScope.Result(_methodLog, snapshot);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    [HttpDelete("{key}")]
    public async Task<PreferencesSnapshot> Reset(string key, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(AccountPreferencesController), nameof(Reset));
        try
        {
            var userId = RequirePreferenceAccount();
            var snapshot = await preferences.ResetAsync(userId, key, ct);
            SetVersion(snapshot);
            return MethodLogScope.Result(_methodLog, snapshot);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private int RequirePreferenceAccount()
    {
        var userId = LocalizedAccount.UserId(User);
        var account = userId.ToString(CultureInfo.InvariantCulture);
        if (Request.Headers.TryGetValue("X-Preference-Account", out var expected) &&
            (expected.Count != 1 || !string.Equals(expected[0], account, StringComparison.Ordinal)))
            throw new ApiProblem(409, "The preference account has changed.", code: "PREFERENCE_ACCOUNT_CHANGED");

        Response.Headers["X-Preference-Account"] = account;
        return userId;
    }

    private EntityTagHeaderValue SetVersion(PreferencesSnapshot snapshot)
    {
        var version = PreferenceSnapshotVersion.From(snapshot);
        Response.GetTypedHeaders().ETag = version;
        return version;
    }
}
