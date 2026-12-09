-- Scope  : Base
-- Module : AppTabs
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppTabs
(
    TabID      INT            NOT NULL CONSTRAINT PK_AppTabs PRIMARY KEY,
    TabName    NVARCHAR(128)  NOT NULL,
    TabTitle   NVARCHAR(200)  NOT NULL,
    TabType    NVARCHAR(40)   NOT NULL,
    SortOrder  INT            NOT NULL,
    FormID     INT            NULL,
    GridID     INT            NULL CONSTRAINT FK_AppTabs_AppGrids REFERENCES dbo.AppGrids(GridId),
    IsVisible  BIT            NOT NULL CONSTRAINT DF_AppTabs_IsVisible DEFAULT (1),
    IsActive   BIT            NOT NULL CONSTRAINT DF_AppTabs_IsActive DEFAULT (1)
);
GO
