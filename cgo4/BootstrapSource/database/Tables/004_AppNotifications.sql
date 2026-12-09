-- Scope  : Integration
-- Module : AppNotifications
-- Final table definition. Source: 38 plus later schema changes.
CREATE TABLE dbo.AppNotifications
(
    NotificationId      BIGINT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppNotifications PRIMARY KEY,
    EventId             UNIQUEIDENTIFIER  NOT NULL CONSTRAINT UQ_AppNotifications_Event UNIQUE,
    EventType           VARCHAR(48)       NOT NULL,
    RelatedEntityTypeId INT               NULL,
    RelatedEntityId     NVARCHAR(64)      NULL,
    RelatedEntityName   NVARCHAR(150)     NULL,
    CreatedUtc          DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotifications_Created DEFAULT SYSUTCDATETIME(),
    MessageKey          VARCHAR(48)       NOT NULL CONSTRAINT DF_AppNotifications_Message DEFAULT 'NotificationOfficeNotice',
    Severity            VARCHAR(16)       NOT NULL CONSTRAINT DF_AppNotifications_Severity DEFAULT 'Normal',
    PanelKey            VARCHAR(32)       NOT NULL CONSTRAINT DF_AppNotifications_Panel DEFAULT 'Announcement',
    IsMandatory         BIT               NOT NULL CONSTRAINT DF_AppNotifications_Mandatory DEFAULT 0,
    StartsUtc           DATETIME2(3)      NOT NULL CONSTRAINT DF_AppNotifications_Start DEFAULT SYSUTCDATETIME(),
    ExpiresUtc          DATETIME2(3)      NULL,
    CreatedByOperator   NVARCHAR(80)      NULL,
    PublishCommandHash  BINARY(32)        NULL,
    PolicyVersion       VARCHAR(24)       NOT NULL CONSTRAINT DF_AppNotifications_PolicyVersion DEFAULT 'v1',
    GatePriority        INT               NULL,
    MaxPostpones        TINYINT           NOT NULL CONSTRAINT DF_AppNotifications_MaxPostpones DEFAULT 3,
    Allow15             BIT               NOT NULL CONSTRAINT DF_AppNotifications_Allow15 DEFAULT 1,
    Allow60             BIT               NOT NULL CONSTRAINT DF_AppNotifications_Allow60 DEFAULT 1,
    MessageVersion      TINYINT           NOT NULL CONSTRAINT DF_AppNotifications_MessageVersion DEFAULT 1,
    LockMode            VARCHAR(24)       NOT NULL CONSTRAINT DF_AppNotifications_LockMode DEFAULT 'Legacy',
    Subject             NVARCHAR(200)     NULL,
    CustomMessage       NVARCHAR(4000)    NULL,
    Category            NVARCHAR(80)      NULL,
    SenderUserId        INT               NULL,
    LockModule          VARCHAR(32)       NULL,
    CONSTRAINT CK_AppNotifications_LockModule CHECK ((LockMode='ModuleWriteLock' AND LockModule IS NOT NULL AND LEN(LockModule)>0) OR (LockMode<>'ModuleWriteLock' AND LockModule IS NULL)),
    CONSTRAINT CK_AppNotifications_LockMode CHECK (
        LockMode IN ('Legacy','None','ModuleWriteLock','ApplicationWriteLock','ApplicationFullLock')
        AND (LockMode NOT IN ('ModuleWriteLock','ApplicationWriteLock','ApplicationFullLock') OR IsMandatory=1)
        AND (LockMode<>'ApplicationFullLock' OR (Severity='CriticalL3' AND ExpiresUtc IS NULL
            AND MaxPostpones=0 AND Allow15=0 AND Allow60=0))
        AND (LockMode<>'None' OR IsMandatory=0)),
    CONSTRAINT CK_AppNotifications_RelatedEntity CHECK (
        (RelatedEntityTypeId IS NULL AND RelatedEntityId IS NULL AND RelatedEntityName IS NULL) OR
        (RelatedEntityTypeId IS NOT NULL AND RelatedEntityTypeId>0 AND RelatedEntityId IS NOT NULL AND LEN(RelatedEntityId)>0)),
    CONSTRAINT CK_AppNotifications_Severity CHECK (Severity IN ('Broadcast','Normal','Warning','CriticalL1','CriticalL2','CriticalL3')),
    CONSTRAINT CK_AppNotifications_Panel CHECK (PanelKey IN ('Employee','Announcement','Acknowledgement')),
    CONSTRAINT CK_AppNotifications_Mandatory CHECK (IsMandatory = 0 OR (PanelKey = 'Acknowledgement' AND Severity IN ('CriticalL1','CriticalL2','CriticalL3'))),
    CONSTRAINT CK_AppNotifications_Closure CHECK
        ((ExpiresUtc IS NULL OR ExpiresUtc > StartsUtc)
        AND (GatePriority IS NULL OR GatePriority BETWEEN 0 AND 100) AND MaxPostpones <= 10
        AND LEN(PolicyVersion)>0 AND MessageVersion>0
        AND (MaxPostpones=0 OR Allow15=1 OR Allow60=1))
);
GO
