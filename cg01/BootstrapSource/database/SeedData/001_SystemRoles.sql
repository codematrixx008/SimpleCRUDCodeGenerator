-- Scope  : Base
-- Module : SystemRoles
-- Reserved system role; resolve identity by stable code, not a fixed ID.
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Code=N'ADMIN')
    INSERT dbo.Roles(Code,Name,IsActive,Description)
    VALUES(N'ADMIN',N'Administrator',1,N'Initial system administrator');
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Code COLLATE Latin1_General_100_BIN2=N'ADMIN' AND IsActive=1)
    THROW 51950, 'The reserved ADMIN role must be active.', 1;
GO
