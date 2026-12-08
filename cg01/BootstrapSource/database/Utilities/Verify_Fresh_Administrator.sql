-- Scope  : Integration
-- Module : Verify_Fresh_Administrator
-- Run on the freshly initialized database, after successful Initialize_Administrator.sql and before optional demo data.
-- Read-only: do not use on an already populated production database as a freshness assertion.
IF (SELECT COUNT(*) FROM dbo.Users) <> 1
    THROW 51952, 'Expected one standalone user.', 1;
IF NOT EXISTS (
    SELECT 1 FROM dbo.Users u JOIN dbo.UserRoles ur ON ur.UserId=u.UserId JOIN dbo.Roles r ON r.Id=ur.RoleId
    WHERE u.IsSystemAccount=1 AND u.IsSignInAllowed=1 AND u.IsActive=1 AND u.PasswordHash IS NOT NULL AND u.ActivatedUtc IS NOT NULL
      AND r.Code COLLATE Latin1_General_100_BIN2=N'ADMIN' AND r.IsActive=1
)
    THROW 51953, 'Initial administrator is missing its active ADMIN assignment or credential state.', 1;
SELECT u.UserId,u.UserCode,u.DisplayName,u.IsSystemAccount,r.Id AS RoleId,r.Code AS RoleCode
FROM dbo.Users u JOIN dbo.UserRoles ur ON ur.UserId=u.UserId JOIN dbo.Roles r ON r.Id=ur.RoleId;
PRINT 'PASS: standalone administrator and assigned ADMIN role.';
GO
