-- Scope  : Base
-- Module : AppGrids
-- Final table definition. Source: 01 plus later schema changes.
CREATE TABLE dbo.AppGrids
(
    GridId         INT  NOT NULL PRIMARY KEY CONSTRAINT CK_AppGrids_GridId_Range CHECK(GridId BETWEEN 1001 AND 1999),
    TableId        INT  NOT NULL REFERENCES dbo.[AppTables](TableId),
    RowIdColumnId  INT  NOT NULL,
    OpenTabId      INT  NULL,
    SchemaVersion  INT  NOT NULL CHECK(SchemaVersion>0),
    ExecutionMode  VARCHAR(16) NOT NULL,
    ExecutionRouteKey VARCHAR(40) NULL,
    CONSTRAINT CK_AppGrids_Execution CHECK (
        (ExecutionMode = 'Standard' AND ExecutionRouteKey IS NULL
         AND (GridId BETWEEN 1010 AND 1015 OR GridId > 1041))
        OR (ExecutionMode = 'Specialized' AND ExecutionRouteKey IS NOT NULL
            AND ExecutionRouteKey IN ('LiveSpecialized','EmployeePhones','OwnerAddresses',
                'AppChoiceGroup','OwnerDocuments','OwnerNotes','Attachment','ApplicationLogs','Notification'))
    )
);
GO
