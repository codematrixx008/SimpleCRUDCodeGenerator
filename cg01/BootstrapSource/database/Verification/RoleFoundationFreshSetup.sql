-- Scope  : Integration
-- Module : RoleFoundationFreshSetup
-- Run as part of clean installation, before SQL administrator bootstrap.
IF NOT EXISTS (SELECT 1 FROM dbo.Roles WHERE Code COLLATE Latin1_General_100_BIN2=N'ADMIN' AND IsActive=1)
    THROW 51950, 'Missing active ADMIN system role.', 1;
IF EXISTS (SELECT 1 FROM dbo.Users) OR EXISTS (SELECT 1 FROM dbo.Employee)
    THROW 51951, 'Fresh production setup must not create employee or user records before bootstrap.', 1;
PRINT 'PASS: ADMIN role exists; no production demo employee/user records.';
GO
