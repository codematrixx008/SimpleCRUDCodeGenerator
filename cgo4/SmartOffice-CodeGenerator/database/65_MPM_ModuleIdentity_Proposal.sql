-- MPM-02 additive registry. Apply only to a disposable DB for this checkpoint.
-- No existing Page associations are inferred, no business tables are changed.
-- MPM rendering/publication is deliberately not enabled by this migration alone.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    IF OBJECT_ID(N'dbo.AppCrudModules', N'U') IS NOT NULL OR COL_LENGTH(N'dbo.AppPages', N'CrudModuleID') IS NOT NULL
        THROW 51065, 'MPM registry already present or partially installed; review schema before continuing.', 1;
    CREATE TABLE dbo.AppCrudModules (
        CrudModuleID int NOT NULL,
        TableID int NOT NULL,
        ModuleKey nvarchar(128) COLLATE Latin1_General_100_CI_AS NOT NULL,
        GeneratedSymbol nvarchar(128) COLLATE Latin1_General_100_CI_AS NOT NULL,
        IsDefault bit NOT NULL CONSTRAINT DF_AppCrudModules_IsDefault DEFAULT (0),
        IsActive bit NOT NULL CONSTRAINT DF_AppCrudModules_IsActive DEFAULT (1),
        ContractSettingsJson nvarchar(max) NOT NULL,
        Revision rowversion NOT NULL,
        CONSTRAINT PK_AppCrudModules PRIMARY KEY (CrudModuleID),
        CONSTRAINT CK_AppCrudModules_PositiveIds CHECK (CrudModuleID > 0 AND TableID > 0),
        CONSTRAINT FK_AppCrudModules_AppTables FOREIGN KEY (TableID) REFERENCES dbo.AppTables(TableID),
        CONSTRAINT UQ_AppCrudModules_ModuleKey UNIQUE (ModuleKey),
        CONSTRAINT UQ_AppCrudModules_Symbol UNIQUE (GeneratedSymbol),
        CONSTRAINT UQ_AppCrudModules_ModuleTable UNIQUE (CrudModuleID, TableID),
        CONSTRAINT CK_AppCrudModules_ContractJson CHECK (ISJSON(ContractSettingsJson) = 1)
    );
    CREATE UNIQUE INDEX UX_AppCrudModules_DefaultTable ON dbo.AppCrudModules(TableID) WHERE IsDefault = 1 AND IsActive = 1;
    ALTER TABLE dbo.AppPages ADD CrudModuleID int NULL;
    EXEC(N'ALTER TABLE dbo.AppPages ADD CONSTRAINT CK_AppPages_ModuleTable CHECK (CrudModuleID IS NULL OR PrimaryTableID IS NOT NULL);');
    EXEC(N'ALTER TABLE dbo.AppPages ADD CONSTRAINT FK_AppPages_CrudModuleTable FOREIGN KEY (CrudModuleID, PrimaryTableID) REFERENCES dbo.AppCrudModules(CrudModuleID, TableID);');
    EXEC(N'CREATE INDEX IX_AppPages_CrudModuleID ON dbo.AppPages(CrudModuleID);');
    COMMIT;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK;
    THROW;
END CATCH;
