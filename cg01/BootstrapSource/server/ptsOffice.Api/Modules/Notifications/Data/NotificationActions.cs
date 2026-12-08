using System.Data.Common;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Notifications;

public sealed record NotificationView(long NotificationId, string EventType, string MessageKey, string Severity,
    string PanelKey, int? RelatedEntityTypeId, string? RelatedEntityId, string? RelatedEntityName, bool IsMandatory, DateTimeOffset CreatedUtc,
    DateTimeOffset StartsUtc, DateTimeOffset? ExpiresUtc, DateTimeOffset? ReadUtc, DateTimeOffset? PostponedUntilUtc,
    byte PostponeCount, string State, byte[] Version, string PolicyVersion, byte MaxPostpones,
    bool Allow15, bool Allow60, byte MessageVersion, DateTimeOffset EvaluatedUtc, string LockMode, string? Subject,
    string? CustomMessage, string? Category, int? SenderUserId, string? LockModule);
public sealed record NotificationHistoryEntry(string ActionName, DateTimeOffset OccurredUtc, byte? PostponeMinutes, string? Note, int? ActorUserId);

public sealed class NotificationActions(DbExecutor commands, SqlConnectionFactory connections, IConfiguration configuration, NotificationModuleScope moduleScopes) : INotificationInboxStore
{
    private const string Fields = """
        NotificationId,EventType,MessageKey,Severity,PanelKey,RelatedEntityTypeId,RelatedEntityId,RelatedEntityName,IsMandatory,
        TODATETIMEOFFSET(CreatedUtc,'+00:00') CreatedUtc,TODATETIMEOFFSET(StartsUtc,'+00:00') StartsUtc,
        TODATETIMEOFFSET(ExpiresUtc,'+00:00') ExpiresUtc,TODATETIMEOFFSET(ReadUtc,'+00:00') ReadUtc,
        TODATETIMEOFFSET(PostponedUntilUtc,'+00:00') PostponedUntilUtc,PostponeCount,State,RowVersion Version,PolicyVersion,MaxPostpones,Allow15,Allow60,MessageVersion,TODATETIMEOFFSET(@Now,'+00:00') EvaluatedUtc,LockMode,Subject,CustomMessage,Category,SenderUserId,LockModule
        """;
    private const string Source = "dbo.NotificationUserState(@UserId,@Now)";
    private const string Active = "State NOT IN ('Resolved','Closed','Expired','Postponed')";
    private const string Blocking = "IsMandatory=1 AND State='ActionRequired'";
    private const string Priority = "Priority DESC,StartsUtc,NotificationId";
    private const string CurrentTime = "DECLARE @Now DATETIME2(3) = SYSUTCDATETIME();\n";

    public bool GateEnabled => moduleScopes.LegacyModule is not null && configuration.GetValue("Notifications:EnforceLegacyGate", configuration.GetValue("Notifications:EnforceEmployeeGate", false));

    public async Task CheckModuleWrite(DbConnection db, DbTransaction tx, int? userId, string module, CancellationToken ct)
    {
        if (userId is not > 0)
            return;
        var blocked = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<long?>(CurrentTime + $"""
            SELECT TOP(1) NotificationId FROM {Source} WHERE {Blocking} AND (LockMode IN ('ApplicationFullLock','ApplicationWriteLock')
                OR (LockMode='Legacy' AND @LegacyEnabled=1 AND @Module=@LegacyModule)
                OR (LockMode='ModuleWriteLock' AND LockModule=@Module)) ORDER BY {Priority};
            """, new
        {
            userId, LegacyEnabled = GateEnabled, module, LegacyModule = moduleScopes.LegacyModule
        });
        if (blocked.HasValue)
            throw new ApiProblem(403, "A notification requires acknowledgement before changing records in this module.",
                code: "NOTIFICATION_ACTION_REQUIRED");
    }

    public async Task<NotificationView?> Gate(int userId, CancellationToken ct)
    {
        return await commands.QuerySingleOrDefaultAsync<NotificationView>(CurrentTime + $"""
            SELECT TOP(1) {Fields} FROM {Source} WHERE {Blocking} AND (LockMode<>'Legacy' OR @LegacyEnabled=1)
            ORDER BY CASE LockMode WHEN 'ApplicationFullLock' THEN 0 WHEN 'ApplicationWriteLock' THEN 1 ELSE 2 END,{Priority};
            """, new
        {
            userId, LegacyEnabled = GateEnabled
        }, ct: ct);
    }

