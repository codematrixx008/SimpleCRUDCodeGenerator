-- Scope  : Integration
-- Module : USP_Grid_Execute
-- Common entry point. Route keys select reviewed procedures, never arbitrary SQL names.
CREATE OR ALTER PROCEDURE dbo.USP_Grid_Execute
    @Operation nvarchar(20),
    @RequestJson nvarchar(max),
    @UserId int = NULL,
    @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    SET @ResponseJson=NULL;
    IF @Operation IS NULL OR @Operation NOT IN (N'Query',N'Chooser',N'Distinct',N'Export',N'ExportRows')
        THROW 51200,'Unsupported Grid operation',1;
    IF @RequestJson IS NULL OR LEN(@RequestJson)>262144 OR ISJSON(@RequestJson)<>1
        THROW 51201,'Invalid or oversized JSON request',1;
    IF (SELECT COUNT(*) FROM OPENJSON(@RequestJson) WHERE LOWER([key])=N'gridid')<>1
        OR NOT EXISTS(SELECT 1 FROM OPENJSON(@RequestJson) WHERE [key] COLLATE Latin1_General_100_BIN2=N'GridId'
            AND [type]=2 AND TRY_CONVERT(int,value)>0 AND CONVERT(nvarchar(20),TRY_CONVERT(int,value))=value)
        THROW 51202,'Invalid GridId envelope',1;
    DECLARE @GridId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    DECLARE @Mode varchar(16),@Route varchar(40);
    SELECT @Mode=ExecutionMode,@Route=ExecutionRouteKey FROM dbo.AppGrids WHERE GridId=@GridId;
    IF @Mode IS NULL THROW 51202,'Unregistered GridId',1;
    IF @Mode='Standard' AND @Route IS NULL
    BEGIN
        EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,
            @RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Mode<>'Specialized' OR @Route IS NULL THROW 51202,'Invalid Grid execution route',1;
    IF @Route='LiveSpecialized' AND @GridId IN (1003,1004,1008,1009,1016,1017,1018,1024,1025,1026,1027,1028,1029)
    BEGIN
        EXEC dbo.USP_LiveApplicationGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='EmployeePhones' AND @GridId IN (1005)
    BEGIN
        EXEC dbo.USP_EmployeePhonesGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='OwnerAddresses' AND @GridId IN (1006)
    BEGIN
        EXEC dbo.USP_OwnerAddressesGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='AppChoiceGroup' AND @GridId IN (1007)
    BEGIN
        EXEC dbo.USP_AppChoiceGroupGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='OwnerDocuments' AND @GridId IN (1019)
    BEGIN
        EXEC dbo.USP_OwnerDocumentsGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='OwnerNotes' AND @GridId IN (1020)
    BEGIN
        EXEC dbo.USP_OwnerNotesGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
            @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
            @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
        RETURN;
    END;
    IF @Route='Attachment' AND @GridId IN (1030,1031,1032)
    BEGIN
        IF @Operation=N'ExportRows' THROW 51200,'Streaming export is not enabled for this route',1;
        EXEC dbo.USP_AttachmentGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
        RETURN;
    END;
    IF @Route='ApplicationLogs' AND @GridId IN (1021,1022)
    BEGIN
        IF @Operation=N'ExportRows' THROW 51200,'Streaming export is not enabled for this route',1;
        EXEC dbo.USP_ApplicationLogsGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
        RETURN;
    END;
    IF @Route='Notification' AND @GridId IN (1033,1034,1035,1036,1037,1038,1039,1040,1041)
    BEGIN
        IF @Operation=N'ExportRows' THROW 51200,'Streaming export is not enabled for this route',1;
        EXEC dbo.USP_NotificationGrid_Execute @Operation=@Operation,@RequestJson=@RequestJson,
            @UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
        RETURN;
    END;
    THROW 51202,'Invalid Grid execution route',1;
END;
GO
