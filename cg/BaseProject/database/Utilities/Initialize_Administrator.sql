-- Scope  : Integration
-- Module : Initialize_Administrator
-- Smart Office: first standalone administrator (SQL Server 2019+).
-- Run in the intended fresh database AFTER Combined_Setup.sql, before starting the API.
-- For isolated first-login testing: the package-specific initial password is supplied
-- separately. Only its ASP.NET Core Identity V3 password hash is stored here.
-- Before any production deployment replace @PasswordHash with an Identity-compatible
-- hash for a unique deployment credential. Never reuse the supplied test credential.
-- This utility is not a password reset, migration, or existing-user promotion tool.

SET NOCOUNT ON;
SET XACT_ABORT ON;
-- Filtered indexes require these options even in a new sqlcmd connection.
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;

IF @@TRANCOUNT <> 0
    THROW 51954, 'Run the administrator setup outside an existing transaction.', 1;

DECLARE @UserCode NVARCHAR(50) = N'ADMIN';
DECLARE @DisplayName NVARCHAR(150) = N'System Administrator';
DECLARE @PasswordHash NVARCHAR(400) = N'AQAAAAIAAYagAAAAEHWg3EA6W05wVmUs85+MfIWMANHOTuBypyl+DqFu9fkb+/+KNv/otYOUo0p/gPy52A==';
DECLARE @UserId INT;
DECLARE @RoleId INT;
DECLARE @NowUtc DATETIME2(3) = SYSUTCDATETIME();

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @LockResult INT;
    EXEC @LockResult = sys.sp_getapplock
        @Resource = N'PTS.Office.MasterDataWrite',
        @LockMode = N'Exclusive',
        @LockOwner = N'Transaction',
        @LockTimeout = 10000;

    IF @LockResult < 0
        THROW 51955, 'Account or master data is being updated. Retry setup.', 1;

    -- Reject existing installations; never overwrite credentials or roles.
    IF EXISTS (SELECT 1 FROM dbo.Users WITH (UPDLOCK, HOLDLOCK))
        THROW 51956, 'Expected zero Users. Setup aborted without changes.', 1;

    SELECT @RoleId = Id
    FROM dbo.Roles WITH (UPDLOCK, HOLDLOCK)
    WHERE Code COLLATE Latin1_General_100_BIN2 = N'ADMIN'
        AND IsActive = 1;

    IF @RoleId IS NULL
        THROW 51957, 'The active ADMIN system role is missing. Run the current Combined_Setup.sql first.', 1;

    INSERT dbo.Users
    (
        UserCode,
        DisplayName,
        IsActive,
        IsSystemAccount,
        PasswordHash,
        ActivatedUtc,
        PasswordChangedUtc
    )
    VALUES
    (
        @UserCode,
        @DisplayName,
        1,
        1,
        @PasswordHash,
        @NowUtc,
        @NowUtc
    );

    SET @UserId = CONVERT(INT, SCOPE_IDENTITY());

    INSERT dbo.UserRoles (UserId, RoleId, AssignedByUserId)
    VALUES (@UserId, @RoleId, @UserId);

    INSERT dbo.UserAccountActivity
    (
        TargetUserId,
        ActorUserId,
        Action,
        Result,
        RelatedRoleId,
        RelatedRoleCode,
        RelatedRoleName
    )
    SELECT @UserId, @UserId, N'RoleAssigned', N'Succeeded', Id, Code, Name
    FROM dbo.Roles
    WHERE Id = @RoleId;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;

-- Return non-secret setup results only.
SELECT u.UserId, u.UserCode, u.DisplayName, u.IsSystemAccount, u.IsActive,
       u.ActivatedUtc, r.Id AS RoleId, r.Code AS RoleCode
FROM dbo.Users AS u
INNER JOIN dbo.UserRoles AS ur ON ur.UserId = u.UserId
INNER JOIN dbo.Roles AS r ON r.Id = ur.RoleId
WHERE u.UserId = @UserId;

PRINT 'PASS: standalone administrator created and ADMIN role assigned.';
GO
