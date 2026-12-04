-- Scope  : Base
-- Module : AppTables
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppTables
(
    TableId               INT            NOT NULL PRIMARY KEY,
    TableName             SYSNAME        NOT NULL UNIQUE,
    PrimaryKeyColumnId    INT            NOT NULL,
    TableLabel            NVARCHAR(100)  NOT NULL,
    SoftDeleteColumnName  SYSNAME        NULL,
    IsStandardGridSource  BIT            NOT NULL DEFAULT 0
);
GO
