-- Scope  : Base
-- Module : AppChoiceTranslations
-- Final table definition. Source: 24 plus later schema changes.
CREATE TABLE dbo.AppChoiceTranslations
(
    Id            INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_AppChoiceTranslations PRIMARY KEY,
    AppChoiceId   INT            NOT NULL CONSTRAINT FK_AppChoiceTranslations_AppChoices
        REFERENCES dbo.AppChoices(Id),
    LanguageCode  NVARCHAR(35)   NOT NULL,
    DisplayLabel  NVARCHAR(200)  NOT NULL,
    CONSTRAINT UQ_AppChoiceTranslations_ChoiceLanguage UNIQUE (AppChoiceId, LanguageCode)
);
GO
