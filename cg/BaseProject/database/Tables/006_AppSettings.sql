-- Scope  : Base
-- Module : AppSettings
-- Final table definition. Source: 31 plus later schema changes.
CREATE TABLE dbo.AppSettings
(
    SettingKey         VARCHAR(64)    NOT NULL PRIMARY KEY,
    Category           VARCHAR(24)    NOT NULL,
    ValueType          VARCHAR(12)    NOT NULL CHECK(ValueType IN ('string','boolean')),
    DefaultValueJson   NVARCHAR(400)  NOT NULL CHECK(dbo.fn_IsSingleJsonValue(DefaultValueJson)=1),
    ValueJson          NVARCHAR(400)  NULL CHECK(ValueJson IS NULL OR dbo.fn_IsSingleJsonValue(ValueJson)=1),
    IsUserOverridable  BIT            NOT NULL,
    UpdatedUtc         DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RowVersion         ROWVERSION     NOT NULL
);
GO
