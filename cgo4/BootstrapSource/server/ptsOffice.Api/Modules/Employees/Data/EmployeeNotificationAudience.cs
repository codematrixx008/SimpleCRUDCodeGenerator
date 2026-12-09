using ptsOffice.Api.Modules.Notifications;

namespace ptsOffice.Api.Modules.Employees;

internal static class EmployeeNotificationAudience
{
    public static NotificationAudienceRules Create() => new(
        AccountJoin: "LEFT JOIN dbo.Employee e ON e.UserId=u.UserId",
        AccountEligibility: "(e.EmployeeId IS NULL OR e.IsActive=1)",
        DelegatedRecipient: """
            e.EmployeeId IS NOT NULL AND e.IsActive=1 AND u.UserId<>@SenderUserId
            AND (@TeamOnly=0 OR e.ManagerEmployeeId=(SELECT EmployeeId FROM dbo.Employee WHERE UserId=@SenderUserId))
            """,
        DelegatedSender: "EXISTS(SELECT 1 FROM dbo.Employee e WHERE e.UserId=u.UserId AND e.IsActive=1)",
        BusinessPreview: "(e.DepartmentId IN @Departments OR e.ManagerEmployeeId IN @Managers)",
        BusinessSelectors: new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["departments"] = "SELECT Id,CONCAT(Code,N' — ',Name) [Text] FROM dbo.Department WHERE IsActive=1",
            ["managers"] = "SELECT EmployeeId Id,CONCAT(EmployeeCode,N' — ',FullName) [Text] FROM dbo.Employee WHERE IsActive=1"
        });
}
