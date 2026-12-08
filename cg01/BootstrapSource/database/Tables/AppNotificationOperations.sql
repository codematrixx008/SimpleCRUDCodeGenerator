-- Scope  : Base
-- Module : AppNotificationOperations
-- Final table definition. Source: 41 plus later schema changes.
CREATE TABLE dbo.AppNotificationOperations
(
    OperationId   BIGINT        IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotificationOperations PRIMARY KEY,
    ActionName    VARCHAR(16)   NOT NULL CONSTRAINT CK_AppNotificationOperations_Action CHECK (ActionName IN ('Publish','Replay','Purge')),
    OperatorName  NVARCHAR(80)  NOT NULL,
    ReferenceId   BIGINT        NULL,
    OccurredUtc   DATETIME2(3)  NOT NULL CONSTRAINT DF_AppNotificationOperations_Occurred DEFAULT SYSUTCDATETIME()
);
GO

-- Indexes
CREATE INDEX IX_AppNotificationOperations_Reference ON dbo.AppNotificationOperations(ActionName,ReferenceId);
GO

CREATE INDEX IX_AppNotificationOperations_Occurred ON dbo.AppNotificationOperations(OccurredUtc,OperationId);
GO
