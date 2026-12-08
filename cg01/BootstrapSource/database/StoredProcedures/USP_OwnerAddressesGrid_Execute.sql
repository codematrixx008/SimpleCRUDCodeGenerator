-- Scope  : Base
-- Module : USP_OwnerAddressesGrid_Execute
-- Final definition from source 48.
CREATE OR ALTER PROCEDURE dbo.USP_OwnerAddressesGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT,
    @ExportDateColumnId int = NULL,
    @ExportFromUtc datetime2(3) = NULL,
    @ExportUntilUtc datetime2(3) = NULL,
    @ExportMaxRows int = 50000
AS
BEGIN
    SET NOCOUNT ON;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=1006, @Operation=@Operation,
        @RequestJson=@RequestJson, @UserId=@UserId, @ResponseJson=@ResponseJson OUTPUT,
        @ExportDateColumnId=@ExportDateColumnId,@ExportFromUtc=@ExportFromUtc,
        @ExportUntilUtc=@ExportUntilUtc,@ExportMaxRows=@ExportMaxRows;
END;
GO
