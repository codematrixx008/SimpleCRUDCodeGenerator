using System.Text.Json;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Notifications;

namespace ptsOffice.Api.Modules.Settings;
public sealed class AccountPreferenceRepository(DbExecutor commands, IUtilLog? appLog = null) : IAccountPreferenceRepository
{
    // Existing public key aliases retained for compatible callsites.
    public const string QuietHoursKey = AccountPreferencePolicy.QuietHoursKey;
    public const string LanguageKey = AccountPreferencePolicy.LanguageKey;
    private sealed record SettingRow(string SettingKey, string EffectiveJson, bool HasOverride);
    // Read Operations

    public async Task<PreferencesSnapshot> GetAsync(int userId, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync("AccountPreferences", "Get");
        try
        {
            var rows = (await commands.QueryAsync<SettingRow>("""
            SELECT s.SettingKey,
                COALESCE(CASE WHEN s.IsUserOverridable=1 THEN p.ValueJson END, s.ValueJson, s.DefaultValueJson) AS EffectiveJson,
                CONVERT(bit, CASE WHEN p.UserId IS NOT NULL AND s.IsUserOverridable=1 THEN 1 ELSE 0 END) AS HasOverride
            FROM dbo.AppSettings s WITH (HOLDLOCK)
            LEFT JOIN dbo.AppUserPreferences p WITH (HOLDLOCK)
                ON p.SettingKey=s.SettingKey AND p.UserId=@UserId
            WHERE s.SettingKey IN @Keys;
            """, new
            {
                userId,
                Keys = AccountPreferencePolicy.Keys
            }, ct: ct)).ToArray();
            return MethodLogScope.Result<PreferencesSnapshot>(_methodLog, new PreferencesSnapshot(rows.ToDictionary(row => row.SettingKey, row => JsonSerializer.Deserialize<JsonElement>(row.EffectiveJson), StringComparer.Ordinal), rows.Where(row => row.HasOverride).Select(row => row.SettingKey).ToArray()));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task Save(int userId, PatchAccountPreferencesCommand command, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync("AccountPreferences", nameof(Save));
        try
        {
            ArgumentNullException.ThrowIfNull(command);
            await commands.ExecuteAsync(async token =>
            {
                var changed = false;
                foreach (var change in command.Changes.OrderBy(change => change.Key, StringComparer.Ordinal))
                {
                    var key = change.Key;
                    // Defense in depth: typed writes cannot bypass the server-owned key allowlist.
                    if (!AccountPreferencePolicy.IsKnown(key))
                        throw new ApiProblem(422, $"Unknown preference: {key}.");
                    var value = change.Value;
                    var parameters = new
                    {
                        userId,
                        Key = key,
                        Value = value.GetRawText()
                    };
                    if (value.ValueKind == JsonValueKind.Null)
                    {
                        changed |= await commands.ExecuteAsync("DELETE dbo.AppUserPreferences WHERE UserId=@UserId AND SettingKey=@Key;", parameters, ct: ct) != 0;
                        continue;
                    }

                    var allowed = await commands.ExecuteScalarAsync<bool?>("""
                    SELECT IsUserOverridable FROM dbo.AppSettings WITH (HOLDLOCK) WHERE SettingKey=@Key;
                    """, parameters, ct: ct);
                    if (allowed != true)
                        throw new ApiProblem(422, $"Preference cannot be overridden: {key}.");
                    var previous = await commands.QuerySingleOrDefaultAsync<string>("""
                        SELECT ValueJson FROM dbo.AppUserPreferences WITH (UPDLOCK,HOLDLOCK)
                        WHERE UserId=@UserId AND SettingKey=@Key;
                        """, parameters, ct: ct);
                    if (previous is not null && SameValue(JsonSerializer.Deserialize<JsonElement>(previous), value))
                        continue;
                    await commands.ExecuteAsync(previous is null
                        ? "INSERT dbo.AppUserPreferences(UserId, SettingKey, ValueJson) VALUES(@UserId,@Key,@Value);"
                        : "UPDATE dbo.AppUserPreferences SET ValueJson=@Value, UpdatedUtc=SYSUTCDATETIME() WHERE UserId=@UserId AND SettingKey=@Key;", parameters, ct: ct);
                    changed = true;
                }

                if (changed)
                    await commands.UseTransactionAsync((db, tx, commandToken) => NotificationWriter.PreferencesChanged(db, tx, userId, commandToken), ct);

                return true;
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    public async Task Reset(int userId, string key, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync("AccountPreferences", nameof(Reset));
        try
        {
            await commands.ExecuteAsync(async token =>
            {
                var removed = await commands.ExecuteAsync("""
                DELETE dbo.AppUserPreferences WHERE UserId=@UserId AND SettingKey=@Key;
                """, new
                {
                    userId,
                    key
                }, ct: ct);
                if (removed != 0)
                    await commands.UseTransactionAsync((db, tx, commandToken) => NotificationWriter.PreferencesChanged(db, tx, userId, commandToken), ct);

                return true;
            }, ct);
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    private static bool SameValue(JsonElement previous, JsonElement next) =>
        previous.ValueKind == next.ValueKind &&
        (previous.ValueKind != JsonValueKind.String || StringComparer.Ordinal.Equals(previous.GetString(), next.GetString()));

}