    public async Task<bool> HasApplicationLock(int userId, bool write, CancellationToken ct, string? module = null)
    {
        return await commands.ExecuteScalarAsync<bool>(CurrentTime + $"""
            SELECT CONVERT(bit, CASE WHEN EXISTS (SELECT 1 FROM {Source}
                WHERE {Blocking} AND (LockMode='ApplicationFullLock'
                    OR (@Write=1 AND LockMode='ApplicationWriteLock')
                    OR (@Write=1 AND @Module IS NOT NULL AND LockMode='ModuleWriteLock' AND LockModule=@Module))) THEN 1 ELSE 0 END);
            """, new { userId, write, module }, ct: ct);
    }

    public async Task<(long Unread, long MaxId, DateTimeOffset SnapshotUtc)> Summary(int userId, CancellationToken ct)
    {
        return await commands.QuerySingleAsync<(long, long, DateTimeOffset)>(CurrentTime + $"""
            SELECT COUNT_BIG(CASE WHEN ReadUtc IS NULL AND {Active} THEN 1 END),
                COALESCE(MAX(NotificationId),0),TODATETIMEOFFSET(@Now,'+00:00')
            FROM {Source};
            """, new
        {
            userId
        }, ct: ct);
    }

    public async Task<(IReadOnlyList<NotificationView> Rows, long Total)> List(int userId, long? before, int limit, string bucket, bool unread, CancellationToken ct)
    {
        var filter = bucket switch
        {
            "history" => "(ReadUtc IS NOT NULL AND State NOT IN ('ActionRequired','Postponed')) OR State IN ('Resolved','Closed','Expired')",
            "needs-action" => "State='ActionRequired'",
            "postponed" => "State='Postponed'",
            _ => Active
        };
        await using var db = connections.Create();
        using var result = await db.QueryMultipleAsync(new CommandDefinition(CurrentTime + $"""
            SELECT COUNT_BIG(*) FROM {Source} WHERE ({filter}) AND (@Unread=0 OR ReadUtc IS NULL);
            SELECT TOP(@Limit) {Fields} FROM {Source}
            WHERE ({filter}) AND (@Before IS NULL OR NotificationId < @Before)
                AND (@Unread=0 OR ReadUtc IS NULL)
            ORDER BY NotificationId DESC;
            """, new
        {
            userId,
            before,
            limit,
            unread
        }, cancellationToken: ct));
        var total = await result.ReadSingleAsync<long>();
        return ((await result.ReadAsync<NotificationView>()).AsList(), total);
    }

    public async Task<NotificationView?> Detail(int userId, long id, CancellationToken ct)
    {
        return await commands.QuerySingleOrDefaultAsync<NotificationView>(CurrentTime + $"""
            SELECT {Fields} FROM {Source} WHERE NotificationId=@Id;
            """, new
        {
            userId,
            id
        }, ct: ct);
    }

    public async Task<bool> Apply(int userId, long id, string action, Guid operationId, byte[] version,
        int? minutes, CancellationToken ct, string? note = null)
    {
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        var now = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<DateTime>("SELECT CAST(SYSUTCDATETIME() AS DATETIME2(3))");
        var args = new
        {
            userId,
            id,
            now,
            action,
            operationId,
            minutes,
            note
        };
        var row = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<NotificationView>($"""
            SELECT {Fields} FROM {Source} WHERE NotificationId=@Id;
            """, args);
        if (row is null)
            return false;
        var recorded = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<(string? Action, byte? PostponeMinutes, string? Note)>("""
            SELECT ActionName,PostponeMinutes,Note FROM dbo.AppNotificationHistory
            WHERE NotificationId=@Id AND UserId=@UserId AND OperationId=@OperationId;
            """, args);
        if (recorded.Action is not null)
        {
            if (recorded.Action != action || recorded.PostponeMinutes != minutes || !string.Equals(recorded.Note, note, StringComparison.Ordinal))
                throw new ApiProblem(409, "This action request has already been used.");
            return true;
        }
        if (action == "Read" && row.ReadUtc.HasValue)
            return true;
        if (!row.Version.SequenceEqual(version))
            throw new ApiProblem(409, "This notification changed. Refresh and try again.", code: "ROW_VERSION_CONFLICT");
        if (row.State is "Resolved" or "Closed" or "Expired")
            throw new ApiProblem(409, "This notification is no longer active.");

        var change = action switch
        {
            "Read" => "ReadUtc=@Now",
            "Seen" => "SeenUtc=COALESCE(SeenUtc,@Now)",
            "Click" => "ClickedUtc=COALESCE(ClickedUtc,@Now),SeenUtc=COALESCE(SeenUtc,@Now)",
            "Acknowledge" when row.PanelKey == "Acknowledgement" => "ResolvedUtc=@Now,ReadUtc=COALESCE(ReadUtc,@Now),PostponedUntilUtc=NULL",
            "Close" when !row.IsMandatory => "ClosedUtc=@Now,PostponedUntilUtc=NULL",
            "Postpone" when row.LockMode != "ApplicationFullLock" && row.State == "ActionRequired" && row.PostponeCount < row.MaxPostpones
                && ((minutes == 15 && row.Allow15) || (minutes == 60 && row.Allow60))
                && (row.ExpiresUtc is null || row.ExpiresUtc.Value.UtcDateTime > now.AddMinutes(minutes.Value)) =>
                "PostponedUntilUtc=DATEADD(minute,@Minutes,@Now),PostponeCount=PostponeCount+1",
            _ => throw new ApiProblem(422, "This action is unavailable for the notification.")
        };
        if (action is "Seen" or "Click")
        {
            var already = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<bool>("""
                SELECT CAST(CASE WHEN (@Action='Seen' AND SeenUtc IS NOT NULL) OR (@Action='Click' AND ClickedUtc IS NOT NULL)
                    THEN 1 ELSE 0 END AS BIT) FROM dbo.AppNotificationRecipients WHERE NotificationId=@Id AND UserId=@UserId;
                """, args);
            if (already)
                return true;
        }
        await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ExecuteAsync($"""
            UPDATE dbo.AppNotificationRecipients SET {change} WHERE NotificationId=@Id AND UserId=@UserId;
            INSERT dbo.AppNotificationHistory (NotificationId,UserId,ActionName,OccurredUtc,OperationId,PostponeMinutes,Note)
            VALUES (@Id,@UserId,@Action,@Now,@OperationId,@Minutes,@Note);
            """, args);
        await NotificationWriter.InboxChanged(db, tx, userId, ct);
        await tx.CommitAsync(ct);
        return true;
    }

