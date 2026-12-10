/* BSYNC-V1: align only the 12 unchanged legacy seed defaults with the 30-Nov
   authored form schemas. Fresh setup only by default. For an existing DB,
   review the rows first and run explicitly on an isolated backup/clone.
   No layout placement, validation, business data, or other settings changed. */
SET NOCOUNT ON;
SET XACT_ABORT ON;
IF DB_ID() <= 4 THROW 51060, 'Select a user database.', 1;
IF @@TRANCOUNT <> 0 THROW 51060, 'Use a dedicated connection.', 1;
BEGIN TRY
    BEGIN TRANSACTION;
    DECLARE @LockResult60 int;
    EXEC @LockResult60 = sys.sp_getapplock
        @Resource = N'PTSOfficeEmployee.ApplicationMetadata',
        @LockMode = N'Exclusive', @LockOwner = N'Transaction', @LockTimeout = 10000;
    IF @LockResult60 < 0 THROW 51060, 'Cannot acquire metadata lock.', 1;
    DECLARE @Defaults60 TABLE (TableId int, ColumnId int, OldJson nvarchar(max), NewJson nvarchar(max));
    INSERT @Defaults60 VALUES
        (8360, 83602, N'{"Layout":"vertical"}', NULL),
        (8360, 83603, N'{"Layout":"vertical"}', NULL),
        (8360, 83605, N'{"Layout":"vertical","Rows":3}', N'{"Rows":3}'),
        (8440, 84402, N'{"Layout":"vertical"}', NULL),
        (8430, 84302, N'{"Layout":"vertical"}', NULL),
        (8430, 84303, N'{"Layout":"vertical"}', NULL),
        (8350, 83506, N'{"Layout":"vertical"}', NULL),
        (8350, 83502, N'{"Layout":"vertical"}', NULL),
        (8350, 83503, N'{"Layout":"vertical"}', NULL),
        (8350, 83505, N'{"Layout":"vertical","Rows":3}', N'{"Rows":3}'),
        (8610, 86103, N'{"Layout":"vertical"}', NULL),
        (8610, 86104, N'{"Layout":"vertical"}', NULL);
    UPDATE p SET ControlSettingsJson = d.NewJson
      FROM dbo.AppColumnProperties p JOIN @Defaults60 d ON p.TableId=d.TableId AND p.ColumnId=d.ColumnId
     WHERE p.ControlSettingsJson COLLATE Latin1_General_100_BIN2 = d.OldJson COLLATE Latin1_General_100_BIN2
       AND DATALENGTH(p.ControlSettingsJson) = DATALENGTH(d.OldJson);
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
