-- Scope  : Base
-- Module : AppGridColumns
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGridColumns
(
    GridId           INT            NOT NULL REFERENCES dbo.AppGrids(GridId),
    ColumnId         INT            NOT NULL REFERENCES dbo.AppColumns(ColumnId),
    ColumnHeader     NVARCHAR(150)  NOT NULL,
    ColumnOrder      INT            NOT NULL,
    IsHidden         BIT            NOT NULL DEFAULT 0,
    IsLink           BIT            NOT NULL DEFAULT 0,
    DisplayType      NVARCHAR(32)   NOT NULL DEFAULT N'text',
    RendererKey      NVARCHAR(60)   NULL,
    ColumnWidth      INT            NULL,
    MinWidth         INT            NULL,
    Align            NVARCHAR(10)   NULL,
    HeaderAlignment  NVARCHAR(10)   NULL,
    Searchable       BIT            NOT NULL DEFAULT 1,
    OptionsJson      NVARCHAR(max)  NULL,
    Pinned           NVARCHAR(10)   NULL,
    ValueKind        NVARCHAR(24)   NULL,
    FormatJson       NVARCHAR(max)  NULL,
    CONSTRAINT CK_AppGridColumns_Format CHECK(FormatJson IS NULL OR ISJSON(FormatJson)=1),
    CONSTRAINT PK_AppGridColumns PRIMARY KEY(GridId,ColumnId),
    CONSTRAINT CK_AppGridColumns_Options CHECK(OptionsJson IS NULL OR ISJSON(OptionsJson)=1),
    CONSTRAINT CK_AppGridColumns_Align CHECK(Align IS NULL OR Align IN('left','center','right'))
);
GO
