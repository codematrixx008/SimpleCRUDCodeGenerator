using System.Text.Json;
using Dapper;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Logging.Abstractions;
using System.Security.Claims;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Services.Email;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Modules.Countries;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.AppChoices;
using ptsOffice.Api.Modules.Employees;
using ptsOffice.Api.Modules.Notifications;
using ptsOffice.Api.Shared.Application.ReferenceValidation;

internal static class EmployeeChecks
{
    internal static async Task Run(SqlConnection assertions, string cs)
    {
        var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        {
            ["ConnectionStrings:DefaultConnection"] = cs,
            ["Notifications:ModuleRoutes:employees"] = "Employee",
            ["ActivationEmail:PublicAppUrl"] = "http://127.0.0.1:5173",
            ["Application:Code"] = "PTS_OFFICE_EMPLOYEE", ["Application:Name"] = "AR02 disposable verification"
        }).Build();
        var factory = new SqlConnectionFactory(config);
        var db = new DbExecutor(factory);
        var actions = new NotificationActions(db, factory, config, new NotificationModuleScope(config));
        var repository = new EmployeeRepository(actions, db, new AppChoiceReferenceValidator(), new EmployeeProfileFileReferenceValidator(), new LocationHierarchyValidator());
        var accounts = new EmployeeAccountProvisioning(db);
        var service = new EmployeeService(db, repository, accounts);
        var count = 0;
        void Check(bool ok, string label) { if (!ok) throw new InvalidOperationException("FAIL: " + label); count++; Console.WriteLine("PASS: " + label); }
        JsonElement Json(object input) => JsonSerializer.SerializeToElement(input);
        var currency = await assertions.ExecuteScalarAsync<int>("SELECT Id FROM dbo.Currency WHERE IsoCode='INR'");
        var status = await assertions.ExecuteScalarAsync<int>("SELECT TOP(1) Id FROM dbo.AppChoices WHERE GroupId=2 AND IsActive=1 AND IsDeleted=0 ORDER BY Id");
        var actor = await assertions.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='ADMIN'");
        CreateEmployeeCommand Create(string code, int? manager = null, int? country = null) => EmployeeHttpRequestReader.Create(Json(new
        {
            employeeCode = code, fullName = code, description = "", email = code.ToLowerInvariant() + "@example.test",
            quantity = "1", salaryAmount = "100", salaryCurrencyId = currency, growthPercent = "0", statusChoiceId = status,
            isActive = true, managerEmployeeId = manager, countryId = country
        }));
        var manager = await service.CreateAsync(Create("AR2MANAGER"), actor, default);
        var managerUser = await assertions.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Employee WHERE EmployeeId=@Id", new { Id = manager.EmployeeId });
        await assertions.ExecuteAsync("UPDATE dbo.Users SET PasswordHash=@Hash,ActivatedUtc=SYSUTCDATETIME(),IsActive=1,IsSignInAllowed=1 WHERE UserId=@Id", new { Hash = new PasswordHasher<string>().HashPassword("AR2MANAGER", Guid.NewGuid().ToString("N")), Id = managerUser });
        var employee = await service.CreateAsync(Create("AR2SUCCESS", manager.EmployeeId), actor, default);
        var user = await assertions.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Employee WHERE EmployeeId=@Id", new { Id = employee.EmployeeId });
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserId=@Id AND UserCode='AR2SUCCESS'", new { Id = user }) == 1, "Employee and linked User commit together (independent SQL connection)");
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppNotifications n JOIN dbo.AppNotificationRecipients r ON r.NotificationId=n.NotificationId WHERE n.EventType='EmployeeManagerAssigned' AND n.RelatedEntityId=@Id AND r.UserId=@Manager", new { Id = employee.EmployeeId.ToString(), Manager = managerUser }) == 1, "manager notification and recipient committed with Employee/User");
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.AppNotificationOutbox WHERE UserId=@Id AND EventType='InboxChanged'", new { Id = managerUser }) > 0, "notification outbox signal committed");
        string[] tables = ["Employee", "Users", "UserAccountActivity", "UserSessions", "UserAccountActivations", "UserPasswordResets", "UserRecoveryRequests", "AppNotifications", "AppNotificationRecipients", "AppNotificationHistory", "AppNotificationOutbox", "AppNotificationSignals"];
        async Task<string> Snapshot()
        {
            var rows = new List<long>();
            foreach (var table in tables) rows.Add(await assertions.ExecuteScalarAsync<long>($"SELECT COUNT_BIG(*) FROM dbo.[{table}]"));
            return JsonSerializer.Serialize(rows);
        }
        foreach (var stage in new[] { "Employee", "Account", "Notification" })
        {
            var code = "AR2FAIL_" + stage.ToUpperInvariant();
            var before = await Snapshot();
            var fault = new InjectedFailure();
            var failing = stage switch
            {
                "Account" => new EmployeeService(db, repository, new FailAfterAccount(accounts, fault)),
                "Notification" => new EmployeeService(db, new FailAfterNotification(repository, fault), accounts),
                _ => service
            };
            // Employee uses OUTPUT INTO. Users uses OUTPUT without INTO, so inject
            // after its real writer with a test-only decorator instead of a trigger.
            if (stage == "Employee") await assertions.ExecuteAsync("CREATE TRIGGER dbo.AR02_InjectedFailure ON dbo.Employee AFTER INSERT AS BEGIN SET NOCOUNT ON; THROW 51071, 'AR02 controlled rollback probe', 1; END;");
            try
            {
                try { await failing.CreateAsync(Create(code, manager.EmployeeId), actor, default); throw new InvalidOperationException("Failure injection not reached."); }
                catch (SqlException error) when (stage == "Employee" && error.Number == 51071) { Check(true, "original SQL error after Employee write"); }
                catch (InjectedFailure error) when (ReferenceEquals(error, fault)) { Check(true, "same exception after real " + stage + " writes"); }
            }
            finally { if (stage == "Employee") await assertions.ExecuteAsync("DROP TRIGGER dbo.AR02_InjectedFailure"); }
            Check(await Snapshot() == before, "all 12 business/account/notification table counts restored after " + stage);
            Check(await assertions.ExecuteScalarAsync<int>("SELECT (SELECT COUNT(*) FROM dbo.Employee WHERE EmployeeCode=@Code)+(SELECT COUNT(*) FROM dbo.Users WHERE UserCode=@Code)", new { Code = code }) == 0, "no partial Employee/User after " + stage);
        }
        var session = Guid.NewGuid();
        await assertions.ExecuteAsync("INSERT dbo.UserSessions(SessionId,UserId,ExpiresUtc,AbsoluteExpiresUtc) VALUES(@Session,@User,DATEADD(hour,1,SYSUTCDATETIME()),DATEADD(hour,2,SYSUTCDATETIME()))", new { Session = session, User = user });
        var oldVersion = Convert.ToBase64String(employee.RowVersion);
        var disable = EmployeeHttpRequestReader.Patch(Json(new { rowVersion = oldVersion, isActive = false, fullName = "AR02 updated" }));
        var patchFault = new InjectedFailure();
        try { await new EmployeeService(db, repository, new FailAfterAccount(accounts, patchFault)).PatchAsync(employee.EmployeeId, disable, actor, default); throw new InvalidOperationException("Patch failure not reached."); }
        catch (InjectedFailure error) when (ReferenceEquals(error, patchFault)) { Check(true, "patch fails after actual account/session synchronization"); }
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee e JOIN dbo.Users u ON u.UserId=e.UserId JOIN dbo.UserSessions s ON s.UserId=u.UserId WHERE e.EmployeeId=@Id AND e.IsActive=1 AND u.IsSignInAllowed=1 AND s.SessionId=@Session AND s.RevokedUtc IS NULL", new { Id = employee.EmployeeId, Session = session }) == 1, "rollback restores Employee activity, User sign-in and session revocation");
        var changed = await service.PatchAsync(employee.EmployeeId, disable, actor, default);
        Check(changed is { IsActive: false }, "Employee patch commits inactive state");
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserId=@Id AND IsSignInAllowed=0 AND DisplayName='AR02 updated'", new { Id = user }) == 1, "linked User sign-in state/name commit together");
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserSessions WHERE SessionId=@Session AND RevokedUtc IS NOT NULL", new { Session = session }) == 1, "successful deactivation revokes session");
        try { await service.PatchAsync(employee.EmployeeId, EmployeeHttpRequestReader.Patch(Json(new { rowVersion = oldVersion, statusChoiceId = int.MaxValue })), actor, default); throw new InvalidOperationException("Stale version accepted."); }
        catch (ApiProblem error) when (error.Status == 409) { Check(true, "stale Employee version rejected (409)"); }
        var currentManager = await service.GetAsync(manager.EmployeeId, default);
        try { await service.PatchAsync(manager.EmployeeId, EmployeeHttpRequestReader.Patch(Json(new { rowVersion = Convert.ToBase64String(currentManager!.RowVersion), managerEmployeeId = manager.EmployeeId })), actor, default); throw new InvalidOperationException("Manager cycle accepted."); }
        catch (ApiProblem error) when (error.Status == 422) { Check(true, "manager self-cycle rejected (422)"); }
        var scopes = new NotificationModuleScope(config);
        var operations = new NotificationOperations(db, factory, actions,
            new NotificationSubscriptions(db, new EphemeralDataProtectionProvider(), config, ApplicationIdentity.FromConfiguration(config)),
            new NotificationPolicy(config), new NotificationAudienceRules(), scopes);
        var notice = new NotificationPublish(Guid.NewGuid(), "Acknowledgement", "CriticalL1", false, [managerUser], null,
            DateTimeOffset.UtcNow.AddHours(1), LockMode: "ModuleWriteLock", Subject: "AR02 controlled Employee gate",
            CustomMessage: "Disposable fixture only", ExpectedPolicyVersion: "workspace-l1-v1", LockModule: "Employee");
        var noticeId = await operations.Publish(notice, "AR02Fixture", default, actor);
        var beforeGate = await Snapshot();
        try { await service.CreateAsync(Create("AR2GATED"), managerUser, default); throw new InvalidOperationException("Critical gate bypassed."); }
        catch (ApiProblem error) when (error.Status == 403 && error.Code == "NOTIFICATION_ACTION_REQUIRED") { Check(true, "actual critical notification gates Employee before mutation"); }
        try { await service.PatchAsync(int.MaxValue, EmployeeHttpRequestReader.Patch(Json(new { rowVersion = "invalid", fullName = "gated" })), managerUser, default); throw new InvalidOperationException("Critical gate did not precede missing-row lookup."); }
        catch (ApiProblem error) when (error.Status == 403) { Check(true, "critical gate precedes missing-row/rowVersion checks"); }
        Check(await Snapshot() == beforeGate, "critical gate changes no Employee/account/notification rows");
        var item = await actions.Detail(managerUser, noticeId, default) ?? throw new InvalidOperationException("Gate fixture missing.");
        Check(await actions.Apply(managerUser, noticeId, "Acknowledge", Guid.NewGuid(), item.Version, null, default), "actual acknowledgement releases Employee gate");
        Check((await service.CreateAsync(Create("AR2GATE_CLEAR"), managerUser, default)).EmployeeId > 0, "Employee succeeds after acknowledgement");
        var countryDb = new DbExecutor(factory);
        var countries = new CountryService(countryDb, new CountryRepository(countryDb));
        var country = await countries.CreateAsync(CountryHttpRequestReader.Create(Json(new { isoCode = "QZ", name = "AR02 concurrency parent" })), default);
        var entered = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var release = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var coordinated = new EmployeeService(db, repository, new PauseAfterAccount(accounts, entered, release));
        var save = coordinated.CreateAsync(Create("AR2CONCURRENT", country: country.Id), actor, default);
        await entered.Task.WaitAsync(TimeSpan.FromSeconds(10));
        var update = countries.PatchAsync(country.Id, CountryHttpRequestReader.Patch(Json(new { isActive = false })), default);
        await Task.Delay(250);
        Check(!update.IsCompleted, "catalog update waits for Employee validation/write transaction");
        release.SetResult();
        var savedConcurrent = await save;
        await update;
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee e JOIN dbo.Country c ON c.Id=e.CountryId WHERE e.EmployeeId=@Id AND c.Id=@Country AND c.IsActive=0", new { Id = savedConcurrent.EmployeeId, Country = country.Id }) == 1, "concurrent catalog/Employee writes serialize without orphaned reference");
        var email = new CommitCheckingEmail(assertions);
        var activation = new AccountActivationService(new AccountRepository(db), config, new TestEnvironment(), email, NullLogger<AccountActivationService>.Instance);
        using var provider = new ServiceCollection().AddScoped(_ => new EmployeeAccountLink(db)).BuildServiceProvider();
        using var controllerScope = provider.CreateScope();
        EmployeesController Controller(IEmployeeService employeeService) => new(employeeService, activation, NullLogger<EmployeesController>.Instance)
        {
            ControllerContext = new ControllerContext { HttpContext = new DefaultHttpContext
            {
                User = new ClaimsPrincipal(new ClaimsIdentity([new Claim("pts_user_id", actor.ToString())], "EmployeeSession")),
                RequestServices = controllerScope.ServiceProvider
            } }
        };
        var activationInput = Json(new { employeeCode = "AR2ACTIVATION", fullName = "AR02 activation", description = "", email = "activation@example.test", quantity = "1", salaryAmount = "100", salaryCurrencyId = currency, growthPercent = "0", statusChoiceId = status, isActive = true });
        var result = await Controller(service).Create(activationInput, default);
        Check(result is CreatedAtActionResult && email.Calls == 1, "actual Employee controller invokes test-only activation delivery after committed SQL is independently visible");
        Check(await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.UserAccountActivations a JOIN dbo.Users u ON u.UserId=a.UserId WHERE u.UserCode='AR2ACTIVATION' AND a.DeliveryStatus=1") == 1, "activation delivery status committed after Employee/User commit");
        var callsBeforeFailure = email.Calls;
        var activationFault = new InjectedFailure();
        try { await Controller(new EmployeeService(db, repository, new FailAfterAccount(accounts, activationFault))).Create(Json(new { employeeCode = "AR2ACTFAIL", fullName = "AR02 activation failure", description = "", email = "activation-failure@example.test", quantity = "1", salaryAmount = "100", salaryCurrencyId = currency, growthPercent = "0", statusChoiceId = status, isActive = true }), default); throw new InvalidOperationException("Controller failure injection not reached."); }
        catch (InjectedFailure error) when (ReferenceEquals(error, activationFault)) { Check(true, "controller preserves business rollback failure before activation"); }
        Check(email.Calls == callsBeforeFailure && await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Users WHERE UserCode='AR2ACTFAIL'") == 0, "rolled-back controller write sends no activation and leaves no User");
        Console.WriteLine($"Employee actual SQL assertions: {count} PASS. Activation delivery uses a test-only email seam with real SQL visibility assertions; no external sends.");
    }

    private sealed class PauseAfterAccount(IEmployeeAccountProvisioning inner, TaskCompletionSource entered, TaskCompletionSource release) : IEmployeeAccountProvisioning
    {
        public async Task SynchronizeAsync(EmployeeDto? prior, EmployeeDto saved, CancellationToken ct)
        {
            await inner.SynchronizeAsync(prior, saved, ct);
            entered.SetResult();
            await release.Task.WaitAsync(ct);
        }
    }
    private sealed class CommitCheckingEmail(SqlConnection assertions) : IEmailService
    {
        internal int Calls { get; private set; }
        public async Task SendAsync(EmailMessage message, string? profileName = null, CancellationToken cancellationToken = default)
        {
            var committed = await assertions.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM dbo.Employee e JOIN dbo.Users u ON u.UserId=e.UserId WHERE e.EmployeeCode='AR2ACTIVATION' AND u.UserCode='AR2ACTIVATION'", commandTimeout: 2);
            if (committed != 1) throw new InvalidOperationException("Activation ran before Employee/User commit.");
            Calls++;
        }
    }
    private sealed class TestEnvironment : IWebHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "AR02Fixture";
        public string ContentRootPath { get; set; } = Path.GetTempPath();
        public string WebRootPath { get; set; } = Path.GetTempPath();
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        public IFileProvider WebRootFileProvider { get; set; } = new NullFileProvider();
    }
    private sealed class InjectedFailure : Exception;
    private sealed class FailAfterAccount(IEmployeeAccountProvisioning inner, Exception fault) : IEmployeeAccountProvisioning
    {
        public async Task SynchronizeAsync(EmployeeDto? prior, EmployeeDto saved, CancellationToken ct) { await inner.SynchronizeAsync(prior, saved, ct); throw fault; }
    }
    private sealed class FailAfterNotification(IEmployeeRepository inner, Exception fault) : IEmployeeRepository
    {
        public Task<EmployeePreviewRow?> GetPreviewAsync(int id, CancellationToken ct) => inner.GetPreviewAsync(id, ct);
        public Task<EmployeeDto?> GetAsync(int id, CancellationToken ct) => inner.GetAsync(id, ct);
        public Task AuthorizeAsync(int? actor, CancellationToken ct) => inner.AuthorizeAsync(actor, ct);
        public Task<EmployeeDto?> GetForUpdateAsync(int id, CancellationToken ct) => inner.GetForUpdateAsync(id, ct);
        public Task<EmployeeDto> CreateAsync(EmployeeChanges values, int? actor, CancellationToken ct) => inner.CreateAsync(values, actor, ct);
        public Task<EmployeeDto> PatchAsync(int id, EmployeeChanges values, int? actor, CancellationToken ct) => inner.PatchAsync(id, values, actor, ct);
        public Task<bool> DeleteAsync(int id, CancellationToken ct) => inner.DeleteAsync(id, ct);
        public Task ValidateReferencesAsync(int? id, EmployeeChanges values, EmployeeDto? prior, int? actor, CancellationToken ct) => inner.ValidateReferencesAsync(id, values, prior, actor, ct);
        public async Task NotifyManagerAssignedAsync(EmployeeDto? prior, EmployeeDto saved, int? actor, CancellationToken ct) { await inner.NotifyManagerAssignedAsync(prior, saved, actor, ct); throw fault; }
    }
}
