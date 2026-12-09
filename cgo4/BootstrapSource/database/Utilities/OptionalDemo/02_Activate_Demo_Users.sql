-- Scope  : Project
-- Module : Activate_Demo_Users
-- PTS Office Employee development/demo setup.
-- In SSMS, select the isolated demo database after 01_Install_Optional_Demo_Data.sql.
-- Use a demo/test database. Each account activated here gets the same test password.
-- @EmployeeCode: use one Employee Code or ALL for all Employees.
-- @ActivatePendingUsers: set to 1 to also activate enabled accounts waiting for their first password.
-- Login ID: the UserCode in the result. Test password: Demo-Employee-2026!

SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;

DECLARE @EmployeeCode NVARCHAR(30) = N'EMP-001';
DECLARE @ActivatePendingUsers BIT = 0;

-- Precomputed ASP.NET Core Identity V3 hash for the test password above.
DECLARE @DemoPasswordHash NVARCHAR(400) = N'AQAAAAIAAYagAAAAEMmAS0P0Po8fw0p+RiGKXYl9TaLmpjrqvS4Yx7Ppa1heloHs2DAEKGebHrlR5XxoaQ==';

SET @EmployeeCode = NULLIF(LTRIM(RTRIM(@EmployeeCode)), N'');
IF @EmployeeCode IS NULL
    THROW 51940, 'Enter an Employee Code or ALL.', 1;

DECLARE @AllEmployees BIT = CASE WHEN UPPER(@EmployeeCode) = N'ALL' THEN 1 ELSE 0 END;
DECLARE @Targets TABLE (
    EmployeeId INT PRIMARY KEY,
    EmployeeCode NVARCHAR(30) NOT NULL,
    FullName NVARCHAR(150) NOT NULL,
    IsActive BIT NOT NULL
);
DECLARE @Changes TABLE (
    EmployeeId INT PRIMARY KEY,
    Outcome NVARCHAR(40) NOT NULL
);

BEGIN TRY
    BEGIN TRANSACTION;

    DECLARE @LockResult INT;
    EXEC @LockResult = sys.sp_getapplock
        @Resource = N'PTS.Office.MasterDataWrite',
        @LockMode = N'Exclusive',
        @LockOwner = N'Transaction',
        @LockTimeout = 10000;
    IF @LockResult < 0
        THROW 51941, 'Employee or user records are being updated. Run this script again.', 1;

    INSERT @Targets (EmployeeId, EmployeeCode, FullName, IsActive)
    SELECT EmployeeId, EmployeeCode, FullName, IsActive
    FROM dbo.Employee WITH (UPDLOCK, HOLDLOCK)
    WHERE @AllEmployees = 1 OR EmployeeCode = @EmployeeCode;

    IF @AllEmployees = 0 AND NOT EXISTS (SELECT 1 FROM @Targets)
        THROW 51942, 'The specified Employee Code was not found.', 1;

    DECLARE @ActivatedUtc DATETIME2(3) = SYSUTCDATETIME();

    DECLARE @CreatedUsers TABLE (UserId int PRIMARY KEY, UserCode nvarchar(50) NOT NULL);
    INSERT dbo.Users (UserCode, DisplayName, Email, IsActive, IsSignInAllowed, PasswordHash, ActivatedUtc)
    OUTPUT INSERTED.UserId, INSERTED.UserCode INTO @CreatedUsers
    SELECT t.EmployeeCode, t.FullName, e.Email, 1, 1, @DemoPasswordHash, @ActivatedUtc
    FROM @Targets AS t JOIN dbo.Employee e ON e.EmployeeId=t.EmployeeId
    WHERE t.IsActive = 1
      AND e.UserId IS NULL
      AND NOT EXISTS (
          SELECT 1 FROM dbo.Users AS u WITH (UPDLOCK, HOLDLOCK)
          WHERE u.UserCode = t.EmployeeCode
      );

    UPDATE e SET UserId=u.UserId
    OUTPUT INSERTED.EmployeeId, N'Created and activated' INTO @Changes(EmployeeId,Outcome)
    FROM dbo.Employee e JOIN @Targets t ON t.EmployeeId=e.EmployeeId JOIN @CreatedUsers u ON u.UserCode=t.EmployeeCode
    WHERE e.UserId IS NULL;

    IF @ActivatePendingUsers = 1
    BEGIN
        UPDATE u
        SET PasswordHash = @DemoPasswordHash, ActivatedUtc = @ActivatedUtc
        OUTPUT t.EmployeeId, N'Pending account activated' INTO @Changes (EmployeeId, Outcome)
        FROM dbo.Users AS u
        JOIN dbo.Employee e ON e.UserId=u.UserId JOIN @Targets AS t ON t.EmployeeId=e.EmployeeId
        WHERE t.IsActive = 1 AND u.IsActive = 1 AND u.IsSignInAllowed=1
          AND u.ActivatedUtc IS NULL AND u.PasswordHash IS NULL;
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0
        ROLLBACK TRANSACTION;
    THROW;
END CATCH;

SELECT t.EmployeeCode, t.FullName, u.UserCode,
       CASE
           WHEN c.EmployeeId IS NOT NULL THEN c.Outcome
           WHEN t.IsActive = 0 THEN N'Skipped: inactive Employee'
           WHEN u.UserId IS NULL THEN N'Skipped: UserCode already in use'
           WHEN u.IsActive = 0 THEN N'Skipped: disabled account'
           WHEN u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL THEN N'Already active'
           WHEN u.ActivatedUtc IS NULL AND u.PasswordHash IS NULL THEN N'Pending: set @ActivatePendingUsers = 1'
           ELSE N'Skipped: incomplete credentials'
       END AS ActivationResult
FROM @Targets AS t
LEFT JOIN @Changes AS c ON c.EmployeeId = t.EmployeeId
LEFT JOIN dbo.Employee e ON e.EmployeeId=t.EmployeeId
LEFT JOIN dbo.Users AS u ON u.UserId=e.UserId
ORDER BY t.EmployeeCode;
