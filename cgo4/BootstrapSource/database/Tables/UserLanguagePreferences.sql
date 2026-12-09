-- Scope  : Base
-- Module : UserLanguagePreferences
-- Final table definition. Source: 24 plus later schema changes.
CREATE TABLE dbo.UserLanguagePreferences
(
    UserId        INT           NOT NULL CONSTRAINT PK_UserLanguagePreferences PRIMARY KEY
        CONSTRAINT FK_UserLanguagePreferences_Users REFERENCES dbo.Users(UserId),
    LanguageCode  NVARCHAR(35)  NOT NULL
);
GO
