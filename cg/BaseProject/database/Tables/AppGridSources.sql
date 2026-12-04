-- Scope  : Base
-- Module : AppGridSources
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGridSources
(
    SourceId        INT  NOT NULL PRIMARY KEY,
    GridId          INT  NOT NULL REFERENCES dbo.AppGrids(GridId),
    TableId         INT  NOT NULL REFERENCES dbo.[AppTables](TableId),
    ParentSourceId  INT  NULL,
    RelationId      INT  NULL
);
GO
