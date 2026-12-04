-- Scope  : Base
-- Module : NotificationSettings
INSERT dbo.AppPreferenceDefaultSignal(Id, Revision) VALUES (1, NEWID());
IF NOT EXISTS(SELECT 1 FROM dbo.AppSettings WHERE SettingKey='notification.quietHours')
    INSERT dbo.AppSettings(SettingKey,Category,ValueType,DefaultValueJson,IsUserOverridable)
    VALUES('notification.quietHours','Notification','string',N'"off"',1);

GO
