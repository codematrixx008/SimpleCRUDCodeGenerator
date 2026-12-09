-- Scope  : Base
-- Module : Preflight
-- SQLCMD mode is required. Run against a new empty user database only.
:ON ERROR EXIT
SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET NUMERIC_ROUNDABORT OFF;
SET QUOTED_IDENTIFIER ON;
GO
IF TRY_CONVERT(INT, SERVERPROPERTY('ProductMajorVersion')) < 15
    THROW 51990, 'SQL Server 2019 or newer is required.', 1;
IF (SELECT compatibility_level FROM sys.databases WHERE database_id = DB_ID()) < 150
    THROW 51990, 'Database compatibility level 150 or newer is required.', 1;
IF DB_ID() <= 4
    THROW 51990, 'Select a new empty user database, not a system database.', 1;
IF EXISTS (SELECT 1 FROM sys.objects WHERE is_ms_shipped = 0 AND type IN ('U','V','P','PC','FN','IF','TF','TR','SO','SN'))
    OR EXISTS (SELECT 1 FROM sys.types WHERE is_user_defined = 1)
    THROW 51990, 'Database is not empty. Do not rerun setup on a partial or existing database.', 1;
GO
