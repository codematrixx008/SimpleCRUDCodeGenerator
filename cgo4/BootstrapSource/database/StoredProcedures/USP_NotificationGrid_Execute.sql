-- Scope  : Base
-- Module : USP_NotificationGrid_Execute
CREATE OR ALTER PROCEDURE dbo.USP_NotificationGrid_Execute
    @Operation nvarchar(20), @RequestJson nvarchar(max), @UserId int = NULL, @ResponseJson nvarchar(max) OUTPUT
AS
BEGIN
    SET NOCOUNT ON;
    DECLARE @GridId int = TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
    IF @GridId IS NULL OR @GridId NOT IN (1033,1034,1035,1036,1037,1038,1039,1040,1041) THROW 51202,'Unregistered notification GridId',1;
    IF @UserId IS NULL OR @UserId <= 0 THROW 51203,'Authenticated notification account required',1;
    IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Notification exports are disabled',1;
    EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,
        @RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
END;
GO
