-- Scope  : Base
-- Module : AppChoicesGroups
-- Final table definition. Source: 13 plus later schema changes.
CREATE TABLE dbo.AppChoicesGroups
(
    Id           INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppChoicesGroups PRIMARY KEY,
    GroupKey     NVARCHAR(80)   NOT NULL,
    GroupName    NVARCHAR(200)  NOT NULL,
    Notes        NVARCHAR(500)  NULL,
    IsActive     BIT            NOT NULL CONSTRAINT DF_AppChoicesGroups_Active DEFAULT 1,
    IsDeleted    BIT            NOT NULL CONSTRAINT DF_AppChoicesGroups_Deleted DEFAULT 0,
    CreatedDate  DATETIME2(3)   NOT NULL CONSTRAINT DF_AppChoicesGroups_Created DEFAULT SYSUTCDATETIME(),
    ModifiedDT   DATETIME2(3)   NULL,
    CreatedBy    INT            NULL,
    ModifiedBy   INT            NULL
);
GO

-- Indexes
CREATE UNIQUE INDEX UX_AppChoicesGroups_GroupKey ON dbo.AppChoicesGroups(GroupKey);
GO
