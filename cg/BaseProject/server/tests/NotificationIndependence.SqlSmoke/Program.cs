using System.Text.RegularExpressions;
using Dapper;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.Notifications;
using ptsOffice.Api.Configuration;

// Isolated canonical SQL subset: intentionally does not create Employee/Department.
// Requires a NEW empty disposable database; never run against an application database.
if (Environment.GetEnvironmentVariable("PTS_TEST_DISPOSABLE_SQL") != "1" || args.Length != 1)
    throw new InvalidOperationException("Set PTS_TEST_DISPOSABLE_SQL=1 and pass the repository database folder.");
var connectionString = Environment.GetEnvironmentVariable("ConnectionStrings__DefaultConnection")
    ?? throw new InvalidOperationException("Set the isolated test connection string.");
var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
{
    ["ConnectionStrings:DefaultConnection"] = connectionString,
    ["Application:Code"] = "PTS_OFFICE_EMPLOYEE",
    ["Application:Name"] = "PTS Office Employee",
    ["Notifications:ModuleRoutes:inventory"] = "Inventory"
}).Build();
var connections = new SqlConnectionFactory(config);
await using var db = new SqlConnection(connectionString);
await db.OpenAsync();
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.objects WHERE is_ms_shipped=0 AND type IN ('U','V','P','FN','IF','TF','TR');") == 0,
    "Fixture requires an empty database.");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables WHERE name IN ('Employee','Department');") == 0,
    "Business tables must be absent.");
string[] files = [
    "Functions/001_fn_IsSingleJsonValue.sql", "Tables/006_AppSettings.sql", "Tables/013_Roles.sql",
    "Tables/017_Users.sql", "Tables/UserRoles.sql", "Tables/UserSessions.sql", "Tables/AppUserPreferences.sql",
    "Tables/004_AppNotifications.sql", "Tables/022_AppNotificationPushSubscriptions.sql", "Tables/023_AppNotificationRecipients.sql",
    "Tables/AppNotificationHistory.sql", "Tables/AppNotificationOutbox.sql", "Tables/AppNotificationSignals.sql",
    "Tables/AppNotificationOperations.sql", "Tables/AppNotificationDrafts.sql", "Tables/AppNotificationPolicyVersions.sql",
    "Tables/AppNotificationWorkspacePolicies.sql", "TableFunctions/NotificationUserState.sql", "TableFunctions/NotificationPushCandidates.sql",
    "Views/NotificationRecipientGridRows.sql", "Views/NotificationPublishedGridRows.sql", "Views/NotificationAdminRecipientRows.sql",
    "Views/NotificationAdminActivityRows.sql", "SeedData/032_NotificationWorkspacePolicies.sql"
];
foreach (var file in files)
{
    var source = await File.ReadAllTextAsync(Path.Combine(args[0], file));
    foreach (var batch in Regex.Split(source, @"^\s*GO\s*$", RegexOptions.Multiline | RegexOptions.IgnoreCase))
        if (!string.IsNullOrWhiteSpace(batch)) await db.ExecuteAsync(batch);
}
var hash = new PasswordHasher<string>().HashPassword("fixture", Guid.NewGuid().ToString());
var users = (await db.QueryAsync<int>("""
    INSERT dbo.Users(UserCode,DisplayName,PasswordHash,ActivatedUtc,IsSignInAllowed,IsActive)
    OUTPUT INSERTED.UserId
    VALUES ('FIXTURE_ADMIN','Fixture Admin',@Hash,SYSUTCDATETIME(),1,1),
           ('FIXTURE_USER','Independent user',@Hash,SYSUTCDATETIME(),1,1),
           ('FIXTURE_BLOCKED','Blocked user',@Hash,SYSUTCDATETIME(),0,1),
           ('FIXTURE_PENDING','Pending user',NULL,NULL,1,1);
    """, new { hash })).ToArray();
