-- Scope  : Project
-- Module : Employee
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Employee
(
    EmployeeId                   INT                IDENTITY(1,1) NOT NULL CONSTRAINT PK_Employee PRIMARY KEY,
    UserId                       INT                NULL CONSTRAINT FK_Employee_UserId REFERENCES dbo.Users(UserId),
    EmployeeCode                 NVARCHAR(30)       NOT NULL CONSTRAINT UQ_Employee_EmployeeCode UNIQUE,
    FullName                     NVARCHAR(150)      NOT NULL,
    Description                  NVARCHAR(MAX)      NOT NULL,
    NotesHtml                    NVARCHAR(MAX)      NULL,
    Email                        NVARCHAR(254)      NOT NULL CONSTRAINT CK_Employee_Email_NotBlank CHECK(LEN(LTRIM(RTRIM(Email))) > 0),
    Phone                        NVARCHAR(30)       NULL,
    Website                      NVARCHAR(500)      NULL,
    IsActive                     BIT                NOT NULL CONSTRAINT DF_Employee_IsActive DEFAULT 1,
    ConsentStatus                BIT                NULL,
    Age                          INT                NULL,
    LargeReferenceNo             BIGINT             NULL,
    Quantity                     DECIMAL(18,3)      NOT NULL,
    SalaryAmount                 DECIMAL(19,4)      NOT NULL,
    SalaryCurrencyId             INT                NOT NULL CONSTRAINT FK_Employee_SalaryCurrencyId REFERENCES dbo.Currency(Id),
    GrowthPercent                DECIMAL(9,4)       NOT NULL,
    ApproximateMeasurement       FLOAT              NULL,
    BirthDate                    DATE               NULL,
    WorkStartTime                TIME(0)            NULL,
    MeetingLocalAt               DATETIME2(3)       NULL,
    MeetingTimeZoneId            INT                NULL CONSTRAINT FK_Employee_MeetingTimeZoneId REFERENCES dbo.TimeZoneCatalog(Id),
    CreatedUtc                   DATETIME2(3)       NOT NULL CONSTRAINT DF_Employee_CreatedUtc DEFAULT SYSUTCDATETIME(),
    RecordedAt                   DATETIMEOFFSET(3)  NULL,
    ExternalGuid                 UNIQUEIDENTIFIER   NULL,
    ExtraDataJson                NVARCHAR(MAX)      NULL,
    RowVersion                   ROWVERSION         NOT NULL,
    GenderChoiceId               INT                NULL CONSTRAINT FK_Employee_GenderChoiceId REFERENCES dbo.AppChoices(Id),
    StatusChoiceId               INT                NOT NULL CONSTRAINT FK_Employee_StatusChoiceId REFERENCES dbo.AppChoices(Id),
    EmploymentTypeChoiceId       INT                NULL CONSTRAINT FK_Employee_EmploymentTypeChoiceId REFERENCES dbo.AppChoices(Id),
    SourceChoiceId               INT                NULL CONSTRAINT FK_Employee_SourceChoiceId REFERENCES dbo.AppChoices(Id),
    CustomLabel                  NVARCHAR(100)      NULL,
    DepartmentId                 INT                NULL CONSTRAINT FK_Employee_DepartmentId REFERENCES dbo.Department(Id),
    ManagerEmployeeId            INT                NULL CONSTRAINT FK_Employee_ManagerEmployeeId REFERENCES dbo.Employee(EmployeeId),
    CountryId                    INT                NULL CONSTRAINT FK_Employee_CountryId REFERENCES dbo.Country(Id),
    StateId                      INT                NULL CONSTRAINT FK_Employee_StateId REFERENCES dbo.State(Id),
    CityId                       INT                NULL CONSTRAINT FK_Employee_CityId REFERENCES dbo.City(Id),
    PhotoFileId                  INT                NULL CONSTRAINT FK_Employee_PhotoFileId REFERENCES dbo.FileAsset(Id),
    ResumeFileId                 INT                NULL CONSTRAINT FK_Employee_ResumeFileId REFERENCES dbo.FileAsset(Id),
    CreatedByUserId              INT                NULL CONSTRAINT FK_Employee_CreatedByUserId REFERENCES dbo.Users(UserId),
    ModifiedByUserId             INT                NULL CONSTRAINT FK_Employee_ModifiedByUserId REFERENCES dbo.Users(UserId),
    ModifiedUtc                  DATETIME2(3)       NULL,
    RemoteWorkAllowed            BIT                NOT NULL CONSTRAINT DF_Employee_RemoteWork DEFAULT(0),
    PreferredContactMethodsJson  NVARCHAR(100)      NOT NULL CONSTRAINT DF_Employee_ContactMethods DEFAULT(N'[]'),
    CONSTRAINT CK_Employee_JSON CHECK (ExtraDataJson IS NULL OR ISJSON(ExtraDataJson)=1),
    CONSTRAINT CK_Employee_Age CHECK (Age >= 0),
    CONSTRAINT CK_Employee_Meeting CHECK ((MeetingLocalAt IS NULL AND MeetingTimeZoneId IS NULL) OR (MeetingLocalAt IS NOT NULL AND MeetingTimeZoneId IS NOT NULL)),
    CONSTRAINT CK_Employee_ContactMethods CHECK(ISJSON(PreferredContactMethodsJson)=1 AND LEFT(LTRIM(PreferredContactMethodsJson),1)=N'[')
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_Employee_UserId ON dbo.Employee(UserId) WHERE UserId IS NOT NULL;
GO
CREATE INDEX IX_Employee_FullName ON dbo.Employee(FullName);
GO

CREATE INDEX IX_Employee_ManagerEmployeeId ON dbo.Employee(ManagerEmployeeId);
GO

CREATE INDEX IX_Employee_DepartmentId ON dbo.Employee(DepartmentId);
GO

CREATE INDEX IX_Employee_StateId ON dbo.Employee(StateId);
GO

CREATE INDEX IX_Employee_CityId ON dbo.Employee(CityId);
GO
