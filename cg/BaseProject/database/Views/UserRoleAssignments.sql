-- Scope  : Base
-- Module : UserRoleAssignments
-- Final definition from source 48.
CREATE OR ALTER VIEW dbo.UserRoleAssignments AS
 SELECT m.UserRoleId,m.UserId,m.RoleId,u.UserCode,u.DisplayName AS UserName,r.Code AS RoleCode,r.Name AS RoleName,
 u.IsActive AS UserActive,r.IsActive AS RoleActive,m.AssignedUtc,m.AssignedByUserId
 FROM dbo.UserRoles m JOIN dbo.Users u ON u.UserId=m.UserId JOIN dbo.Roles r ON r.Id=m.RoleId;
GO
