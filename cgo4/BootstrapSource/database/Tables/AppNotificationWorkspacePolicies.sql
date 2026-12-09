-- Scope  : Base
-- Module : AppNotificationWorkspacePolicies
CREATE TABLE dbo.AppNotificationWorkspacePolicies
(
    PolicyVersion VARCHAR(24) NOT NULL CONSTRAINT PK_AppNotificationWorkspacePolicies PRIMARY KEY,
    Severity VARCHAR(16) NOT NULL,
    LockMode VARCHAR(24) NOT NULL,
    Priority INT NOT NULL,
    MaxPostpones TINYINT NOT NULL,
    Allow15 BIT NOT NULL,
    Allow60 BIT NOT NULL,
    IsCurrent BIT NOT NULL,
    ActorUserId INT NULL,
    CreatedUtc DATETIME2(3) NOT NULL DEFAULT SYSUTCDATETIME(),
    CONSTRAINT CK_AppNotificationWorkspacePolicies_Rule CHECK (
        (Severity IN ('CriticalL1','CriticalL2') AND LockMode IN ('ModuleWriteLock','ApplicationWriteLock')
          AND Priority BETWEEN 1 AND 99 AND MaxPostpones<=10 AND
          ((MaxPostpones=0 AND Allow15=0 AND Allow60=0) OR (MaxPostpones>0 AND (Allow15=1 OR Allow60=1))))
        OR (Severity='CriticalL3' AND LockMode='ApplicationFullLock' AND Priority=100 AND MaxPostpones=0 AND Allow15=0 AND Allow60=0))
);
GO
CREATE UNIQUE INDEX UX_AppNotificationWorkspacePolicies_Current ON dbo.AppNotificationWorkspacePolicies(Severity) WHERE IsCurrent=1;
GO
