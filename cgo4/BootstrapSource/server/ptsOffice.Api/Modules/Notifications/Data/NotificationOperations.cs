using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;
using Dapper;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Notifications;

public sealed record NotificationPublish(Guid EventId, string Template, string Severity, bool AllActive,
    int[]? UserIds, DateTimeOffset? StartsUtc, DateTimeOffset? ExpiresUtc,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? StartsLocal = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ExpiresLocal = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? TimeZone = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? LockMode = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Subject = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? CustomMessage = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? Category = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ExpectedPolicyVersion = null,
    [property: JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? LockModule = null);

public sealed record NotificationAudienceAccount(int UserId, string UserCode, string DisplayName, bool IsAdministrator);
public sealed record NotificationPublishedRow(string Id, string? Subject, string EventType, string Severity, string LockMode,
    int? SenderUserId, DateTime CreatedUtc, DateTime StartsUtc, DateTime? ExpiresUtc, int Recipients, int ReadCount,
    int AcknowledgedCount, int ClosedCount);
public sealed record NotificationPublishedDetail(string Id, string? Subject, string? CustomMessage, string? Category,
    string Severity, string LockMode, int? SenderUserId, DateTime CreatedUtc, DateTime StartsUtc, DateTime? ExpiresUtc,
    string PolicyVersion, byte MaxPostpones, bool Allow15, bool Allow60, string? LockModule);
public sealed record NotificationRecipientProgress(int UserId, string UserCode, string DisplayName, DateTime? ReadUtc,
    DateTime? ResolvedUtc, DateTime? ClosedUtc, DateTime? ExpiredUtc, DateTime? PostponedUntilUtc, byte PostponeCount, string State);

public sealed record WorkspaceNotificationPolicy(string PolicyVersion, string Severity, string LockMode,
    int Priority, byte MaxPostpones, bool Allow15, bool Allow60);
public sealed record NotificationAudienceOption(int Id, string Text);
public sealed record DelegatedNotificationScope(int SenderUserId, string[] RoleCodes, bool TeamOnly);
public sealed record NotificationDraft(string Content, Guid Revision);
public sealed record NotificationDraftSummary(Guid Revision, string? Subject, DateTimeOffset UpdatedUtc);
public sealed record NotificationAdminActivity(string Id, int UserId, string UserCode, string ActionName,
    DateTimeOffset OccurredUtc, string? Note, int? ActorUserId);

public sealed record NotificationWorkCount(string EventType, string Status, long Count, long OldestDueSeconds, long Retried);
public sealed record NotificationFailedWork(long WorkId, Guid EventId, string EventType, int Attempts, DateTime? CompletedUtc);
public sealed record NotificationScheduleLag(long DueRecipients, long OldestDueSeconds);
public sealed record NotificationOperationalStatus(IReadOnlyList<NotificationWorkCount> Work,
    IReadOnlyList<NotificationFailedWork> Failed, NotificationScheduleLag Schedule);

public sealed class NotificationOperations(DbExecutor commands, SqlConnectionFactory connections, NotificationActions actions,
    NotificationSubscriptions subscriptions, NotificationPolicy policy, NotificationAudienceRules audience, NotificationModuleScope moduleScopes) : INotificationOperationsStatus, INotificationPublishingOperations
{
    public async Task<long> Publish(NotificationPublish input, string operatorName, CancellationToken ct, int? senderUserId = null, DelegatedNotificationScope? delegated = null)
    {
        input = NormalizeSchedule(input);
        var mode = input.LockMode ?? "Legacy";
        var strict = mode == "ApplicationFullLock";
        if (mode == "ModuleWriteLock" && input.LockModule is null)
            input = input with { LockModule = moduleScopes.LegacyModule };
        if ((mode == "ModuleWriteLock" && !moduleScopes.IsSupported(input.LockModule)) ||
            (mode != "ModuleWriteLock" && input.LockModule is not null))
            throw new ApiProblem(422, "Invalid notification module scope.");
        if (mode is not ("Legacy" or "None" or "ModuleWriteLock" or "ApplicationWriteLock" or "ApplicationFullLock") ||
            (strict && (input.Severity != "CriticalL3" || input.ExpiresUtc.HasValue || input.AllActive)) ||
            (input.Subject is not null && (string.IsNullOrWhiteSpace(input.Subject) || input.Subject.Length > 200)) ||
            (input.CustomMessage is not null && (string.IsNullOrWhiteSpace(input.CustomMessage) || input.CustomMessage.Length > 4000)) ||
            input.Category?.Length > 80)
            throw new ApiProblem(422, "Invalid notification content or lock policy. Full lock requires selected non-admin recipients and no expiry.");
        var ids = (input.UserIds ?? []).Distinct().Order().ToArray();
        if (delegated is not null && (!audience.HasBusinessSelectors || senderUserId != delegated.SenderUserId || mode != "None" || input.Severity != "Normal" ||
            input.Template != "OfficeAnnouncement" || input.AllActive || ids.Length is < 1 or > 20 || ids.Contains(delegated.SenderUserId)))
            throw new ApiProblem(403, "Delegated senders may send normal notices to at most 20 other eligible employees.");
        var acknowledgement = input.Template is "Acknowledgement" or "EmployeeAcknowledgement";
        var critical = input.Severity is "CriticalL1" or "CriticalL2" or "CriticalL3";
        if (input.EventId == Guid.Empty || ids.Length > 500 || ids.Any(id => id <= 0) || input.AllActive == (ids.Length != 0)
            || (!acknowledgement && input.Template != "OfficeAnnouncement")
            || (acknowledgement ? !critical || mode == "None" || (mode == "Legacy" && !actions.GateEnabled)
                : input.Severity is not ("Broadcast" or "Normal" or "Warning") || mode is not ("Legacy" or "None"))
            || (input.StartsUtc is { Offset: var startOffset } && startOffset != TimeSpan.Zero)
            || (input.ExpiresUtc is { Offset: var endOffset } && endOffset != TimeSpan.Zero)
            || (acknowledgement && !strict && !input.ExpiresUtc.HasValue))
            throw new ApiProblem(422, "Invalid template, severity, audience, or UTC schedule. Mandatory legacy publishing requires the configured gate switch and expiry.");

        var rule = strict ? new CriticalRule(100, 0, false, false) : mode == "Legacy" ? policy.Rule(input.Severity) : input.Severity switch
        {
            "CriticalL1" => new CriticalRule(1, 3, true, true),
            "CriticalL2" => new CriticalRule(2, 1, true, false),
            "CriticalL3" => new CriticalRule(3, 0, false, false),
            _ => new CriticalRule(0, 0, false, false)
        };
        var normalized = input with { UserIds = ids };
        var hash = SHA256.HashData(senderUserId.HasValue
            ? JsonSerializer.SerializeToUtf8Bytes(new { SenderUserId = senderUserId, Input = normalized })
            : JsonSerializer.SerializeToUtf8Bytes(normalized));
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        if (delegated is not null && !await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<bool>($"""
            SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM dbo.Users u
                JOIN dbo.UserRoles ur ON ur.UserId=u.UserId JOIN dbo.Roles rr ON rr.Id=ur.RoleId
                WHERE u.UserId=@SenderUserId AND u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                  AND u.IsSignInAllowed=1 AND ({audience.DelegatedSender}) AND rr.IsActive=1 AND rr.Code IN @RoleCodes) THEN 1 ELSE 0 END);
            """, new { delegated.SenderUserId, delegated.RoleCodes }))
            throw new ApiProblem(403, "Delegated notification sender is no longer authorized.");
        var previous = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<(long Id, byte[]? Hash)>("""
            SELECT NotificationId,PublishCommandHash FROM dbo.AppNotifications WHERE EventId=@EventId;
            """, new
        {
            input.EventId
        });
        if (previous.Id > 0)
        {
            if (previous.Hash is null || !previous.Hash.AsSpan().SequenceEqual(hash))
                throw new ApiProblem(409, "EventId already belongs to another publish command.");
            return previous.Id;
        }
        WorkspaceNotificationPolicy? workspaceRule = null;
        if (critical && mode != "Legacy")
        {
            workspaceRule = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).SingleOrDefaultAsync<WorkspaceNotificationPolicy>("""
                SELECT PolicyVersion,Severity,LockMode,Priority,MaxPostpones,Allow15,Allow60
                FROM dbo.AppNotificationWorkspacePolicies WHERE Severity=@Severity AND IsCurrent=1;
                """, new { input.Severity });
            if (workspaceRule is null || workspaceRule.LockMode != mode || input.ExpectedPolicyVersion != workspaceRule.PolicyVersion)
                throw new ApiProblem(409, "Notification policy changed. Reload and confirm the current policy before publishing.");
            rule = new CriticalRule(workspaceRule.Priority, workspaceRule.MaxPostpones, workspaceRule.Allow15, workspaceRule.Allow60);
        }
        var result = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<long>($"""
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            DECLARE @Start DATETIME2(3)=COALESCE(@StartsUtc,@Now);
            IF @Start>DATEADD(day,30,@Now)
                OR (@ExpiresUtc IS NOT NULL AND (@ExpiresUtc<=@Now OR @ExpiresUtc<=@Start OR @ExpiresUtc>DATEADD(day,90,@Start)))
            BEGIN
                SELECT -1;
                RETURN;
            END;
            DECLARE @Recipients TABLE (UserId INT PRIMARY KEY);
            INSERT @Recipients(UserId)
            SELECT TOP(1001) u.UserId FROM dbo.Users u
            {audience.AccountJoin}
            WHERE u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                AND u.IsSignInAllowed=1 AND ({audience.AccountEligibility}) AND (@AllActive=1 OR u.UserId IN @Ids)
                AND (@Delegated=0 OR ({audience.DelegatedRecipient}))
            ORDER BY u.UserId;
            DECLARE @Count INT=(SELECT COUNT(*) FROM @Recipients);
            IF @Count=0 OR @Count>1000 OR (@AllActive=0 AND @Count<>@RequestedCount)
            BEGIN
                SELECT -2;
                RETURN;
            END;
            -- Keep an administrator available for recovery; reject any full-lock targeting ADMIN.
            IF @LockMode IN ('ApplicationFullLock','ApplicationWriteLock') AND EXISTS (
                SELECT 1 FROM @Recipients a JOIN dbo.UserRoles ur ON ur.UserId=a.UserId
                JOIN dbo.Roles rr ON rr.Id=ur.RoleId WHERE rr.Code='ADMIN' AND rr.IsActive=1)
            BEGIN
                SELECT -4;
                RETURN;
            END;
            IF @Mandatory=1
            BEGIN
                IF EXISTS(SELECT 1 FROM dbo.AppNotificationPolicyVersions
                    WHERE PolicyVersion=@PolicyVersion AND Fingerprint<>@Fingerprint)
                BEGIN
                    SELECT -3;
                    RETURN;
                END;
                IF NOT EXISTS(SELECT 1 FROM dbo.AppNotificationPolicyVersions WHERE PolicyVersion=@PolicyVersion)
                    INSERT dbo.AppNotificationPolicyVersions(PolicyVersion,Fingerprint) VALUES(@PolicyVersion,@Fingerprint);
            END;
            INSERT dbo.AppNotifications(EventId,EventType,MessageKey,Severity,PanelKey,IsMandatory,StartsUtc,
                ExpiresUtc,CreatedByOperator,PublishCommandHash,PolicyVersion,GatePriority,MaxPostpones,Allow15,Allow60,
                LockMode,Subject,CustomMessage,Category,SenderUserId,LockModule)
            VALUES(@EventId,@Template,@MessageKey,@Severity,@PanelKey,@Mandatory,@Start,@ExpiresUtc,@OperatorName,@Hash,
                @PolicyVersion,@Priority,@MaxPostpones,@Allow15,@Allow60,
                @LockMode,@Subject,@CustomMessage,@Category,@SenderUserId,@LockModule);
            DECLARE @Id BIGINT=SCOPE_IDENTITY();
            INSERT dbo.AppNotificationRecipients(NotificationId,UserId) SELECT @Id,UserId FROM @Recipients;
            INSERT dbo.AppNotificationOperations(ActionName,OperatorName,ReferenceId) VALUES('Publish',@OperatorName,@Id);
            SELECT @Id;
            """, new
        {
            PolicyVersion = workspaceRule?.PolicyVersion ?? (mode == "Legacy" ? policy.Version : "workspace-v1"),
            Fingerprint = workspaceRule is not null ? SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(workspaceRule)) : policy.Fingerprint,
            LockMode = mode,
            input.LockModule,
            input.Subject,
            input.CustomMessage,
            input.Category,
            senderUserId,
            Delegated = delegated is not null,
            TeamOnly = delegated?.TeamOnly ?? false,
            rule.Priority,
            rule.MaxPostpones,
            rule.Allow15,
            rule.Allow60,
            input.EventId,
            input.Template,
            input.Severity,
            input.AllActive,
            ids,
            RequestedCount = ids.Length,
            StartsUtc = input.StartsUtc?.UtcDateTime,
            ExpiresUtc = input.ExpiresUtc?.UtcDateTime,
            operatorName,
            hash,
            Mandatory = acknowledgement,
            PanelKey = acknowledgement ? "Acknowledgement" : "Announcement",
            MessageKey = acknowledgement ? "NotificationAcknowledgement" : "NotificationOfficeNotice",
        });
        if (result == -4)
            throw new ApiProblem(422, "Application locks cannot target an active Administrator role holder.");
        if (result == -3)
            throw new ApiProblem(409, "A changed notification policy requires a new version.");
        if (result <= 0)
            throw new ApiProblem(422, result == -1 ? "The schedule or expiry is outside the accepted window."
                : "The audience must contain 1–1000 eligible accounts and all selected accounts must be eligible.");
        await tx.CommitAsync(ct);
        return result;
    }

    private static NotificationPublish NormalizeSchedule(NotificationPublish input)
    {
        if (input.StartsLocal is null && input.ExpiresLocal is null)
        {
            if (input.TimeZone is not null)
                throw new ApiProblem(422, "TimeZone requires a local schedule.");
            return input;
        }
        if (input.TimeZone is not ("UTC" or "Asia/Kolkata" or "Europe/London") ||
            (input.StartsUtc.HasValue && input.StartsLocal is not null) ||
            (input.ExpiresUtc.HasValue && input.ExpiresLocal is not null))
            throw new ApiProblem(422, "Use a supported time zone and one representation for each schedule boundary.");

        var zone = TimeZoneInfo.FindSystemTimeZoneById(input.TimeZone);
        DateTimeOffset ConvertLocal(string value)
        {
            if (!DateTime.TryParseExact(value, ["yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd'T'HH:mm:ss"],
                    CultureInfo.InvariantCulture, DateTimeStyles.None, out var local) ||
                zone.IsInvalidTime(local) || zone.IsAmbiguousTime(local))
                throw new ApiProblem(422, "The local schedule is invalid or ambiguous. Supply an unambiguous UTC value.");
            return new DateTimeOffset(TimeZoneInfo.ConvertTimeToUtc(local, zone), TimeSpan.Zero);
        }
        return input with
        {
            StartsUtc = input.StartsLocal is null ? input.StartsUtc : ConvertLocal(input.StartsLocal),
            ExpiresUtc = input.ExpiresLocal is null ? input.ExpiresUtc : ConvertLocal(input.ExpiresLocal),
            StartsLocal = null,
            ExpiresLocal = null,
            TimeZone = null,
        };
    }

    public async Task<(IReadOnlyList<NotificationAudienceOption> Items, int TotalCount)> AudienceOptions(
        string kind, string search, int page, int pageSize, int? resolveId, DelegatedNotificationScope? delegated, CancellationToken ct)
    {
        if (delegated is not null && kind != "users") throw new ApiProblem(403, "Delegated senders can only select individual employees.");
        // All source clauses are fixed server-side. User text and IDs remain parameters.
        var source = kind switch
        {
            "users" => $"""
                SELECT u.UserId Id, CONCAT(u.UserCode,N' — ',u.DisplayName) [Text]
                FROM dbo.Users u {audience.AccountJoin}
                WHERE u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                  AND u.IsSignInAllowed=1 AND ({audience.AccountEligibility})
                  AND (@Delegated=0 OR ({audience.DelegatedRecipient}))
                """,
            "roles" => "SELECT Id,CONCAT(Code,N' — ',Name) [Text] FROM dbo.Roles WHERE IsActive=1",
            _ => audience.BusinessSelectors is not null && audience.BusinessSelectors.TryGetValue(kind, out var selector)
                ? selector : throw new ApiProblem(422, "Unknown audience selector.")
        };
        await using var db = connections.Create();
        if (delegated is not null && !await db.ExecuteScalarAsync<bool>(new CommandDefinition($"""
            SELECT CONVERT(bit, CASE WHEN EXISTS(SELECT 1 FROM dbo.Users u
                JOIN dbo.UserRoles ur ON ur.UserId=u.UserId JOIN dbo.Roles rr ON rr.Id=ur.RoleId
                WHERE u.UserId=@SenderUserId AND u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                  AND u.IsSignInAllowed=1 AND ({audience.DelegatedSender}) AND rr.IsActive=1 AND rr.Code IN @RoleCodes) THEN 1 ELSE 0 END);
            """, new { delegated.SenderUserId, delegated.RoleCodes }, cancellationToken: ct)))
            throw new ApiProblem(403, "Delegated notification sender is no longer authorized.");
        var filter = " WHERE (@ResolveId IS NULL OR Id=@ResolveId) AND (@Search=N'' OR CHARINDEX(@Search,[Text])>0)";
        using var rows = await db.QueryMultipleAsync(new CommandDefinition(
            "SELECT COUNT(*) FROM (" + source + ") q" + filter + "; SELECT Id,[Text] FROM (" + source + ") q" + filter +
            " ORDER BY [Text],Id OFFSET @Skip ROWS FETCH NEXT @PageSize ROWS ONLY;",
            new { search, resolveId, Skip = page * pageSize, pageSize, Delegated = delegated is not null,
                SenderUserId = delegated?.SenderUserId, TeamOnly = delegated?.TeamOnly ?? false }, cancellationToken: ct));
        var count = await rows.ReadSingleAsync<int>();
        return ((await rows.ReadAsync<NotificationAudienceOption>()).AsList(), count);
    }

    public async Task<IReadOnlyList<NotificationAudienceAccount>> PreviewAudience(int[]? userIds, int[]? departmentIds,
        int[]? roleIds, int[]? managerEmployeeIds, bool allActive, CancellationToken ct)
    {
        var users = (userIds ?? []).Distinct().ToArray();
        var departments = (departmentIds ?? []).Distinct().ToArray();
        var roles = (roleIds ?? []).Distinct().ToArray();
        var managers = (managerEmployeeIds ?? []).Distinct().ToArray();
        if (!audience.HasBusinessSelectors && (departments.Length != 0 || managers.Length != 0))
            throw new ApiProblem(422, "Business audience selectors are not enabled.");
        var filters = new[] { users, departments, roles, managers };
        if (filters.Any(x => x.Length > 500 || x.Any(id => id <= 0)) ||
            allActive == filters.Any(x => x.Length != 0))
            throw new ApiProblem(422, "Choose all active accounts or one or more audience selectors.");
        var rows = (await commands.QueryAsync<NotificationAudienceAccount>($"""
            SELECT TOP(1001) u.UserId,u.UserCode,u.DisplayName,
                CONVERT(bit,CASE WHEN EXISTS(SELECT 1 FROM dbo.UserRoles ur JOIN dbo.Roles rr ON rr.Id=ur.RoleId
                    WHERE ur.UserId=u.UserId AND rr.Code='ADMIN' AND rr.IsActive=1) THEN 1 ELSE 0 END) IsAdministrator
            FROM dbo.Users u {audience.AccountJoin}
            WHERE u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                AND u.IsSignInAllowed=1 AND ({audience.AccountEligibility})
                AND (@AllActive=1 OR u.UserId IN @Users OR ({audience.BusinessPreview}) OR EXISTS(SELECT 1 FROM dbo.UserRoles ur
                        JOIN dbo.Roles rr ON rr.Id=ur.RoleId WHERE ur.UserId=u.UserId AND rr.IsActive=1 AND rr.Id IN @Roles))
            ORDER BY u.UserId;
            """, new { allActive, users, departments, roles, managers }, ct: ct)).AsList();
        if (rows.Count > 1000)
            throw new ApiProblem(422, "Audience preview exceeds the 1000-account limit.");
        return rows;
    }

    public async Task<IReadOnlyList<NotificationPublishedRow>> ListPublished(int? senderUserId, long? before, CancellationToken ct)
    {
        return (await commands.QueryAsync<NotificationPublishedRow>("""
            SELECT TOP(50) CONVERT(varchar(20),n.NotificationId) Id,n.Subject,n.EventType,n.Severity,n.LockMode,
                n.SenderUserId,n.CreatedUtc,n.StartsUtc,n.ExpiresUtc,
                COUNT(r.UserId) Recipients,COUNT(r.ReadUtc) ReadCount,COUNT(r.ResolvedUtc) AcknowledgedCount,
                COUNT(r.ClosedUtc) ClosedCount
            FROM dbo.AppNotifications n JOIN dbo.AppNotificationRecipients r ON r.NotificationId=n.NotificationId
            WHERE (@SenderUserId IS NULL OR n.SenderUserId=@SenderUserId)
                AND (@Before IS NULL OR n.NotificationId<@Before)
            GROUP BY n.NotificationId,n.Subject,n.EventType,n.Severity,n.LockMode,n.SenderUserId,n.CreatedUtc,n.StartsUtc,n.ExpiresUtc
            ORDER BY n.NotificationId DESC;
            """, new { senderUserId, before }, ct: ct)).AsList();
    }

    public async Task<NotificationPublishedDetail?> PublishedDetail(long id, int? senderUserId, CancellationToken ct)
    {
        return await commands.QuerySingleOrDefaultAsync<NotificationPublishedDetail>("""
            SELECT CONVERT(varchar(20),NotificationId) Id,Subject,CustomMessage,Category,Severity,LockMode,
                SenderUserId,CreatedUtc,StartsUtc,ExpiresUtc,PolicyVersion,MaxPostpones,Allow15,Allow60,LockModule
            FROM dbo.AppNotifications WHERE NotificationId=@Id AND (@SenderUserId IS NULL OR SenderUserId=@SenderUserId);
            """, new { id, senderUserId }, ct: ct);
    }

    public async Task<IReadOnlyList<NotificationRecipientProgress>> Recipients(long notificationId, int afterUserId, CancellationToken ct, int? senderUserId = null)
    {
        return (await commands.QueryAsync<NotificationRecipientProgress>("""
            SELECT TOP(100) r.UserId,u.UserCode,u.DisplayName,r.ReadUtc,r.ResolvedUtc,r.ClosedUtc,r.ExpiredUtc,
                r.PostponedUntilUtc,r.PostponeCount,COALESCE(s.State,CASE WHEN r.ClosedUtc IS NOT NULL THEN 'Closed' WHEN r.ResolvedUtc IS NOT NULL THEN 'Resolved' ELSE 'Scheduled' END) State
            FROM dbo.AppNotificationRecipients r JOIN dbo.Users u ON u.UserId=r.UserId
            OUTER APPLY (SELECT State FROM dbo.NotificationUserState(r.UserId,SYSUTCDATETIME())
                WHERE NotificationId=r.NotificationId) s
            WHERE r.NotificationId=@NotificationId AND r.UserId>@AfterUserId
              AND (@SenderUserId IS NULL OR EXISTS(SELECT 1 FROM dbo.AppNotifications n WHERE n.NotificationId=r.NotificationId AND n.SenderUserId=@SenderUserId))
            ORDER BY r.UserId;
            """, new { notificationId, afterUserId, senderUserId }, ct: ct)).AsList();
    }

    public async Task<bool> Release(long notificationId, int recipientUserId, int actorUserId, string reason, CancellationToken ct)
    {
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        var changed = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>("""
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            UPDATE r SET ClosedUtc=@Now,PostponedUntilUtc=NULL
            FROM dbo.AppNotificationRecipients r JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId
            WHERE r.NotificationId=@NotificationId AND r.UserId=@RecipientUserId AND n.IsMandatory=1
                AND r.ResolvedUtc IS NULL AND r.ClosedUtc IS NULL AND r.ExpiredUtc IS NULL;
            DECLARE @Changed INT=@@ROWCOUNT;
            IF @Changed=1
                INSERT dbo.AppNotificationHistory(NotificationId,UserId,ActionName,OccurredUtc,Note,ActorUserId)
                VALUES(@NotificationId,@RecipientUserId,'Release',@Now,@Reason,@ActorUserId);
            SELECT @Changed;
            """, new { notificationId, recipientUserId, actorUserId, reason });
        if (changed == 1)
            await NotificationWriter.InboxChanged(db, tx, recipientUserId, ct);
        await tx.CommitAsync(ct);
        return changed == 1;
    }

    public async Task<IReadOnlyList<WorkspaceNotificationPolicy>> WorkspacePolicies(CancellationToken ct)
    {
        return (await commands.QueryAsync<WorkspaceNotificationPolicy>("""
            SELECT PolicyVersion,Severity,LockMode,Priority,MaxPostpones,Allow15,Allow60
            FROM dbo.AppNotificationWorkspacePolicies WHERE IsCurrent=1 ORDER BY Severity;
            """, ct: ct)).AsList();
    }

    public async Task<WorkspaceNotificationPolicy> SaveWorkspacePolicy(WorkspaceNotificationPolicy input, int actorUserId, CancellationToken ct)
    {
        if (input.Severity is not ("CriticalL1" or "CriticalL2") || input.LockMode is not ("ModuleWriteLock" or "ApplicationWriteLock") ||
            input.Priority is < 1 or > 99 || input.MaxPostpones > 10 ||
            (input.MaxPostpones == 0 ? input.Allow15 || input.Allow60 : !input.Allow15 && !input.Allow60))
            throw new ApiProblem(422, "Invalid policy. Critical L3 remains a non-postponable full lock.");
        var version = "ws-" + Convert.ToHexString(RandomNumberGenerator.GetBytes(10)).ToLowerInvariant();
        return await commands.ExecuteMasterDataAsync(async token =>
        {
            var changed = await commands.ExecuteScalarAsync<int>("""
                IF EXISTS (SELECT 1 FROM dbo.AppNotificationWorkspacePolicies WHERE IsCurrent=1 AND Severity<>@Severity AND Priority=@Priority)
                    BEGIN SELECT -1; RETURN; END;
                UPDATE dbo.AppNotificationWorkspacePolicies SET IsCurrent=0
                WHERE Severity=@Severity AND PolicyVersion=@Expected AND IsCurrent=1;
                IF @@ROWCOUNT<>1 BEGIN SELECT 0; RETURN; END;
                INSERT dbo.AppNotificationWorkspacePolicies(PolicyVersion,Severity,LockMode,Priority,MaxPostpones,Allow15,Allow60,IsCurrent,ActorUserId)
                VALUES(@Version,@Severity,@LockMode,@Priority,@MaxPostpones,@Allow15,@Allow60,1,@ActorUserId);
                SELECT 1;
                """, new { version, Expected = input.PolicyVersion, input.Severity, input.LockMode, input.Priority,
                    input.MaxPostpones, input.Allow15, input.Allow60, actorUserId }, ct: token);
            if (changed != 1) throw new ApiProblem(409, changed == -1 ? "Priority is already assigned to another current policy." : "Policy changed in another session. Reload.");
            return input with { PolicyVersion = version };
        }, ct);
    }

    public async Task<IReadOnlyList<NotificationDraftSummary>> ListDrafts(int userId, CancellationToken ct)
    {
        return (await commands.QueryAsync<NotificationDraftSummary>("""
            SELECT Revision, LEFT(JSON_VALUE(Content,'$.subject'),200) Subject,
                TODATETIMEOFFSET(UpdatedUtc,'+00:00') UpdatedUtc
            FROM dbo.AppNotificationDrafts WHERE UserId=@UserId
            ORDER BY UpdatedUtc DESC,Revision;
            """, new { userId }, ct: ct)).AsList();
    }

    public async Task<NotificationDraft?> GetDraft(int userId, Guid? revision, CancellationToken ct)
    {
        return await commands.QuerySingleOrDefaultAsync<NotificationDraft>(
            "SELECT TOP(1) Content,Revision FROM dbo.AppNotificationDrafts WHERE UserId=@UserId AND (@Revision IS NULL OR Revision=@Revision) ORDER BY UpdatedUtc DESC,Revision;",
            new { userId, revision }, ct: ct);
    }

    public async Task<NotificationDraft> SaveDraft(int userId, string content, Guid? expectedRevision, CancellationToken ct)
    {
        var revision = Guid.NewGuid();
        return await commands.ExecuteMasterDataAsync(async token =>
        {
            var changed = await commands.ExecuteScalarAsync<int>("""
                IF @ExpectedRevision IS NULL
                BEGIN
                    IF (SELECT COUNT(*) FROM dbo.AppNotificationDrafts WHERE UserId=@UserId)>=100
                    BEGIN SELECT -1; RETURN; END;
                    INSERT dbo.AppNotificationDrafts(UserId,Content,Revision) VALUES(@UserId,@Content,@Revision);
                END
                ELSE
                BEGIN
                    UPDATE dbo.AppNotificationDrafts SET Content=@Content,Revision=@Revision,UpdatedUtc=SYSUTCDATETIME()
                    WHERE UserId=@UserId AND Revision=@ExpectedRevision;
                    IF @@ROWCOUNT=0 BEGIN SELECT 0; RETURN; END;
                END;
                SELECT 1;
                """, new { userId, content, revision, expectedRevision }, ct: token);
            if (changed == -1) throw new ApiProblem(422, "At most 100 saved drafts are allowed per administrator.");
            if (changed != 1) throw new ApiProblem(409, "Draft changed in another session. Reload before saving.");
            return new NotificationDraft(content, revision);
        }, ct);
    }

    public async Task<bool> DeleteDraft(int userId, Guid revision, CancellationToken ct)
    {
        return await commands.ExecuteAsync(
            "DELETE dbo.AppNotificationDrafts WHERE UserId=@UserId AND Revision=@Revision;",
            new { userId, revision }, ct: ct) == 1;
    }

    public async Task<IReadOnlyList<NotificationAdminActivity>> Activity(long notificationId, long? before, CancellationToken ct)
    {
        return (await commands.QueryAsync<NotificationAdminActivity>("""
            SELECT TOP(100) CONVERT(varchar(20),h.HistoryId) Id,h.UserId,u.UserCode,h.ActionName,
                TODATETIMEOFFSET(h.OccurredUtc,'+00:00') OccurredUtc,h.Note,h.ActorUserId
            FROM dbo.AppNotificationHistory h JOIN dbo.Users u ON u.UserId=h.UserId
            WHERE h.NotificationId=@NotificationId AND (@Before IS NULL OR h.HistoryId<@Before)
            ORDER BY h.HistoryId DESC;
            """, new { notificationId, before }, ct: ct)).AsList();
    }

    public async Task<int> Withdraw(long notificationId, int actorUserId, string reason, CancellationToken ct)
    {
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        var users = (await db.QueryAsync<int>(new CommandDefinition("""
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            DECLARE @Affected TABLE(UserId INT PRIMARY KEY);
            UPDATE r SET ClosedUtc=@Now,PostponedUntilUtc=NULL
            OUTPUT inserted.UserId INTO @Affected(UserId)
            FROM dbo.AppNotificationRecipients r JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId
            WHERE r.NotificationId=@NotificationId AND r.ResolvedUtc IS NULL AND r.ClosedUtc IS NULL
              AND r.ExpiredUtc IS NULL AND (n.ExpiresUtc IS NULL OR n.ExpiresUtc>@Now);
            INSERT dbo.AppNotificationHistory(NotificationId,UserId,ActionName,OccurredUtc,Note,ActorUserId)
            SELECT @NotificationId,UserId,'Withdraw',@Now,@Reason,@ActorUserId FROM @Affected;
            SELECT UserId FROM @Affected;
            """, new { notificationId, actorUserId, reason }, tx, cancellationToken: ct))).AsList();
        foreach (var userId in users) await NotificationWriter.InboxChanged(db, tx, userId, ct);
        await tx.CommitAsync(ct);
        return users.Count;
    }

    public async Task<bool> Remind(long notificationId, int recipientUserId, int actorUserId, CancellationToken ct)
    {
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        var changed = await DbCommandAdapter.ForOwnedConnection(db, tx, ct).ScalarAsync<int>($"""
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            UPDATE r SET ReadUtc=NULL
            FROM dbo.AppNotificationRecipients r
            JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId
            JOIN dbo.Users u ON u.UserId=r.UserId
            {audience.AccountJoin}
            WHERE r.NotificationId=@NotificationId AND r.UserId=@RecipientUserId
                AND u.IsActive=1 AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
                AND u.IsSignInAllowed=1 AND ({audience.AccountEligibility})
                AND n.StartsUtc<=@Now AND (n.ExpiresUtc IS NULL OR n.ExpiresUtc>@Now)
                AND r.ResolvedUtc IS NULL AND r.ClosedUtc IS NULL AND r.ExpiredUtc IS NULL
                AND (r.PostponedUntilUtc IS NULL OR r.PostponedUntilUtc<=@Now)
                AND NOT EXISTS(SELECT 1 FROM dbo.AppNotificationHistory h
                    WHERE h.NotificationId=r.NotificationId AND h.UserId=r.UserId AND h.ActionName='Reminder'
                        AND h.OccurredUtc>DATEADD(minute,-15,@Now));
            DECLARE @Changed INT=@@ROWCOUNT;
            IF @Changed=1
            BEGIN
                INSERT dbo.AppNotificationHistory(NotificationId,UserId,ActionName,OccurredUtc,ActorUserId)
                VALUES(@NotificationId,@RecipientUserId,'Reminder',@Now,@ActorUserId);
                DECLARE @ReminderHistoryId BIGINT=CONVERT(BIGINT,SCOPE_IDENTITY());
                -- A pending initial activation already schedules a push. Do not enqueue a second one.
                IF EXISTS(SELECT 1 FROM dbo.AppNotificationRecipients
                    WHERE NotificationId=@NotificationId AND UserId=@RecipientUserId AND ActivatedUtc IS NOT NULL)
                    INSERT dbo.AppNotificationOutbox(EventId,EventType,UserId,NotificationId,SubscriptionId,ReminderHistoryId)
                    SELECT NEWID(),'BrowserPush',@RecipientUserId,@NotificationId,p.SubscriptionId,@ReminderHistoryId
                    FROM dbo.NotificationPushCandidates(@RecipientUserId,@Now) p;
            END;
            SELECT @Changed;
            """, new { notificationId, recipientUserId, actorUserId });
        if (changed == 1) await NotificationWriter.InboxChanged(db, tx, recipientUserId, ct);
        await tx.CommitAsync(ct);
        return changed == 1;
    }

    public async Task<bool> Replay(long workId, string operatorName, CancellationToken ct)
    {
        var changed = await commands.ExecuteScalarAsync<int>("""
            SET XACT_ABORT ON;
            BEGIN TRAN;
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            UPDATE o SET Attempts=0,Status='Pending',DueUtc=@Now,CompletedUtc=NULL
            FROM dbo.AppNotificationOutbox o
            WHERE o.WorkId=@WorkId AND o.Status='Failed'
                AND (SELECT COUNT(*) FROM dbo.AppNotificationOperations a
                    WHERE a.ActionName='Replay' AND a.ReferenceId=o.WorkId)<3 AND
                (o.EventType<>'BrowserPush' OR (@PushEnabled=1 AND o.EnqueuedUtc>DATEADD(minute,-30,@Now)
                    AND EXISTS(SELECT 1 FROM dbo.NotificationPushCandidates(o.UserId,@Now) p
                               WHERE p.SubscriptionId=o.SubscriptionId)
                    AND EXISTS(SELECT 1 FROM dbo.NotificationUserState(o.UserId,@Now) s
                        WHERE s.NotificationId=o.NotificationId AND s.ReadUtc IS NULL
                          AND s.State NOT IN ('Closed','Resolved','Expired','Postponed'))));
            DECLARE @Changed INT=@@ROWCOUNT;
            IF @Changed>0 INSERT dbo.AppNotificationOperations(ActionName,OperatorName,ReferenceId)
                VALUES('Replay',@OperatorName,@WorkId);
            COMMIT;
            SELECT @Changed;
            """, new
        {
            workId,
            operatorName,
            PushEnabled = subscriptions.Enabled
        }, ct: ct);
        return changed != 0;
    }

    public async Task<NotificationOperationalStatus> Status(CancellationToken ct)
    {
        await using var db = connections.Create();
        using var rows = await db.QueryMultipleAsync(new CommandDefinition("""
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            SELECT EventType,Status,COUNT_BIG(*) Count,
                MAX(CASE WHEN Status IN ('Pending','Processing') AND DueUtc <= @Now
                         THEN DATEDIFF_BIG(second,DueUtc,@Now) ELSE 0 END) OldestDueSeconds,
                SUM(CONVERT(BIGINT,CASE WHEN Attempts>1 THEN 1 ELSE 0 END)) Retried
            FROM dbo.AppNotificationOutbox GROUP BY EventType,Status;
            SELECT TOP(100) WorkId,EventId,EventType,Attempts,CompletedUtc
            FROM dbo.AppNotificationOutbox WHERE Status='Failed' ORDER BY WorkId DESC;
            SELECT COUNT_BIG(*) DueRecipients,COALESCE(MAX(DATEDIFF_BIG(second,
                CASE WHEN n.ExpiresUtc<=@Now THEN n.ExpiresUtc WHEN r.ActivatedUtc IS NULL THEN n.StartsUtc ELSE r.PostponedUntilUtc END,@Now)),0)
                OldestDueSeconds
            FROM dbo.AppNotificationRecipients r JOIN dbo.AppNotifications n ON n.NotificationId=r.NotificationId
            WHERE n.StartsUtc<=@Now AND r.ResolvedUtc IS NULL AND r.ClosedUtc IS NULL AND r.ExpiredUtc IS NULL
              AND (n.ExpiresUtc<=@Now OR r.ActivatedUtc IS NULL OR r.PostponedUntilUtc<=@Now);
            """, cancellationToken: ct));
        return new((await rows.ReadAsync<NotificationWorkCount>()).AsList(),
            (await rows.ReadAsync<NotificationFailedWork>()).AsList(), await rows.ReadSingleAsync<NotificationScheduleLag>());
    }

    public async Task<object> Purge(int days, string operatorName, CancellationToken ct)
    {
        await using var db = connections.Create();
        await db.OpenAsync(ct);
        await using var tx = await db.BeginTransactionAsync(ct);
        await MasterDataWrite.Lock(db, tx, ct);
        var result = await db.QuerySingleAsync(new CommandDefinition("""
            DECLARE @Now DATETIME2(3)=SYSUTCDATETIME();
            UPDATE TOP(500) dbo.AppNotificationOutbox SET Status='Cancelled',CompletedUtc=@Now
            WHERE EventType='BrowserPush' AND Status='Pending' AND EnqueuedUtc<=DATEADD(minute,-30,@Now);
            DELETE TOP(1000) dbo.AppNotificationOutbox
            WHERE Status IN ('Sent','Cancelled','Failed') AND CompletedUtc<=DATEADD(day,-30,@Now);
            DECLARE @Jobs INT=@@ROWCOUNT;
            DELETE TOP(500) p FROM dbo.AppNotificationPushSubscriptions p
            WHERE (p.DisabledUtc<=DATEADD(day,-30,@Now) OR p.UpdatedUtc<=DATEADD(day,-30,@Now))
               AND NOT EXISTS(SELECT 1 FROM dbo.AppNotificationOutbox o WHERE o.SubscriptionId=p.SubscriptionId);
            DECLARE @Subscriptions INT=@@ROWCOUNT;
            DECLARE @Old TABLE(Id BIGINT PRIMARY KEY);
            INSERT @Old SELECT TOP(100) n.NotificationId FROM dbo.AppNotifications n
            WHERE n.CreatedUtc<DATEADD(day,-@Days,@Now) AND n.LockMode<>'ApplicationFullLock'
              AND NOT EXISTS(SELECT 1 FROM dbo.AppNotificationOutbox o WHERE o.NotificationId=n.NotificationId)
              AND NOT EXISTS(SELECT 1 FROM dbo.AppNotificationRecipients r WHERE r.NotificationId=n.NotificationId AND
                  r.ResolvedUtc IS NULL AND r.ClosedUtc IS NULL AND r.ExpiredUtc IS NULL AND
                  (r.ReadUtc IS NULL OR n.PanelKey='Acknowledgement'))
            ORDER BY n.NotificationId;
            DELETE h FROM dbo.AppNotificationHistory h JOIN @Old d ON d.Id=h.NotificationId;
            DELETE r FROM dbo.AppNotificationRecipients r JOIN @Old d ON d.Id=r.NotificationId;
            DELETE n FROM dbo.AppNotifications n JOIN @Old d ON d.Id=n.NotificationId;
            DECLARE @Notifications INT=@@ROWCOUNT;
            DELETE TOP(1000) dbo.AppNotificationOperations WHERE OccurredUtc<=DATEADD(day,-365,@Now);
            INSERT dbo.AppNotificationOperations(ActionName,OperatorName,ReferenceId) VALUES('Purge',@OperatorName,@Notifications);
            SELECT @Jobs Jobs,@Subscriptions Subscriptions,@Notifications Notifications;
            """, new
        {
            days,
            operatorName
        }, tx, cancellationToken: ct));
        await tx.CommitAsync(ct);
        return result;
    }
}
