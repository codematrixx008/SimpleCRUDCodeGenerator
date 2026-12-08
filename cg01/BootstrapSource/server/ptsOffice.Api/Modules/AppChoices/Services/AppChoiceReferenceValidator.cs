using ptsOffice.Api.Infrastructure.Database;

namespace ptsOffice.Api.Modules.AppChoices;

/// <summary>
/// Explicitly distinct reference policies. Employee may retain a previous INACTIVE,
/// nondeleted choice in the expected group; Documents bypass unchanged choices even
/// when the referenced choice was later deleted. Domain callers own error mapping.
/// </summary>
public enum AppChoiceSelectionPolicy
{
    EmployeeAllowPriorInactiveNotDeleted,
    DocumentSkipUnchangedOtherwiseRequireActive
}

public sealed class AppChoiceReferenceValidator
{
    public async Task<bool> IsValidAsync(DbExecutionScope db, int? selectedId, int? priorId,
        int groupId, AppChoiceSelectionPolicy policy)
    {
        if (policy == AppChoiceSelectionPolicy.EmployeeAllowPriorInactiveNotDeleted)
        {
            if (selectedId is null) return true;
            var count = await db.ScalarAsync<int>("""
            SELECT COUNT(*) FROM dbo.AppChoices c JOIN dbo.AppChoicesGroups g ON g.Id=c.GroupId
            WHERE c.Id=@Id AND c.GroupId=@Group AND c.IsDeleted=0 AND g.IsDeleted=0
              AND ((c.IsActive=1 AND g.IsActive=1) OR c.Id=@Prior)
            """, new { Id = selectedId, Group = groupId, Prior = priorId });
            return count != 0;
        }
        if (policy == AppChoiceSelectionPolicy.DocumentSkipUnchangedOtherwiseRequireActive)
        {
            if (selectedId is null || selectedId == priorId) return true;
            // Reuse the same SQL semantics and parameter names as DocumentRepository's
            // original read-only and transactional ValidateType lookups.
            return await db.ScalarAsync<bool>("""
            SELECT CAST(CASE WHEN EXISTS(SELECT 1 FROM dbo.AppChoices c JOIN dbo.AppChoicesGroups g ON g.Id=c.GroupId
                WHERE c.Id=@Choice AND c.GroupId=@Group AND c.IsActive=1 AND c.IsDeleted=0 AND g.IsActive=1 AND g.IsDeleted=0)
                THEN 1 ELSE 0 END AS bit);
            """, new { choice = selectedId, Group = groupId });
        }
        throw new ArgumentOutOfRangeException(nameof(policy), policy, "Unknown AppChoice selection policy.");
    }
}
