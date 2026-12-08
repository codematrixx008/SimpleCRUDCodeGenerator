using System.Data;
using ptsOffice.Api.Shared.Application;
using Dapper;
using ptsOffice.Api.Modules.Notifications;
using ptsOffice.Api.Infrastructure.Database;
using ptsOffice.Api.Infrastructure.Http;
using ptsOffice.Api.Modules.AppChoices;
using ptsOffice.Api.Infrastructure.Files;
using ptsOffice.Api.Shared.Application.ReferenceValidation;

namespace ptsOffice.Api.Modules.Employees;
public sealed class EmployeeRepository(NotificationActions notifications,
    DbExecutor commands, AppChoiceReferenceValidator choiceValidator,
    EmployeeProfileFileReferenceValidator profileFileValidator,
    LocationHierarchyValidator locationValidator, IUtilLog? appLog = null)
    : IEmployeeRepository
{
    private const string Projection = """
        EmployeeId,
               EmployeeCode,
               FullName,
               Description,
               NotesHtml,
               Email,
               Phone,
               Website,
               IsActive, RemoteWorkAllowed, PreferredContactMethodsJson,
               ConsentStatus,
               Age,
               CONVERT(varchar(48), LargeReferenceNo) AS LargeReferenceNo,
               CONVERT(varchar(48), Quantity) AS Quantity,
               CONVERT(varchar(48), SalaryAmount) AS SalaryAmount,
               SalaryCurrencyId,
               CONVERT(varchar(48), GrowthPercent) AS GrowthPercent,
               ApproximateMeasurement,
               CONVERT(varchar(10), BirthDate, 23) AS BirthDate,
               CONVERT(varchar(8), WorkStartTime, 108) AS WorkStartTime,
               CONVERT(varchar(23), MeetingLocalAt, 126) AS MeetingLocalAt,
               MeetingTimeZoneId,
               CONVERT(varchar(23), CreatedUtc, 126) + 'Z' AS CreatedUtc,
               CONVERT(varchar(23), CONVERT(datetime2(3), RecordedAt), 126) + DATENAME(tzoffset, RecordedAt) AS RecordedAt,
               CONVERT(varchar(48), ExternalGuid) AS ExternalGuid,
               ExtraDataJson,
               RowVersion,
               GenderChoiceId,
               StatusChoiceId,
               EmploymentTypeChoiceId,
               SourceChoiceId,
               CustomLabel,
               DepartmentId,
               ManagerEmployeeId,
               CountryId,
               StateId,
               CityId,
               PhotoFileId,
               ResumeFileId,
               CreatedByUserId,
               ModifiedByUserId,
               CONVERT(varchar(23), ModifiedUtc, 126) + 'Z' AS ModifiedUtc
        """;
    // Read Operations

    public async Task<EmployeePreviewRow?> GetPreviewAsync(int employeeId, CancellationToken ct)
    {
        await using var log = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeRepository), nameof(GetPreviewAsync));
        try
        {

            var row = await commands.QuerySingleOrDefaultAsync<EmployeePreviewRow>("""
                SELECT FullName AS Name, EmployeeCode AS Company, Email AS Advisor
                FROM dbo.Employee WHERE EmployeeId=@Id;
                """, new { Id = employeeId }, ct: ct);
            return MethodLogScope.Result(log, row);
        }
        catch (Exception exception)
        {
            log?.Failed(exception);
            throw;
        }
    }

    public async Task<EmployeeDto?> GetAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeRepository), "Get");
        try
        {

            return MethodLogScope.Result<EmployeeDto?>(_methodLog, await commands.QuerySingleOrDefaultAsync<EmployeeDto>($"SELECT {Projection} FROM dbo.Employee WHERE EmployeeId=@Id", new
            {
                Id = id
            }, ct: ct));
        }
        catch (Exception _methodException)
        {
            _methodLog?.Failed(_methodException);
            throw;
        }
    }

    // Write Operations

    public async Task AuthorizeAsync(int? userId, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        await commands.UseTransactionAsync((db, tx, token) => notifications.CheckModuleWrite(db, tx, userId, "Employee", token), ct);
    }

    public async Task<EmployeeDto?> GetForUpdateAsync(int id, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        return await commands.QuerySingleOrDefaultAsync<EmployeeDto>($"SELECT {Projection} FROM dbo.Employee WITH (UPDLOCK) WHERE EmployeeId=@Id", new { Id = id }, ct: ct);
    }

    public Task<EmployeeDto> CreateAsync(EmployeeChanges changes, int? userId, CancellationToken ct) =>
        PersistAsync(null, changes, userId, ct);

    public Task<EmployeeDto> PatchAsync(int id, EmployeeChanges changes, int? userId, CancellationToken ct) =>
        PersistAsync(id, changes, userId, ct);

    public async Task<bool> DeleteAsync(int id, CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeRepository), "DeleteInSessionAsync");
        try
        {
            commands.EnsureTransaction(masterData: true);
            var deleted = await commands.ExecuteAsync("""
            IF EXISTS(SELECT 1 FROM dbo.Addresses a WITH (HOLDLOCK)
                JOIN dbo.EntityTypes t ON t.entityTypeId=a.entityTypeId AND t.entityTypeCode='EMP'
                WHERE a.entityId=CONVERT(nvarchar(64),@Id))
            OR EXISTS(SELECT 1 FROM dbo.Phones WHERE employeeId=@Id)
            OR EXISTS(SELECT 1 FROM dbo.Employee WHERE ManagerEmployeeId=@Id)
                THROW 51690,'This Employee owns related Phone, Address or reporting records.',1;
            IF EXISTS(SELECT 1 FROM dbo.EntityTypes t JOIN dbo.Documents d ON d.EntityTypeId=t.entityTypeId
                WHERE t.entityTypeCode=N'EMP' AND d.EntityId=CONVERT(nvarchar(64),@Id))
            OR EXISTS(SELECT 1 FROM dbo.EntityTypes t JOIN dbo.Notes n ON n.EntityTypeId=t.entityTypeId
                WHERE t.entityTypeCode=N'EMP' AND n.EntityId=CONVERT(nvarchar(64),@Id))
                THROW 51690,'This Employee owns Documents or Notes.',1;
            IF EXISTS(SELECT 1 FROM dbo.Employee WHERE EmployeeId=@Id AND UserId IS NOT NULL)
                THROW 51813,'Deactivate this Employee to preserve the linked account and audit history.',1;
            DELETE dbo.Employee WHERE EmployeeId=@Id;
            """, new
            {
                Id = id
            }, ct: ct);
            return MethodLogScope.Result<bool>(_methodLog, deleted != 0);
        }
        catch (Exception error) { _methodLog?.Failed(error); throw; }
    }

    // Validation Operations

    public async Task ValidateReferencesAsync(int? id, EmployeeChanges typedChanges, EmployeeDto? current,
        int? userId, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        var sqlChanges = EmployeeSqlChangeMapping.ToSqlColumns(typedChanges);
        await commands.UseTransactionAsync(async (db, tx, token) =>
        {
            var borrowed = DbCommandAdapter.ForOwnedConnection(db, tx, token);
            int? Value(string column, int? previous) => sqlChanges.TryGetValue(column, out var changed) ? (int?)changed : previous;
            async Task CheckChoice(string column, string field, int group, int? prior)
            {
                var chosen = Value(column, prior);
                if (chosen is null)
                    return;
                var valid = await choiceValidator.IsValidAsync(borrowed, chosen, prior, group,
                    AppChoiceSelectionPolicy.EmployeeAllowPriorInactiveNotDeleted);
                if (!valid)
                    throw ApiProblemFactory.Field(field, "Choose an option from the expected group.", "VALIDATION_FAILED", [new ApiIssue(field, "invalid")]);
            }

            await CheckChoice("GenderChoiceId", "genderChoiceId", AppChoiceGroupIds.EmployeeGender, current?.GenderChoiceId);
            await CheckChoice("StatusChoiceId", "statusChoiceId", AppChoiceGroupIds.EmployeeStatus, current?.StatusChoiceId);
            await CheckChoice("EmploymentTypeChoiceId", "employmentTypeChoiceId", AppChoiceGroupIds.EmployeeEmploymentType, current?.EmploymentTypeChoiceId);
            await CheckChoice("SourceChoiceId", "sourceChoiceId", AppChoiceGroupIds.EmployeeSource, current?.SourceChoiceId);
            var country = Value("CountryId", current?.CountryId);
            var state = Value("StateId", current?.StateId);
            var city = Value("CityId", current?.CityId);
            var invalidLocation = await locationValidator.CheckAsync(borrowed, country, state, city);
            if (invalidLocation == LocationHierarchyFailure.State)
                throw ApiProblemFactory.Field("stateId", "Choose a state in the selected country.", "VALIDATION_FAILED", [new ApiIssue("stateId", "invalid")]);
            if (invalidLocation == LocationHierarchyFailure.City)
                throw ApiProblemFactory.Field("cityId", "Choose a city in the selected state.", "VALIDATION_FAILED", [new ApiIssue("cityId", "invalid")]);
            var timeZone = Value("MeetingTimeZoneId", current?.MeetingTimeZoneId);
            var hasMeeting = sqlChanges.TryGetValue("MeetingLocalAt", out var meeting) ? meeting is not null : current?.MeetingLocalAt is not null;
            if (hasMeeting != timeZone.HasValue)
                throw ApiProblemFactory.Field("meetingTimeZoneId", "Enter both meeting time and timezone, or clear both.", "VALIDATION_FAILED", [new ApiIssue("meetingTimeZoneId", "invalid")]);
            if (Value("ManagerEmployeeId", current?.ManagerEmployeeId) is int manager)
            {
                var ancestor = (int?)manager;
                var seen = new HashSet<int>();
                while (ancestor is int candidate)
                {
                    if (id == candidate || !seen.Add(candidate))
                        throw ApiProblemFactory.Field("managerEmployeeId", "The manager would create a cycle.", "VALIDATION_FAILED", [new ApiIssue("managerEmployeeId", "invalid")]);
                    var row = await borrowed.SingleOrDefaultAsync<ManagerLink>("SELECT EmployeeId, ManagerEmployeeId, IsActive FROM dbo.Employee WHERE EmployeeId=@Id", new
                    {
                        Id = candidate
                    });
                    if (row is null || candidate == manager && !row.IsActive && current?.ManagerEmployeeId != manager)
                        throw ApiProblemFactory.Field("managerEmployeeId", "Choose a valid manager.", "VALIDATION_FAILED", [new ApiIssue("managerEmployeeId", "invalid")]);
                    ancestor = row.ManagerEmployeeId;
                }
            }

            // Photo then Resume is an intentional first-error precedence contract.
            await CheckFile("PhotoFileId", "photoFileId", current?.PhotoFileId, FileAssetKind.Photo);
            await CheckFile("ResumeFileId", "resumeFileId", current?.ResumeFileId, FileAssetKind.Resume);
            async Task CheckFile(string column, string field, int? prior, FileAssetKind kind)
            {
                var file = Value(column, prior);
                if (!await profileFileValidator.IsValidAsync(borrowed, file, prior, userId, id, kind))
                    throw ApiProblemFactory.Field(field, "This upload is unavailable, expired or belongs to another account. Choose the file again before saving.", "VALIDATION_FAILED", [new ApiIssue(field, "invalid")]);
            }
        }, ct);
    }

    // Specialized Operations

    public async Task NotifyManagerAssignedAsync(EmployeeDto? prior, EmployeeDto saved,
        int? userId, CancellationToken ct)
    {
        commands.EnsureTransaction(masterData: true);
        if (saved.IsActive && saved.ManagerEmployeeId is int managerEmployeeId
            && prior?.ManagerEmployeeId != managerEmployeeId)
        {
            var recipient = await commands.QuerySingleOrDefaultAsync<int?>("""
                SELECT u.UserId FROM dbo.Users u
                JOIN dbo.Employee e ON e.UserId=u.UserId
                WHERE e.EmployeeId=@ManagerEmployeeId AND e.IsActive=1
                    AND u.IsActive=1 AND u.IsSignInAllowed=1
                    AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL;
                """, new { managerEmployeeId }, ct: ct);
            if (recipient is int recipientUserId && recipientUserId != userId)
            {
                var entityTypeId = await commands.QuerySingleOrDefaultAsync<int?>("""
                    SELECT entityTypeId FROM dbo.EntityTypes WHERE entityTypeCode='EMP' AND isActive=1;
                    """, ct: ct);
                if (entityTypeId is int typeId)
                    await commands.UseTransactionAsync((db, tx, token) => NotificationWriter.WriteSystemEventAsync(db, tx, recipientUserId,
                        "EmployeeManagerAssigned", "NotificationManagerAssigned", typeId,
                        saved.EmployeeId.ToString(System.Globalization.CultureInfo.InvariantCulture), saved.FullName, token), ct);
            }
        }

    }

    private async Task<EmployeeDto> PersistAsync(int? id, EmployeeChanges typedChanges, int? userId,
        CancellationToken ct)
    {
        await using var _methodLog = appLog is null ? null : await appLog.TrackAsync(nameof(EmployeeRepository), nameof(PersistAsync));
        try
        {
            commands.EnsureTransaction(masterData: true);
            var sqlChanges = EmployeeSqlChangeMapping.ToSqlColumns(typedChanges);
            if (!id.HasValue && userId.HasValue)
                sqlChanges.Add("CreatedByUserId", userId);
            if (id.HasValue && sqlChanges.Count != 0)
            {
                sqlChanges.Add("ModifiedUtc", DateTime.UtcNow);
                if (userId.HasValue)
                    sqlChanges.Add("ModifiedByUserId", userId);
            }

            var args = new DynamicParameters();
            foreach (var (column, value) in sqlChanges)
            {
                // Match the SQL column type so DateTime parameters keep datetime2 precision.
                var type = column switch
                {
                    "BirthDate" => DbType.Date,
                    "WorkStartTime" => DbType.Time,
                    "MeetingLocalAt" or "ModifiedUtc" => DbType.DateTime2,
                    _ => (DbType?)null,
                };
                args.Add(column, value, type);
            }

            if (id.HasValue && sqlChanges.Count != 0)
            {
                args.Add("EmployeeId", id.Value);
                var assignments = string.Join(", ", sqlChanges.Keys.Select(name => $"[{name}]=@{name}"));
                await commands.ExecuteAsync($"UPDATE dbo.Employee SET {assignments} WHERE EmployeeId=@EmployeeId", args, ct: ct);
            }
            else if (!id.HasValue)
            {
                var columns = string.Join(", ", sqlChanges.Keys.Select(name => $"[{name}]"));
                var parameters = string.Join(", ", sqlChanges.Keys.Select(name => $"@{name}"));
                id = await commands.ExecuteScalarAsync<int>($"DECLARE @created TABLE(Id int); INSERT dbo.Employee({columns}) OUTPUT INSERTED.EmployeeId INTO @created VALUES({parameters}); SELECT Id FROM @created;", args, ct: ct);
            }

            var saved = await GetForUpdateAsync(id.Value, ct) ?? throw new InvalidOperationException("Saved Employee was not found.");
            return MethodLogScope.Result<EmployeeDto>(_methodLog, saved);
        }
        catch (Exception error) { _methodLog?.Failed(error); throw; }
    }

    private sealed record ManagerLink(int EmployeeId, int? ManagerEmployeeId, bool IsActive);
}
