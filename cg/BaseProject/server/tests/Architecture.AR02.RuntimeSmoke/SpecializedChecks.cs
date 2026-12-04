using System.Text.Json;
using System.Text.Json.Nodes;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Modules.AppChoices;
using ptsOffice.Api.Modules.Exports;
using ptsOffice.Api.Modules.Grids;
using ptsOffice.Api.Modules.Settings;

internal static class SpecializedChecks
{
    internal static async Task Run(SqlConnection assertions, string cs)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:DefaultConnection"] = cs }).Build();
        var factory = new SqlConnectionFactory(config);
        var db = new DbExecutor(factory);
        var preferences = new AccountPreferenceRepository(db);
        var user = await assertions.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='ADMIN'");
        var checks = 0;
        void Check(bool ok, string label) { if (!ok) throw new InvalidOperationException("FAIL: " + label); checks++; Console.WriteLine("PASS: " + label); }
        AccountPreferenceChange Change(string key, string value) => new(key, JsonSerializer.SerializeToElement(value));
        var command = new PatchAccountPreferencesCommand([Change("format.date", "iso"), Change("format.time", "24h")]);
        await preferences.Save(user, command, default);
        var signals = await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppNotificationOutbox WHERE UserId=@User AND EventType='UserPreferencesChanged'", new { User = user });
        await preferences.Save(user, command, default);
        Check(signals == await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppNotificationOutbox WHERE UserId=@User AND EventType='UserPreferencesChanged'", new { User = user }), "no-change preference save adds no signal");
        var before = await assertions.QuerySingleAsync<string>("SELECT SettingKey,ValueJson FROM dbo.AppUserPreferences WHERE UserId=@User ORDER BY SettingKey FOR JSON PATH", new { User = user });
        await assertions.ExecuteAsync("CREATE TRIGGER dbo.AR02_PreferenceFailure ON dbo.AppUserPreferences AFTER INSERT,UPDATE AS BEGIN IF EXISTS(SELECT 1 FROM inserted WHERE SettingKey='format.time') THROW 51072, 'AR02 preference failure', 1; END;");
        try
        {
            try { await preferences.Save(user, new PatchAccountPreferencesCommand([Change("format.date", "dmy"), Change("format.time", "12h")]), default); throw new InvalidOperationException("Preference failure not reached."); }
            catch (SqlException error) when (error.Number == 51072) { Check(true, "later preference SQL failure propagated"); }
        }
        finally { await assertions.ExecuteAsync("DROP TRIGGER dbo.AR02_PreferenceFailure"); }
        Check(before == await assertions.QuerySingleAsync<string>("SELECT SettingKey,ValueJson FROM dbo.AppUserPreferences WHERE UserId=@User ORDER BY SettingKey FOR JSON PATH", new { User = user }), "later preference failure rolls back earlier preference value");
        Check(signals == await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppNotificationOutbox WHERE UserId=@User AND EventType='UserPreferencesChanged'", new { User = user }), "preference rollback adds no signal");
        await preferences.Reset(user, "format.date", default);
        await preferences.Reset(user, "format.time", default);
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppUserPreferences WHERE UserId=@User AND SettingKey IN('format.date','format.time')", new { User = user }) == 0, "preference reset commits");
        var choice = await assertions.ExecuteScalarAsync<int>("SELECT TOP(1) Id FROM dbo.AppChoices WHERE GroupId=1 AND IsDeleted=0 ORDER BY Id");
        var translations = new AppChoiceTranslationRepository(db);
        var label = await assertions.QuerySingleOrDefaultAsync<string>("SELECT DisplayLabel FROM dbo.AppChoiceTranslations WHERE AppChoiceId=@Choice AND LanguageCode='hi'", new { Choice = choice });
        await assertions.ExecuteAsync("CREATE TRIGGER dbo.AR02_TranslationFailure ON dbo.AppChoiceTranslations AFTER INSERT,UPDATE AS BEGIN THROW 51073, 'AR02 translation failure', 1; END;");
        try
        {
            try { await translations.Write(choice, "hi", "AR02 controlled label", default); throw new InvalidOperationException("Translation failure not reached."); }
            catch (SqlException error) when (error.Number == 51073) { Check(true, "translation SQL failure propagated"); }
        }
        finally { await assertions.ExecuteAsync("DROP TRIGGER dbo.AR02_TranslationFailure"); }
        Check(label == await assertions.QuerySingleOrDefaultAsync<string>("SELECT DisplayLabel FROM dbo.AppChoiceTranslations WHERE AppChoiceId=@Choice AND LanguageCode='hi'", new { Choice = choice }), "translation failure rolls back prior value");
        var export = (IGridExportReader)new GridRepository(factory);
        var criteria = new GridExportCriteria(1010, new JsonObject
        {
            ["GridId"] = 1010, ["PageNumber"] = 1, ["PageSize"] = 100, ["TimeZone"] = "UTC"
        }, "csv", "en", null, null, null);
        SqlDataReader? captured = null;
        using (var cancellation = new CancellationTokenSource())
        {
            try
            {
                await export.ReadExport(criteria, user, 100, async reader =>
                {
                    captured = reader;
                    Check(!reader.IsClosed && await reader.ReadAsync(cancellation.Token), "real GridId export reader remains alive during consumption");
                    cancellation.Cancel();
                    cancellation.Token.ThrowIfCancellationRequested();
                }, cancellation.Token);
                throw new InvalidOperationException("Export cancellation ignored.");
            }
            catch (OperationCanceledException) { Check(true, "streaming export consumer cancellation propagated"); }
        }
        Check(captured is { IsClosed: true }, "export reader disposed after cancellation");
        var exported = 0;
        await export.ReadExport(criteria, user, 100, async reader => { while (await reader.ReadAsync()) exported++; }, default);
        Check(exported > 0, "subsequent real export succeeds after cancellation");
        var applicationName = "AR02_disposal_" + Guid.NewGuid().ToString("N");
        var isolated = new SqlConnectionStringBuilder(cs) { ApplicationName = applicationName, Pooling = false };
        var disposalConfig = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:DefaultConnection"] = isolated.ConnectionString }).Build();
        var disposal = new DbExecutor(new SqlConnectionFactory(disposalConfig));
        var buffered = await disposal.QueryAsync<int>("SELECT 1 UNION ALL SELECT 2");
        Check(buffered.SequenceEqual([1, 2]), "standalone buffered rows survive connection disposal");
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.dm_exec_sessions WHERE program_name=@Name", new { Name = applicationName }) == 0, "successful standalone command leaves no unpooled SQL session");
        try { await disposal.ExecuteScalarAsync<int>("SELECT 1/0"); throw new InvalidOperationException("Expected SQL error."); }
        catch (SqlException error) when (error.Number == 8134) { Check(true, "standalone command preserves provider error"); }
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.dm_exec_sessions WHERE program_name=@Name", new { Name = applicationName }) == 0, "failed standalone command leaves no unpooled SQL session");
        var gridPreferences = new GridPreferenceRepository(db, factory);
        var effective = JsonSerializer.SerializeToElement(await gridPreferences.Effective(1010, user, default));
        var body = JsonSerializer.SerializeToElement(new
        {
            VisibleColumnIds = effective.GetProperty("Preference").GetProperty("VisibleColumnIds").EnumerateArray().Select(x => x.GetInt32()).ToArray(),
            Widths = new Dictionary<string, int>()
        });
        var savedPreference = JsonSerializer.SerializeToElement(await gridPreferences.Save(new SaveGridPreferenceCommand(1010, user, body, null), default));
        var preferenceVersion = savedPreference.GetProperty("OverrideVersion").GetString();
        Check(!string.IsNullOrWhiteSpace(preferenceVersion), "real serializable grid preference save returns rowVersion");
        try { await gridPreferences.Save(new SaveGridPreferenceCommand(1010, user, body, null), default); throw new InvalidOperationException("Grid preference stale write accepted."); }
        catch (ptsOffice.Api.Infrastructure.Http.ApiProblem error) when (error.Status == 409) { Check(true, "real grid preference version conflict rejected"); }
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGridUserPreferences WHERE GridId=1010 AND UserId=@User AND RowVersion=@Version", new { User = user, Version = Convert.FromBase64String(preferenceVersion!) }) == 1, "conflicted grid preference write leaves prior rowVersion unchanged");
        await gridPreferences.Reset(new ResetGridPreferenceCommand(1010, user, preferenceVersion), default);
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppGridUserPreferences WHERE GridId=1010 AND UserId=@User", new { User = user }) == 0, "grid preference reset commits");
        Console.WriteLine($"Specialized SQL assertions: {checks} PASS.");
    }
}
