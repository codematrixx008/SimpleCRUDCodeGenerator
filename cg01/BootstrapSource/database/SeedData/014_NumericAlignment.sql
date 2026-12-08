-- Scope  : Integration
-- Module : NumericAlignment
SET XACT_ABORT ON;
BEGIN TRAN;

INSERT dbo.AppSettings (SettingKey, Category, ValueType, DefaultValueJson, IsUserOverridable)
SELECT 'format.numericAlignment', 'DateTime', 'string', N'"right"', 1
WHERE NOT EXISTS (
    SELECT 1
    FROM dbo.AppSettings WITH (UPDLOCK, HOLDLOCK)
    WHERE SettingKey = 'format.numericAlignment'
);

COMMIT;
GO
