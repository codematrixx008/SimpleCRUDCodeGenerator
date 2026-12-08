-- Scope  : Base
-- Module : AppGridUserPreferences
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGridUserPreferences
(
    GridId               INT            NOT NULL REFERENCES dbo.AppGrids(GridId),
    UserId               INT            NOT NULL REFERENCES dbo.Users(UserId),
    PreferenceJson       NVARCHAR(max)  NOT NULL CHECK(ISJSON(PreferenceJson)=1),
    SchemaVersionAtSave  INT            NOT NULL CHECK(SchemaVersionAtSave>0),
    UpdatedUtc           DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RowVersion           ROWVERSION     NOT NULL,
    CONSTRAINT PK_AppGridUserPreferences PRIMARY KEY(GridId,UserId)
);
GO
