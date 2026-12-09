using System.Data;
using System.Diagnostics;
using System.Text.Json;
using Dapper;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Departments;
using ptsOffice.Api.Modules.Countries;
using ptsOffice.Api.Modules.Skills;
using ptsOffice.Api.Modules.States;
using ptsOffice.Api.Modules.Cities;
using ptsOffice.Api.Shared.Application;

internal static class CatalogChecks
{
    internal static async Task Run(SqlConnection assertions, string cs)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> { ["ConnectionStrings:DefaultConnection"] = cs }).Build();
        var factory = new SqlConnectionFactory(config);
        var db = new DbExecutor(factory);
        var departments = new DepartmentService(db, new DepartmentRepository(db));
        var countries = new CountryService(db, new CountryRepository(db));
        var skills = new SkillService(db, new SkillRepository(db));
        var states = new StateService(db, new StateRepository(db));
        var cities = new CityService(db, new CityRepository(db));
        var count = 0;
        void Check(bool ok, string label) { if (!ok) throw new InvalidOperationException("FAIL: " + label); count++; Console.WriteLine("PASS: " + label); }
        JsonElement Json(object input) => JsonSerializer.SerializeToElement(input);
        CreateDepartmentCommand Department(string code) => new(new CreateDepartmentRequest { Code = code, Name = code }, null, new Dictionary<string, string>());
        async Task Reject(Func<Task> work, string label)
        {
            try { await work(); throw new InvalidOperationException("Expected rejection: " + label); }
            catch (Exception error) when (error is ApiProblem or ApplicationFailure || error is SqlException { Number: 2601 or 2627 }) { Check(true, label + " (" + error.GetType().Name + ")"); }
        }
        await using (var holder = factory.Create())
        {
            await holder.OpenAsync();
            await using var tx = (SqlTransaction)await holder.BeginTransactionAsync();
            Check(await holder.ExecuteScalarAsync<int>("DECLARE @r int; EXEC @r=sys.sp_getapplock @Resource='PTS.Office.MasterDataWrite',@LockMode='Exclusive',@LockOwner='Transaction',@LockTimeout=0; SELECT @r;", transaction: tx) >= 0, "separate SQL transaction holds application lock");
            var timer = Stopwatch.StartNew();
            try { await departments.CreateAsync(Department("AR2LOCK"), default); throw new InvalidOperationException("Lock timeout not enforced."); }
            catch (ApiProblem error) when (error.Status == 409) { Check(timer.Elapsed.TotalSeconds >= 8 && timer.Elapsed.TotalSeconds < 20, "10-second application lock timeout maps to 409"); }
            Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Department WHERE Code='AR2LOCK'") == 0, "lock timeout creates no partial record");
            await tx.RollbackAsync();
        }
        var department = await departments.CreateAsync(Department("AR2LOCK"), default);
        Check((await departments.GetAsync(department.Id, default))?.Code == "AR2LOCK", "lock released after rollback; Department create/read succeeds");
        var patched = await departments.PatchAsync(department.Id, new PatchDepartmentCommand(true, Convert.ToBase64String(department.RowVersion), default, FieldChange<string?>.Set("AR02 patched"), default, default, default, null, new Dictionary<string, string>()), default);
        Check(patched?.Name == "AR02 patched", "Department patch");
        await Reject(async () => { await departments.PatchAsync(department.Id, new PatchDepartmentCommand(true, Convert.ToBase64String(department.RowVersion), default, FieldChange<string?>.Set("stale"), default, default, default, null, new Dictionary<string, string>()), default); }, "stale Department rowVersion rejected");
        await Reject(async () => { await departments.CreateAsync(Department("AR2LOCK"), default); }, "duplicate Department code rejected");
        Check(await departments.DeleteAsync(department.Id, default) && await departments.GetAsync(department.Id, default) is null, "Department delete/missing read");
        var country = await countries.CreateAsync(CountryHttpRequestReader.Create(Json(new { isoCode = "QX", name = "AR02 country" })), default);
        Check((await countries.GetAsync(country.Id, default))?.IsoCode == "QX", "Country create/read");
        await Reject(async () => { await countries.CreateAsync(CountryHttpRequestReader.Create(Json(new { isoCode = "QX", name = "duplicate" })), default); }, "duplicate Country ISO rejected");
        var state = await states.CreateAsync(StateHttpRequestReader.Create(Json(new { code = "AR2STATE", name = "AR02 state", countryId = country.Id })), default);
        var city = await cities.CreateAsync(CityHttpRequestReader.Create(Json(new { code = "AR2CITY", name = "AR02 city", stateId = state.Id })), default);
        Check(state.CountryId == country.Id && city.StateId == state.Id, "valid Country-State-City chain");
        await countries.PatchAsync(country.Id, CountryHttpRequestReader.Patch(Json(new { isActive = false })), default);
        await Reject(async () => { await states.CreateAsync(StateHttpRequestReader.Create(Json(new { code = "AR2BADSTATE", name = "inactive parent", countryId = country.Id })), default); }, "new State rejects inactive Country");
        Check((await states.PatchAsync(state.Id, StateHttpRequestReader.Patch(Json(new { name = "AR02 retained inactive parent" })), default))?.CountryId == country.Id, "existing State retains unchanged inactive parent");
        await Reject(async () => { await cities.CreateAsync(CityHttpRequestReader.Create(Json(new { code = "AR2BADCITY", name = "missing parent", stateId = int.MaxValue })), default); }, "City rejects missing State");
        Check(await assertions.ExecuteScalarAsync<int>("SELECT (SELECT COUNT(*) FROM dbo.State WHERE Code='AR2BADSTATE')+(SELECT COUNT(*) FROM dbo.City WHERE Code='AR2BADCITY')") == 0, "dependent validation failures leave no records");
        Check(await cities.DeleteAsync(city.Id, default) && await states.DeleteAsync(state.Id, default) && await countries.DeleteAsync(country.Id, default), "dependent chain deletes in correct order");
        var skill = await skills.CreateAsync(SkillHttpRequestReader.Create(Json(new { code = "AR2SKILL", name = "AR02 skill", applicationAreas = Array.Empty<string>() })), default);
        Check((await skills.GetAsync(skill.Id, default))?.Code == "AR2SKILL", "Skill create/read");
        Check((await skills.PatchAsync(skill.Id, SkillHttpRequestReader.Patch(Json(new { name = "AR02 updated skill" })), default))?.Name == "AR02 updated skill", "Skill patch");
        Check(await skills.DeleteAsync(skill.Id, default), "Skill delete");
        var suffix = Guid.NewGuid().ToString("N");
        var table = "dbo.AR02Extra_" + suffix;
        var procedure = "dbo.USP_AR02Extra_" + suffix;
        var type = "dbo.AR02Ids_" + suffix;
        await db.ExecuteAsync($"CREATE TABLE {table}(Value int NOT NULL)");
        try
        {
            await db.ExecuteAsync($"CREATE TYPE {type} AS TABLE(Id int NOT NULL)");
            await db.ExecuteAsync($"CREATE PROCEDURE {procedure} @Ids {type} READONLY, @Result int OUTPUT AS BEGIN SELECT @Result=SUM(Id) FROM @Ids; SELECT Id FROM @Ids ORDER BY Id; END");
            var values = new DataTable(); values.Columns.Add("Id", typeof(int)); values.Rows.Add(4); values.Rows.Add(9);
            var parameters = new DynamicParameters(); parameters.Add("Ids", values.AsTableValuedParameter(type)); parameters.Add("Result", dbType: DbType.Int32, direction: ParameterDirection.Output);
            Check((await db.QueryAsync<int>(procedure, parameters, commandType: CommandType.StoredProcedure, timeoutSeconds: 5)).SequenceEqual([4, 9]) && parameters.Get<int>("Result") == 13, "owning API TVP/stored procedure/output and buffering");
            using (var cancellation = new CancellationTokenSource())
            {
                var timer = Stopwatch.StartNew();
                try
                {
                    await db.ExecuteAsync(async token => { await db.ExecuteAsync($"INSERT {table} VALUES(1)", ct: token); cancellation.CancelAfter(200); await db.ExecuteAsync("WAITFOR DELAY '00:00:05'", ct: token); return true; }, cancellation.Token);
                    throw new InvalidOperationException("In-flight cancellation ignored.");
                }
                catch (OperationCanceledException) { Check(true, "in-flight cancellation propagates"); }
                catch (SqlException) when (cancellation.IsCancellationRequested && timer.Elapsed.TotalSeconds < 3) { Check(true, "in-flight cancellation preserves original SqlClient attention exception"); }
                Check(await assertions.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}") == 0, "in-flight cancellation rolls back earlier write");
            }
            Task<int>? outstanding = null;
            try
            {
                await db.ExecuteAsync(async token => { await db.ExecuteAsync($"INSERT {table} VALUES(2)", ct: token); outstanding = db.ExecuteScalarAsync<int>("WAITFOR DELAY '00:00:01'; SELECT 1", ct: token); return true; }, default);
                throw new InvalidOperationException("Outstanding command committed.");
            }
            catch (InvalidOperationException error) when (error.Message.Contains("still running")) { Check(true, "outstanding command drained and commit rejected"); }
            if (outstanding is not null) await outstanding;
            Check(await assertions.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}") == 0, "outstanding command transaction rolled back");
            Check(await db.ExecuteAsync(token => db.ExecuteScalarAsync<int>("SELECT transaction_isolation_level FROM sys.dm_exec_sessions WHERE session_id=@@SPID", ct: token), default, IsolationLevel.Serializable) == 4, "explicit serializable isolation preserved");
            var fault = new InvalidOperationException("controlled original callback failure");
            try
            {
                await db.ExecuteAsync<bool>(async token => { var spid = await db.ExecuteScalarAsync<int>("SELECT @@SPID", ct: token); await db.ExecuteAsync($"INSERT {table} VALUES(3)", ct: token); await assertions.ExecuteAsync("KILL " + spid); throw fault; }, default);
                throw new InvalidOperationException("Expected killed-connection failure.");
            }
            catch (InvalidOperationException error) when (ReferenceEquals(error, fault)) { Check(true, "rollback failure after killed own connection preserves original exception"); }
            Check(await assertions.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}") == 0, "killed transaction leaves no partial write");
            var attempts = 0;
            try
            {
                await db.ExecuteAsync(async token =>
                {
                    attempts++;
                    await db.ExecuteAsync($"INSERT {table} VALUES(4)", ct: token);
                    var spid = await db.ExecuteScalarAsync<int>("SELECT @@SPID", ct: token);
                    await assertions.ExecuteAsync("KILL " + spid);
                    return true;
                }, default);
                throw new Exception("Commit unexpectedly succeeded after connection loss.");
            }
            catch (Exception error) when (error is SqlException or InvalidOperationException) { Check(attempts == 1, "connection loss before commit does not replay the business callback"); }
            Check(await assertions.ExecuteScalarAsync<int>($"SELECT COUNT(*) FROM {table}") == 0, "failed commit leaves no partial write");
        }
        finally { await db.ExecuteAsync($"DROP PROCEDURE IF EXISTS {procedure}; DROP TYPE IF EXISTS {type}; DROP TABLE {table};"); }
        Console.WriteLine($"Catalog/lock/owning SQL assertions: {count} PASS.");
    }
}
