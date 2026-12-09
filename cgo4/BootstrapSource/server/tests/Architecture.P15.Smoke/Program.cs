// P15 SQL-free port/orchestration smoke tests; execute using .NET 8 after restoring dependencies.
// Does NOT certify cookie/CSRF/owner behavior or live notification SQL/SignalR/file/queue operations.
using Microsoft.Extensions.Configuration;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Modules.ApplicationLogs;
using ptsOffice.Api.Modules.Notifications;

var assertions = 0;
void Check(bool ok, string message)
{
    if (!ok) throw new InvalidOperationException("FAIL: " + message);
    assertions++;
    Console.WriteLine("PASS: " + message);
}

// Interfaces expose no HTTP/SQL provider types; concrete Data implementations remain assignable.
Check(typeof(IApplicationLogRepository).IsAssignableFrom(typeof(ApplicationLogRepository)), "Application Logs uses a query port");
Check(typeof(INotificationInboxStore).IsAssignableFrom(typeof(NotificationActions)), "NotificationActions owns inbox SQL");
Check(typeof(INotificationPushSubscriptions).IsAssignableFrom(typeof(NotificationSubscriptions)), "subscription SQL remains in Data");
Check(typeof(INotificationOperationsStatus).IsAssignableFrom(typeof(NotificationOperations)), "operator SQL status has a read port");
Check(typeof(IDatabaseReadinessProbe).IsAssignableFrom(typeof(SqlDatabaseReadinessProbe)), "readiness SQL is in host adapter");

var inboxStore = new FakeInbox();
INotificationInboxService inbox = new NotificationInboxService(inboxStore);
Check(inbox.GateEnabled && (await inbox.Summary(52, default)).MaxId == 719, "inbox summary forwards same authenticated user");
Check(inboxStore.LastUserId == 52, "inbox actor never substituted");
await inbox.MarkAll(52, 719, DateTimeOffset.UnixEpoch, default);
Check(inboxStore.LastMaxId == 719 && inboxStore.LastUserId == 52, "read-all snapshot forwarded intact");
var version = new byte[] { 1,2,3,4,5,6,7,8 };
var operationId = Guid.NewGuid();
Check(await inbox.Apply(52, 7, "Acknowledge", operationId, version, null, default, "valid note"), "inbox write result preserved");
Check(ReferenceEquals(inboxStore.LastVersion, version) && inboxStore.LastOperationId == operationId
    && inboxStore.LastNote == "valid note", "version, idempotency ID, and normalized note passed unchanged");

var pushStore = new FakePush();
INotificationPushService push = new NotificationPushService(pushStore);
var subscription = new BrowserPushSubscription("https://fcm.googleapis.com/test", "key", "auth");
await push.Subscribe(52, Guid.Empty, subscription, default);
Check(ReferenceEquals(pushStore.LastSubscription, subscription), "push subscription passed without reserialization");
Check(!push.Enabled && push.PublicKey == "test-public-key", "push availability/config exposed unchanged");
await push.Unsubscribe(52, Guid.Empty, subscription.Endpoint, default);
Check(pushStore.DisabledEndpoint == subscription.Endpoint, "push endpoint disable passes exact value");

// Alerts are an application concern, but the original config clamps/order/boundary rules remain.
var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string,string?>
{
    ["Notifications:Alerts:FailedJobs"] = "2", ["Notifications:Alerts:OldestDueSeconds"] = "90"
}).Build();
var operations = new NotificationOperationsService(new FakeOperations(), config);
var snapshot = await operations.ReadStatus(default);
Check(snapshot.Alerts.Count == 3, "failed-channel, overdue-channel and schedule alerts preserved");
Check(snapshot.Alerts[0] == new NotificationOperationalAlert("Email", "FailedJobs", 2, 2), "inclusive failed threshold");
Check(snapshot.Alerts[1] == new NotificationOperationalAlert("Email", "OldestDueSeconds", 90, 90), "inclusive aging threshold");
Check(snapshot.Alerts[2] == new NotificationOperationalAlert("Schedule", "OldestDueSeconds", 91, 90), "schedule alert");
Console.WriteLine($"P15: {assertions} SQL-free assertions passed (only when actually executed with .NET 8).");

internal sealed class FakeInbox : INotificationInboxStore
{
    public bool GateEnabled => true;
    public int LastUserId {get;private set;}
    public long LastMaxId {get;private set;}
    public byte[]? LastVersion {get;private set;}
    public Guid LastOperationId {get;private set;}
    public string? LastNote {get;private set;}
    public Task<NotificationView?> Gate(int userId, CancellationToken ct) => Task.FromResult<NotificationView?>(null);
    public Task<(long Unread, long MaxId, DateTimeOffset SnapshotUtc)> Summary(int userId, CancellationToken ct)
    { LastUserId=userId; return Task.FromResult((1L,719L,DateTimeOffset.UnixEpoch)); }
    public Task<(IReadOnlyList<NotificationView> Rows, long Total)> List(int userId, long? before,int limit,string bucket,bool unread,CancellationToken ct)
        => Task.FromResult(((IReadOnlyList<NotificationView>)Array.Empty<NotificationView>(),0L));
    public Task<NotificationView?> Detail(int userId,long id,CancellationToken ct) => Task.FromResult<NotificationView?>(null);
    public Task<bool> Apply(int userId,long id,string action,Guid operationId,byte[] version,int? minutes,CancellationToken ct,string? note=null)
    { LastUserId=userId;LastVersion=version;LastOperationId=operationId;LastNote=note;return Task.FromResult(true); }
    public Task<bool> CanOpenPush(int userId,Guid eventId,CancellationToken ct) => Task.FromResult(false);
    public Task<IReadOnlyList<NotificationHistoryEntry>?> History(int userId,long id,CancellationToken ct)
        => Task.FromResult<IReadOnlyList<NotificationHistoryEntry>?>(null);
    public Task MarkAll(int userId,long maxId,DateTimeOffset cutoff,CancellationToken ct)
    {LastUserId=userId;LastMaxId=maxId;return Task.CompletedTask;}
}
internal sealed class FakePush : INotificationPushSubscriptions
{
    public bool Enabled => false;
    public string? PublicKey => "test-public-key";
    public BrowserPushSubscription? LastSubscription {get;private set;}
    public string? DisabledEndpoint {get;private set;}
    public Task Save(int userId,Guid sessionId,BrowserPushSubscription subscription,CancellationToken ct)
    {LastSubscription=subscription;return Task.CompletedTask;}
    public Task<bool> RequiresRenewal(int userId,string endpoint,CancellationToken ct)=>Task.FromResult(true);
    public Task Disable(int userId,Guid sessionId,string endpoint,CancellationToken ct)
    {DisabledEndpoint=endpoint;return Task.CompletedTask;}
}
internal sealed class FakeOperations : INotificationOperationsStatus
{
    public Task<NotificationOperationalStatus> Status(CancellationToken ct) => Task.FromResult(new NotificationOperationalStatus(
        new [] {new NotificationWorkCount("Email","Failed",2,90,0),new NotificationWorkCount("Email","Pending",1,15,0)},
        Array.Empty<NotificationFailedWork>(),new NotificationScheduleLag(1,91)));
}