// Identify by code rather than relying on INSERT OUTPUT ordering.
var admin = await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='FIXTURE_ADMIN'");
var user = await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='FIXTURE_USER'");
var blocked = await db.ExecuteScalarAsync<int>("SELECT UserId FROM dbo.Users WHERE UserCode='FIXTURE_BLOCKED'");
Check(users.Length == 4, "Fixture account creation failed.");
var role = await db.ExecuteScalarAsync<int>("INSERT dbo.Roles(Code,Name) OUTPUT INSERTED.Id VALUES('ADMIN','Administrator');");
await db.ExecuteAsync("INSERT dbo.UserRoles(UserId,RoleId,AssignedByUserId) VALUES(@admin,@role,@admin);", new { admin, role });
var scopes = new NotificationModuleScope(config);
var actions = new NotificationActions(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections), connections, config, scopes);
var operations = new NotificationOperations(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections), connections, actions,
    new NotificationSubscriptions(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections), new EphemeralDataProtectionProvider(), config, ApplicationIdentity.FromConfiguration(config)),
    new NotificationPolicy(config), new NotificationAudienceRules(), scopes);
var ct = CancellationToken.None;
Check(scopes.IsSupported("Inventory") && !scopes.IsSupported("Employee") && scopes.FromPath("/API/INVENTORY/123/") == "Inventory", "Module registration failed.");
var preview = await operations.PreviewAudience(null, null, null, null, true, ct);
Check(preview.Select(x => x.UserId).Order().SequenceEqual(new[] { admin, user }.Order()), "Inactive or blocked account leaked, or independent account missing.");
var rolePreview = await operations.PreviewAudience(null, null, [role], null, false, ct);
Check(rolePreview.Count == 1 && rolePreview[0].UserId == admin && rolePreview[0].IsAdministrator, "Role preview failed.");
var options = await operations.AudienceOptions("users", "Independent", 0, 25, null, null, ct);
Check(options.TotalCount == 1 && options.Items[0].Id == user, "Independent user lookup failed.");
await Reject(() => operations.PreviewAudience(null, [1], null, null, false, ct));
await Reject(() => operations.AudienceOptions("departments", "", 0, 25, null, null, ct));
var notice = new NotificationPublish(Guid.NewGuid(), "OfficeAnnouncement", "Normal", false, [user], null, null,
    LockMode: "None", Subject: "Independent notice", CustomMessage: "Fixture only");
var id = await operations.Publish(notice, "Fixture", ct, admin);
Check(id == await operations.Publish(notice, "Fixture", ct, admin), "Idempotent retry failed.");
await Reject(() => operations.Publish(notice with { UserIds = [blocked], EventId = Guid.NewGuid() }, "Fixture", ct, admin));
Check(await actions.Detail(user, id, ct) is not null && await actions.Detail(admin, id, ct) is null, "Recipient isolation failed.");
await new NotificationSchedule(new ptsOffice.Api.Infrastructure.Database.DbExecutor(connections)).Advance(100, ct);
Check(await operations.Remind(id, user, admin, ct), "Independent user reminder failed.");
Check(!await operations.Remind(id, user, admin, ct), "Reminder cooldown failed.");
var critical = new NotificationPublish(Guid.NewGuid(), "Acknowledgement", "CriticalL1", false, [user], null, DateTimeOffset.UtcNow.AddHours(2),
    LockMode: "ModuleWriteLock", Subject: "Inventory lock", CustomMessage: "Fixture only",
    ExpectedPolicyVersion: "workspace-l1-v1", LockModule: "Inventory");
await Reject(() => operations.Publish(critical with { LockModule = "Unregistered" }, "Fixture", ct, admin));
var lockId = await operations.Publish(critical, "Fixture", ct, admin);
Check(await actions.HasApplicationLock(user, true, ct, "Inventory") && !await actions.HasApplicationLock(user, false, ct, "Inventory") &&
    !await actions.HasApplicationLock(user, true, ct, "Other"), "Module scope enforcement failed.");
var item = await actions.Detail(user, lockId, ct) ?? throw new InvalidOperationException("Lock notification missing.");
Check(await actions.Apply(user, lockId, "Acknowledge", Guid.NewGuid(), item.Version, null, ct), "Acknowledgement failed.");
Check(!await actions.HasApplicationLock(user, true, ct, "Inventory"), "Lock not released.");
Check(await db.ExecuteScalarAsync<int>("SELECT COUNT(*) FROM sys.tables WHERE name IN ('Employee','Department');") == 0, "Business table introduced.");
Console.WriteLine("PASS: isolated common notification repository, user/role audience, publish, schedule, reminder, scope and acknowledgement with no Employee/Department tables.");

static void Check(bool condition, string message)
{
    if (!condition) throw new InvalidOperationException(message);
}

static async Task Reject(Func<Task> operation)
{
    try { await operation(); }
    catch (ApiProblem) { return; }
    throw new InvalidOperationException("Expected rejection.");
}
