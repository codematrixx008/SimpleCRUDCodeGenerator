-- Scope  : Base
-- Module : NotificationWorkspacePolicies
INSERT dbo.AppNotificationWorkspacePolicies(PolicyVersion,Severity,LockMode,Priority,MaxPostpones,Allow15,Allow60,IsCurrent)
VALUES ('workspace-l1-v1','CriticalL1','ModuleWriteLock',1,3,1,1,1),
       ('workspace-l2-v1','CriticalL2','ApplicationWriteLock',2,1,1,0,1),
       ('workspace-l3-v1','CriticalL3','ApplicationFullLock',100,0,0,0,1);
GO
