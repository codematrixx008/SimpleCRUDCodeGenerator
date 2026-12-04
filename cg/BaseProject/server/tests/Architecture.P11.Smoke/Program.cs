// P11 SQL-free source smoke tests. Must be executed with .NET 8; presence != PASS.
using System.Security.Claims;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using ptsOffice.Api.Modules.ApplicationLogs;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Configuration;
using ptsOffice.Api.Modules.Auth;
using ptsOffice.Api.Modules.Users;

int passed=0;
void Check(bool ok, string name)
{
    if (!ok) throw new InvalidOperationException("FAIL " + name);
    passed++;
    Console.WriteLine("PASS " + name);
}
var account=new FakeAccountStore();
var audit=new FakeSecurity();
var credentials=new FakePassword();
var app=new AuthService(account,audit,credentials,Options.Create(new AuthSessionOptions()));
var invalid=await app.LoginAsync(new AuthLoginCommand("", "short", false, "Unknown"),default);
Check(invalid is null && account.Lookups==0 && audit.FailedLogins==0,"invalid login shape avoids SQL/lockout");
account.LoginAccount=new Account(7,"user7","User Seven","hash") { Roles = [new(11,"ADMIN","Administrator"), new(15,"HR","Human Resources")] };
var rejected=await app.LoginAsync(new AuthLoginCommand(" user7 ","bad-password-123", false,"Chrome / Windows"),default);
Check(rejected is null && account.LastLookup=="user7" && audit.FailedLogins==1,"wrong password records existing failure event");
credentials.Accept=true;
var logged=await app.LoginAsync(new AuthLoginCommand(" user7 ","correct-password-123",true,"Edge / Windows"),default);
Check(logged is not null && logged.UserId==7 && logged.UserCode=="user7","validated login yields expected public identity");
Check(logged is not null && logged.Roles.Select(r => r.RoleId).SequenceEqual([11,15]), "login preserves all assigned roles");
Check(logged is not null && logged.ExpiresUtc-logged.CreatedUtc==TimeSpan.FromDays(7) &&
    account.AbsoluteExpiry-account.Created==TimeSpan.FromDays(30) && account.DeviceLabel=="Edge / Windows",
    "remember-me session window and absolute cap unchanged");
Check(typeof(AuthLoginSession).GetProperty("PasswordHash") is null && typeof(AuthLoginSession).GetProperty("Account") is null,
    "login session result does not expose password hash");
account.AllowSession=false;
var denied=await app.LoginAsync(new AuthLoginCommand("user7","correct-password-123",false,"Unknown"),default);
Check(denied is null,"SQL session denial is invalid login, not cookie issuance");
await app.RevokeSessionAsync(7,logged!.SessionId,default);
Check(account.RevokedUser==7 && account.RevokedId==logged.SessionId,"session revoke delegates unchanged user/session ids");
Check(await app.ActivateAsync("token","short",default)==AuthPasswordOutcome.InvalidPassword,
    "activation rejects short password before using token or database");
Check(await app.ActivateAsync("bad","correct-password-123",default)==AuthPasswordOutcome.InvalidToken &&
    account.ActivationAttempts==0,"activation invalid token is not consumed");
var token=new string('a',43);
Check(await app.ActivateAsync(token,"correct-password-123",default)==AuthPasswordOutcome.Succeeded &&
    account.ActivationAttempts==1 && account.ActivationHash?.Length==32 && credentials.LastPurpose=="activation",
    "activation uses SHA256 token and original hash context");
Check(await app.ResetPasswordAsync("bad","correct-password-123",default)==AuthPasswordOutcome.InvalidToken &&
    audit.ResetAttempts==0,"reset rejects malformed token before DB");
Check(await app.ResetPasswordAsync(token,"correct-password-123",default)==AuthPasswordOutcome.Succeeded &&
    audit.ResetAttempts==1 && audit.ResetHash?.Length==32 && credentials.LastPurpose=="reset",
    "reset uses original token and hash semantics");
var roles=new FakeRoles();
var roleService=new UserRoleService(roles);
var assigned=await roleService.AssignAsync(new AssignUserRoleCommand(7,2,18),default);
Check(assigned.UserId==7 && roles.LastUser==7 && roles.LastRole==2 && roles.LastActor==18,
    "role assign preserves target, role, authenticated actor and typed result");
var count=await roleService.RemoveAsync(new RemoveUserRolesCommand(7,[4,5],18),default);
Check(count==2 && roles.Deleted!.SequenceEqual([4,5]) && roles.LastActor==18,
    "role remove preserves assignment list and actor");
