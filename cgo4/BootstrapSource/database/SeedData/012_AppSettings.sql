-- Scope  : Base
-- Module : AppSettings
SET XACT_ABORT ON;
BEGIN TRAN;
INSERT dbo.AppSettings(SettingKey, Category, ValueType, DefaultValueJson, IsUserOverridable)
SELECT v.SettingKey, v.Category, v.ValueType, v.DefaultValueJson, 1
FROM (VALUES
    ('ui.language', 'Language', 'string', N'"en"'),
    ('format.date', 'DateTime', 'string', N'"default"'),
    ('format.time', 'DateTime', 'string', N'"default"'),
    ('format.timeZone', 'DateTime', 'string', N'"UTC"'),
    ('grid.density', 'Grid', 'string', N'"normal"'),
    ('grid.cellWrap', 'Grid', 'boolean', N'false'),
    ('grid.horizontalLines', 'Grid', 'boolean', N'true'),
    ('grid.verticalLines', 'Grid', 'boolean', N'true'),
    ('grid.verticalAlign', 'Grid', 'string', N'"top"')
) v(SettingKey, Category, ValueType, DefaultValueJson)
WHERE NOT EXISTS (SELECT 1 FROM dbo.AppSettings s WHERE s.SettingKey=v.SettingKey);
INSERT dbo.AppUserPreferences(UserId, SettingKey, ValueJson)
SELECT l.UserId, 'ui.language', N'"'+STRING_ESCAPE(l.LanguageCode,'json')+N'"'
FROM dbo.UserLanguagePreferences l
WHERE NOT EXISTS (SELECT 1 FROM dbo.AppUserPreferences p WHERE p.UserId=l.UserId AND p.SettingKey='ui.language');
DELETE FROM dbo.UserLanguagePreferences;
COMMIT;
GO
