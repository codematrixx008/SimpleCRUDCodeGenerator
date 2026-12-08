-- Scope  : Base
-- Module : AppChoices
-- Final table definition. Source: 13 plus later schema changes.
CREATE TABLE dbo.AppChoices
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppChoices PRIMARY KEY,
    GroupId      INT            NOT NULL CONSTRAINT FK_AppChoices_Groups REFERENCES dbo.AppChoicesGroups(Id),
    ChoiceCode   NVARCHAR(100)  NOT NULL,
    ChoiceName   NVARCHAR(200)  NOT NULL,
    Notes        NVARCHAR(500)  NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_AppChoices_Active DEFAULT 1,
    IsDeleted    BIT            NOT NULL CONSTRAINT DF_AppChoices_Deleted DEFAULT 0,
    CreatedDate  DATETIME2(3)   NOT NULL CONSTRAINT DF_AppChoices_Created DEFAULT SYSUTCDATETIME(),
    ModifiedDT   DATETIME2(3)   NULL,
    CreatedBy    INT            NULL,
    ModifiedBy   INT            NULL
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_AppChoices_GroupCode ON dbo.AppChoices(GroupId, ChoiceCode)
        WHERE IsDeleted = 0;
GO

CREATE UNIQUE INDEX UX_AppChoices_GroupName ON dbo.AppChoices(GroupId, ChoiceName)
        WHERE IsDeleted = 0;
GO

CREATE INDEX IX_AppChoices_Group_Active ON dbo.AppChoices(GroupId, IsDeleted, IsActive);
GO