var maintenanceStore=new FakeMaintenance();
var delivery=new FakeDelivery();
var cli=new AccountMaintenanceService(maintenanceStore,credentials,delivery);
try
{
    await cli.SeedDemoAsync("short",default);
    throw new InvalidOperationException("FAIL invalid demo password accepted");
}
catch (InvalidOperationException e) when (e.Message.Contains("Auth__DemoSeedPassword"))
{ Check(maintenanceStore.DemoRuns==0,"CLI demo invalid input stops before database"); }
var activated=await cli.SeedDemoAsync("correct-password-123",default);
Check(activated.SequenceEqual(["demo1"]) && credentials.LastPurpose=="demo" && maintenanceStore.DemoRuns==1,
    "CLI demo password hash context and result preserved");
Check(await cli.BootstrapAsync("bootstrap", "correct-password-123",default) &&
    credentials.LastPurpose=="bootstrap" && maintenanceStore.BootstrapCode=="bootstrap",
    "CLI bootstrap hash context and supplied code preserved");
Check(await cli.ResendActivationAsync("missing",default)==ActivationResendOutcome.AccountNotFound,
    "CLI resend nonexisting code remains not-found");
maintenanceStore.UserId=16;
Check(await cli.ResendActivationAsync("user",default)==ActivationResendOutcome.DeliveryFailed &&
    delivery.LastUser==16,"CLI resend failed delivery distinguished from missing account");
delivery.Deliver=true;
Check(await cli.ResendActivationAsync("user",default)==ActivationResendOutcome.Sent,
    "CLI resend successful delivery unchanged");

ClaimsPrincipal Principal(int id, string scheme, params (int Id,string Code)[] roles)
{
    var claims = new List<Claim> { new("pts_user_id",id.ToString()) };
    foreach (var role in roles)
    {
        claims.Add(new Claim(AccountRoleClaims.RoleIdClaim,role.Id.ToString()));
        claims.Add(new Claim(ClaimTypes.Role,role.Code));
    }
    return new ClaimsPrincipal(new ClaimsIdentity(claims,scheme));
}
var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
{
    ["UserManagement:Enabled"]="true", ["UserManagement:AllowedUserIds:0"]="99",
    ["UserManagement:AllowedRoleIds:0"]="15", ["UserManagement:AllowedRoleCodes:0"]="ADMIN",
    ["ApplicationLogViewer:Enabled"]="true", ["ApplicationLogViewer:AllowedRoleCodes:0"]="ADMIN"
}).Build();
var gate = new UserManagementAccess(config);
var viewer = new ApplicationLogsAccess(config);
var admin = Principal(7,"EmployeeSession",(11,"ADMIN"),(15,"HR"));
var hr = Principal(8,"EmployeeSession",(15,"HR"));
var noRoles = Principal(9,"EmployeeSession");
Check(admin.GetRoleIds().SequenceEqual([11,15]) && admin.HasAllRoleCodes(["ADMIN","HR"]) && admin.IsInRole("ADMIN"), "multiple local claims and standard .NET role check");
Check(gate.CanManage(admin) && gate.CanManage(hr) && gate.CanManage(Principal(99,"EmployeeSession")), "OR semantics for ID, role ID, and role code");
Check(!gate.CanManage(noRoles) && !gate.CanManage(Principal(7,"Bearer",(11,"ADMIN"))) && !gate.CanManage(new ClaimsPrincipal()), "unrelated JWT, no roles and anonymous denied");
Check(!new UserManagementAccess(new ConfigurationBuilder().Build()).CanManage(admin), "disabled feature denies even ADMIN");
Check(viewer.CanView(admin) && !viewer.CanView(hr), "viewer has independent role allowlist");
gate.RequireOperatorWrite(admin);
gate.RequireOperatorWrite(Principal(99,"EmployeeSession"));
try { gate.RequireOperatorWrite(hr); throw new Exception("Delegated role writes must fail"); }
catch (ApiProblem e) when (e.Status==403) { Check(true,"delegated role cannot escalate privileges"); }
Check(!gate.CanManage(Principal(7,"EmployeeSession")), "rebuilt principal after removal has no inherited ADMIN grant");

Console.WriteLine($"P11 SQL-free contract tests: {passed} PASS (only when executed)");

