-- Scope  : Project
-- Module : Install_Optional_Demo_Data
-- Development/test only. Run after successful fresh administrator verification.
-- Only a fresh isolated demo database is supported. Never run on company data.
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;

IF @@TRANCOUNT <> 0
    THROW 51710, 'Run optional demo setup outside an existing transaction.', 1;

BEGIN TRY
    BEGIN TRANSACTION;
    IF EXISTS (SELECT 1 FROM dbo.Employee WITH (UPDLOCK, HOLDLOCK))
        OR (SELECT COUNT(*) FROM dbo.Users WITH (UPDLOCK, HOLDLOCK)) <> 1
        OR NOT EXISTS (
            SELECT 1 FROM dbo.Users u
            JOIN dbo.UserRoles ur ON ur.UserId = u.UserId
            JOIN dbo.Roles r ON r.Id = ur.RoleId
            WHERE u.IsSystemAccount=1 AND u.IsActive = 1
              AND u.ActivatedUtc IS NOT NULL AND u.PasswordHash IS NOT NULL
              AND r.Code = N'ADMIN' AND r.IsActive = 1
        )
        THROW 51710, 'Optional demo setup requires the verified fresh administrator and zero Employees.', 1;

    IF NOT EXISTS(SELECT 1 FROM dbo.Department WHERE Code=N'ENG') INSERT dbo.Department(Code,Name,CityName) VALUES(N'ENG',N'Engineering',N'Nagpur');
    IF NOT EXISTS(SELECT 1 FROM dbo.Skill WHERE Code=N'SQL') INSERT dbo.Skill(Code,Name) VALUES(N'SQL',N'SQL'),(N'REACT',N'React');
    IF NOT EXISTS(SELECT 1 FROM dbo.Country WHERE IsoCode='IN') INSERT dbo.Country(IsoCode,Name) VALUES('IN',N'India');
    IF NOT EXISTS(SELECT 1 FROM dbo.Country WHERE IsoCode='GB') INSERT dbo.Country(IsoCode,Name) VALUES('GB',N'United Kingdom');
    DECLARE @India int=(SELECT Id FROM dbo.Country WHERE IsoCode='IN'), @Uk int=(SELECT Id FROM dbo.Country WHERE IsoCode='GB');
    IF NOT EXISTS(SELECT 1 FROM dbo.State WHERE CountryId=@India AND Code=N'MH') INSERT dbo.State(CountryId,Code,Name) VALUES(@India,N'MH',N'Maharashtra');
    IF NOT EXISTS(SELECT 1 FROM dbo.State WHERE CountryId=@Uk AND Code=N'ENG') INSERT dbo.State(CountryId,Code,Name) VALUES(@Uk,N'ENG',N'England');
    DECLARE @Mh int=(SELECT Id FROM dbo.State WHERE CountryId=@India AND Code=N'MH'), @England int=(SELECT Id FROM dbo.State WHERE CountryId=@Uk AND Code=N'ENG');
    IF NOT EXISTS(SELECT 1 FROM dbo.City WHERE StateId=@Mh AND Code=N'NGP') INSERT dbo.City(StateId,Code,Name) VALUES(@Mh,N'NGP',N'Nagpur');
    IF NOT EXISTS(SELECT 1 FROM dbo.City WHERE StateId=@England AND Code=N'LON') INSERT dbo.City(StateId,Code,Name) VALUES(@England,N'LON',N'London');
    DECLARE @Currency int=(SELECT Id FROM dbo.Currency WHERE IsoCode='INR'),
        @Department int=(SELECT Id FROM dbo.Department WHERE Code=N'ENG'),
        @Status int=(SELECT c.Id FROM dbo.AppChoices c WHERE c.GroupId=2 AND c.ChoiceCode=N'active'),
        @City int=(SELECT Id FROM dbo.City WHERE StateId=@Mh AND Code=N'NGP'),
        @TimeZone int=(SELECT Id FROM dbo.TimeZoneCatalog WHERE IanaId=N'Asia/Kolkata');
    IF NOT EXISTS(SELECT 1 FROM dbo.Employee WHERE EmployeeCode=N'EMP-001')
        INSERT dbo.Employee(EmployeeCode,FullName,Description,Email,SalaryCurrencyId,StatusChoiceId,Quantity,SalaryAmount,GrowthPercent,DepartmentId,CountryId,StateId,CityId,MeetingLocalAt,MeetingTimeZoneId,BirthDate,WorkStartTime,LargeReferenceNo,NotesHtml,RecordedAt)
        VALUES(N'EMP-001',N'राहुल शर्मा',N'Engineering lead',N'emp-001@example.test',@Currency,@Status,1.125,85000.2500,12.50,@Department,@India,@Mh,@City,'2026-12-10T14:00:00',@TimeZone,'1992-04-22','09:00',9223372036854775807,N'<p>Engineering notes</p>','2026-11-18T09:15:00+05:30');
    IF NOT EXISTS(SELECT 1 FROM dbo.Employee WHERE EmployeeCode=N'EMP-002')
        INSERT dbo.Employee(EmployeeCode,FullName,Description,Email,SalaryCurrencyId,StatusChoiceId,Quantity,SalaryAmount,GrowthPercent,DepartmentId,ManagerEmployeeId)
        SELECT N'EMP-002',N'Priya Rao',N'Engineer',N'emp-002@example.test',@Currency,@Status,0,72000,0,@Department,EmployeeId FROM dbo.Employee WHERE EmployeeCode=N'EMP-001';
    DECLARE @Owner int=(SELECT EmployeeId FROM dbo.Employee WHERE EmployeeCode=N'EMP-001');
    IF NOT EXISTS(SELECT 1 FROM dbo.Phones WHERE employeeId=@Owner)
        INSERT dbo.Phones(employeeId,phoneType,dial,fullPhone,remarks) VALUES(@Owner,N'Work',1,N'+91 00000 01001',N'Demo phone');
    IF NOT EXISTS(SELECT 1 FROM dbo.Addresses WHERE entityTypeId=102 AND entityId=CONVERT(nvarchar(64),@Owner))
        INSERT dbo.Addresses(entityTypeId,entityId,addressType,completeAddress,map) VALUES(102,CONVERT(nvarchar(64),@Owner),N'Business',N'Nagpur, Maharashtra',0);

    IF EXISTS (
        SELECT 1 FROM dbo.Employee e
        JOIN dbo.Users sameCode ON sameCode.UserCode=e.EmployeeCode
        WHERE e.EmployeeCode IN (N'EMP-001', N'EMP-002')
          AND e.UserId IS NULL
    )
        THROW 51711, 'An unlinked EmployeeCode conflicts with an existing UserCode. Optional demo setup aborted.', 1;
    INSERT dbo.Users(UserCode, DisplayName, Email, IsActive, IsSignInAllowed)
    SELECT e.EmployeeCode, e.FullName, e.Email, 1, e.IsActive
    FROM dbo.Employee e
    WHERE e.EmployeeCode IN (N'EMP-001', N'EMP-002')
      AND e.UserId IS NULL;
    UPDATE e SET UserId=u.UserId FROM dbo.Employee e JOIN dbo.Users u ON u.UserCode=e.EmployeeCode
    WHERE e.EmployeeCode IN (N'EMP-001',N'EMP-002') AND e.UserId IS NULL;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
PRINT 'PASS: optional demo data and pending employee accounts installed.';
GO
