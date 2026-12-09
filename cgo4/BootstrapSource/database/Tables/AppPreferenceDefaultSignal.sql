-- Scope  : Base
-- Module : AppPreferenceDefaultSignal
-- Final table definition. Source: 42 plus later schema changes.
CREATE TABLE dbo.AppPreferenceDefaultSignal
(
    Id        TINYINT           NOT NULL PRIMARY KEY CHECK(Id=1),
    Revision  UNIQUEIDENTIFIER  NOT NULL
);
GO
