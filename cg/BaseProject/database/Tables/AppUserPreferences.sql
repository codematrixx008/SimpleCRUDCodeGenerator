-- Scope  : Base
-- Module : AppUserPreferences
-- Final table definition. Source: 31 plus later schema changes.
CREATE TABLE dbo.AppUserPreferences
(
    UserId      INT            NOT NULL REFERENCES dbo.Users(UserId),
    SettingKey  VARCHAR(64)    NOT NULL REFERENCES dbo.AppSettings(SettingKey),
    ValueJson   NVARCHAR(400)  NOT NULL CHECK(dbo.fn_IsSingleJsonValue(ValueJson)=1),
    UpdatedUtc  DATETIME2(3)   NOT NULL DEFAULT SYSUTCDATETIME(),
    RowVersion  ROWVERSION     NOT NULL,
    CONSTRAINT PK_AppUserPreferences PRIMARY KEY (UserId, SettingKey)
);
GO