    public async Task<bool> CanOpenPush(int userId, Guid eventId, CancellationToken ct)
    {
        return await commands.ExecuteScalarAsync<bool>(CurrentTime + $"""
            SELECT CONVERT(bit, CASE WHEN EXISTS (
                SELECT 1 FROM {Source} s JOIN dbo.AppNotifications n ON n.NotificationId=s.NotificationId
                WHERE n.EventId=@EventId AND s.State NOT IN ('Closed','Resolved','Expired')
            ) THEN 1 ELSE 0 END);
            """, new
        {
            userId,
            eventId
        }, ct: ct);
    }

    public async Task<IReadOnlyList<NotificationHistoryEntry>?> History(int userId, long id, CancellationToken ct)
    {
        await using var db = connections.Create();
        using var result = await db.QueryMultipleAsync(new CommandDefinition(CurrentTime + $"""
            DECLARE @Owned bit=0;
            IF EXISTS(SELECT 1 FROM {Source} WHERE NotificationId=@Id) SET @Owned=1;
            SELECT @Owned;
            SELECT TOP(100) ActionName,TODATETIMEOFFSET(OccurredUtc,'+00:00') OccurredUtc,PostponeMinutes,Note,ActorUserId
            FROM dbo.AppNotificationHistory
            WHERE @Owned=1 AND UserId=@UserId AND NotificationId=@Id ORDER BY HistoryId DESC;
            """, new
        {
            userId,
            id
        }, cancellationToken: ct));
        var owned = await result.ReadSingleAsync<bool>();
        var history = (await result.ReadAsync<NotificationHistoryEntry>()).AsList();
        return owned ? history : null;
    }

    public async Task MarkAll(int userId, long maxId, DateTimeOffset cutoff, CancellationToken ct)
    {
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        var changed = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>(CurrentTime + $"""
            IF @Cutoff > @Now SET @Cutoff=@Now;
            DECLARE @Affected TABLE(Id BIGINT PRIMARY KEY);
            UPDATE r SET ReadUtc=@Now OUTPUT inserted.NotificationId INTO @Affected
            FROM dbo.AppNotificationRecipients r
            JOIN {Source} state ON state.NotificationId=r.NotificationId AND state.UserId=r.UserId
            WHERE state.NotificationId<=@MaxId AND state.StartsUtc<=@Cutoff AND state.CreatedUtc<=@Cutoff
              AND r.ActivatedUtc<=@Cutoff AND r.ReadUtc IS NULL AND {Active};
            INSERT dbo.AppNotificationHistory(NotificationId,UserId,ActionName,OccurredUtc)
            SELECT Id,@UserId,'Read',@Now FROM @Affected;
            SELECT COUNT(*) FROM @Affected;
            """, new
        {
            userId,
            maxId,
            Cutoff = cutoff.UtcDateTime
        });
        if (changed > 0)
            await NotificationWriter.InboxChanged(db, tx, userId, ct);
        await tx.CommitAsync(ct);
    }
}