sealed class FakePassword : IPasswordCredentials
{
    public bool Accept;
    public string LastPurpose="";
    public bool Verify(string accountCode,string passwordHash,string password)=>Accept;
    public string Hash(string context,string password) { LastPurpose=context; return "hashed-"+context; }
}
sealed class FakeAccountStore : IAccountRepository
{
    public Account? LoginAccount;
    public int Lookups;
    public int ActivationAttempts;
    public bool AllowSession=true;
    public string? LastLookup;
    public string? DeviceLabel;
    public DateTime Created,AbsoluteExpiry;
    public int RevokedUser;
    public Guid RevokedId;
    public byte[]? ActivationHash;
    public Task<Account?> FindLogin(string code,CancellationToken ct)
    {Lookups++;LastLookup=code;return Task.FromResult(LoginAccount);}
    public Task<bool> CreateSession(Account account,Guid id,bool remember,DateTime created,DateTime expires,DateTime absolute,
        CancellationToken ct,string? deviceLabel=null)
    { Created=created;AbsoluteExpiry=absolute;DeviceLabel=deviceLabel;return Task.FromResult(AllowSession); }
    public Task RevokeSession(int userId,Guid sessionId,CancellationToken ct)
    {RevokedUser=userId;RevokedId=sessionId;return Task.CompletedTask;}
    public Task<bool> Activate(byte[] hash,string passwordHash,CancellationToken ct)
    {ActivationAttempts++;ActivationHash=hash;return Task.FromResult(true);}
    public Task<AccountActivation?> IssueActivation(int employeeId,byte[] hash,CancellationToken ct)
        =>Task.FromResult<AccountActivation?>(null);
    public Task SetDeliveryStatus(long activationId,bool delivered,CancellationToken ct)=>Task.CompletedTask;

    public Task<int?> FindUserId(string userCode, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<string[]> ActivateDemoAccounts(string passwordHash, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<bool> Bootstrap(string code, string passwordHash, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeSecurity : IUserSecurityRepository
{
    public int FailedLogins,ResetAttempts;
    public byte[]? ResetHash;
    public Task LoginFailed(string code,CancellationToken ct) {FailedLogins++;return Task.CompletedTask;}
    public Task<bool> ConsumeReset(byte[] hash,string passwordHash,CancellationToken ct)
    {ResetAttempts++;ResetHash=hash;return Task.FromResult(true);}

    public Task<UserSecurityDto?> GetAsync(int id, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<int> Apply(int id, int actor, UserSecurityAction input, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task Record(int id, int? actor, string action, string result, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<PasswordResetIssue> IssueReset(int id, int actor, byte[] hash, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task ResetDelivery(int resetId, int id, int actor, bool delivered, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeRoles : IUserRoleRepository
{
    public int LastUser,LastRole,LastActor;
    public int[]? Deleted;
    public Task<UserRoleDto> Assign(int userId,int roleId,int actor,CancellationToken ct)
    {LastUser=userId;LastRole=roleId;LastActor=actor;
     return Task.FromResult(new UserRoleDto(1,userId,roleId,actor,DateTime.UtcNow));}
    public Task<int> Remove(int userId,int[] ids,int actor,CancellationToken ct)
    {LastUser=userId;LastActor=actor;Deleted=ids;return Task.FromResult(ids.Length);}
}

sealed class FakeMaintenance : IAccountRepository
{
    public int DemoRuns;
    public string? BootstrapCode;
    public int? UserId;
    public Task<string[]> ActivateDemoAccounts(string passwordHash,CancellationToken ct)
    { DemoRuns++;return Task.FromResult(new[]{"demo1"}); }
    public Task<bool> Bootstrap(string code,string passwordHash,CancellationToken ct)
    { BootstrapCode=code;return Task.FromResult(true); }
    public Task<int?> FindUserId(string userCode,CancellationToken ct)
        => Task.FromResult(UserId);

    public Task<Account?> FindLogin(string code, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<bool> CreateSession(Account account, Guid sessionId, bool rememberMe, DateTime createdUtc, DateTime expiresUtc, DateTime absoluteExpiresUtc, CancellationToken ct, string? deviceLabel = null) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task RevokeSession(int userId, Guid sessionId, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<bool> Activate(byte[] hash, string passwordHash, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task<AccountActivation?> IssueActivation(int userId, byte[] hash, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
    public Task SetDeliveryStatus(long activationId, bool delivered, CancellationToken ct) => throw new NotSupportedException("Unexpected repository operation in this test.");
}
sealed class FakeDelivery : IAccountActivationDelivery
{
    public int LastUser;
    public bool Deliver;
    public Task<bool> SendForUser(int employeeId,CancellationToken ct)
    { LastUser=employeeId;return Task.FromResult(Deliver); }
}
