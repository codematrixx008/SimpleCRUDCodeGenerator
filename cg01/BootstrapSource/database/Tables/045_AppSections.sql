-- Scope  : Base
-- Module : AppSections
-- Final table definition. Source: 25 plus later schema changes.
CREATE TABLE dbo.AppSections
(
    SectionID        INT            NOT NULL CONSTRAINT PK_AppSections PRIMARY KEY,
    SectionName      NVARCHAR(128)  NOT NULL CONSTRAINT UQ_AppSections_SectionName UNIQUE,
    SectionTitle     NVARCHAR(200)  NOT NULL,
    SectionType      NVARCHAR(40)   NOT NULL,
    FormID           INT            NULL,
    GridID           INT            NULL CONSTRAINT FK_AppSections_AppGrids REFERENCES dbo.AppGrids(GridId),
    SortOrder        INT            NOT NULL,
    IsCollapsible    BIT            NOT NULL,
    DefaultExpanded  BIT            NOT NULL,
    IsVisible        BIT            NOT NULL CONSTRAINT DF_AppSections_IsVisible DEFAULT (1)
);
GO
