-- Scope  : Base
-- Module : AppColumnProperties
-- Final table definition. Source: 55 plus later schema changes.
CREATE TABLE dbo.AppColumnProperties
(
    TableId                 INT             NOT NULL,
    ColumnId                INT             NOT NULL,
    ValueAdapterKey         VARCHAR(60)     NULL,
    Placeholder             NVARCHAR(200)   NULL,
    PlaceholderKey          NVARCHAR(128)   NULL,
    HelpText                NVARCHAR(500)   NULL,
    HelpTextKey             NVARCHAR(128)   NULL,
    [Min]                   DECIMAL(38,10)  NULL,
    [Max]                   DECIMAL(38,10)  NULL,
    [Step]                  DECIMAL(38,10)  NULL,
    IsDisabled              BIT             NULL,
    Clearable               BIT             NULL,
    Searchable              BIT             NULL,
    Creatable               BIT             NULL,
    OptionLoadingMode       VARCHAR(10)     NULL,
    OptionSearchMode        VARCHAR(10)     NULL,
    OptionColumnsJson       NVARCHAR(max)   NULL,
    OptionDependsOnJson     NVARCHAR(max)   NULL,
    OptionsJson             NVARCHAR(max)   NULL,
    FormatJson              NVARCHAR(max)   NULL,
    ControlSettingsJson     NVARCHAR(max)   NULL,
    ValidationSettingsJson  NVARCHAR(max)   NULL,
    CONSTRAINT PK_AppColumnProperties PRIMARY KEY(TableId,ColumnId),
    CONSTRAINT FK_AppColumnProperties_AppColumns FOREIGN KEY(TableId,ColumnId) REFERENCES dbo.AppColumns(TableId,ColumnId),
    CONSTRAINT CK_AppColumnProperties_Limits CHECK(([Min] IS NULL OR [Max] IS NULL OR [Min]<=[Max]) AND ([Step] IS NULL OR [Step]>0)),
    CONSTRAINT CK_AppColumnProperties_Loading CHECK(OptionLoadingMode IS NULL OR OptionLoadingMode IN('eager','lazy')),
    CONSTRAINT CK_AppColumnProperties_Search CHECK(OptionSearchMode IS NULL OR OptionSearchMode IN('local','server')),
    CONSTRAINT CK_AppColumnProperties_OptionColumns CHECK(OptionColumnsJson IS NULL OR (ISJSON(OptionColumnsJson)=1 AND LEFT(LTRIM(OptionColumnsJson),1)=N'[')),
    CONSTRAINT CK_AppColumnProperties_DependsOn CHECK(OptionDependsOnJson IS NULL OR (ISJSON(OptionDependsOnJson)=1 AND LEFT(LTRIM(OptionDependsOnJson),1)=N'{')),
    CONSTRAINT CK_AppColumnProperties_Options CHECK(OptionsJson IS NULL OR (ISJSON(OptionsJson)=1 AND LEFT(LTRIM(OptionsJson),1)=N'[')),
    CONSTRAINT CK_AppColumnProperties_Format CHECK(FormatJson IS NULL OR (ISJSON(FormatJson)=1 AND LEFT(LTRIM(FormatJson),1)=N'{')),
    CONSTRAINT CK_AppColumnProperties_Control CHECK(ControlSettingsJson IS NULL OR (ISJSON(ControlSettingsJson)=1 AND LEFT(LTRIM(ControlSettingsJson),1)=N'{')),
    CONSTRAINT CK_AppColumnProperties_Validation CHECK(ValidationSettingsJson IS NULL OR (ISJSON(ValidationSettingsJson)=1 AND LEFT(LTRIM(ValidationSettingsJson),1)=N'{'))
);
GO
