-- Scope  : Integration
-- Module : USP_LiveApplicationGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_LiveApplicationGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL, @ExportFromUtc datetime2(3) = NULL, @ExportUntilUtc datetime2(3) = NULL, @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @GridId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    IF @GridId IS NULL OR (@GridId NOT IN (1003, 1004, 1005, 1006, 1007, 1008, 1009, 1010, 1011, 1012, 1013, 1014, 1015, 1016, 1017, 1018, 1024, 1025, 1026, 1027, 1028, 1029) AND NOT EXISTS(SELECT 1 FROM dbo.AppGrids WHERE GridId=@GridId AND ExecutionMode='Standard'))
        THROW 51202,'Unregistered application GridId',1;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,
        @RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO
