-- Scope  : Base
-- Module : AppPages
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppPages
(
    PageID          INT            NOT NULL CONSTRAINT PK_AppPages PRIMARY KEY,
    PageName        NVARCHAR(128)  NOT NULL,
    PageTitle       NVARCHAR(200)  NOT NULL,
    PageKey         NVARCHAR(128)  NOT NULL CONSTRAINT UQ_AppPages_PageKey UNIQUE,
    PrimaryTableID  INT            NULL CONSTRAINT FK_AppPages_AppTables REFERENCES dbo.AppTables(TableId),
    ShowInMenu      BIT            NOT NULL,
    SortOrder       INT            NULL,
    IsActive        BIT            NOT NULL CONSTRAINT DF_AppPages_IsActive DEFAULT (1)
);
GO
