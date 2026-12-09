-- Scope  : Base
-- Module : TR_AppSettings_PreferenceDefaultSignal
-- Final definition from source 42.
CREATE OR ALTER TRIGGER dbo.TR_AppSettings_PreferenceDefaultSignal ON dbo.AppSettings
AFTER INSERT, UPDATE, DELETE
AS
BEGIN
    SET NOCOUNT ON;
    IF EXISTS (
        SELECT 1 FROM inserted i FULL JOIN deleted d ON d.SettingKey=i.SettingKey
        WHERE (COALESCE(i.SettingKey,d.SettingKey) LIKE 'format.%'
             OR COALESCE(i.SettingKey,d.SettingKey) LIKE 'grid.%'
             OR COALESCE(i.SettingKey,d.SettingKey) IN ('ui.language','notification.quietHours'))
         AND EXISTS (SELECT i.DefaultValueJson,i.ValueJson,i.IsUserOverridable
                     EXCEPT SELECT d.DefaultValueJson,d.ValueJson,d.IsUserOverridable))
        UPDATE dbo.AppPreferenceDefaultSignal SET Revision=NEWID() WHERE Id=1;
END;
GO
