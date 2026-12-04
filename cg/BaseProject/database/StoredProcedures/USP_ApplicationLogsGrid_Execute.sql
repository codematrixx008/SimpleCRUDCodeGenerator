-- Scope  : Base
-- Module : USP_ApplicationLogsGrid_Execute
-- Final definition from source 44.
CREATE OR ALTER PROCEDURE dbo.USP_ApplicationLogsGrid_Execute
 @Operation nvarchar(20),@RequestJson nvarchar(max),@UserId int=NULL,@ResponseJson nvarchar(max) OUTPUT
AS
BEGIN
 SET NOCOUNT ON;
 DECLARE @GridId int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
 IF @GridId NOT IN (1021,1022) OR @GridId IS NULL THROW 51202,'Unregistered diagnostic GridId',1;
 IF @Operation NOT IN (N'Query',N'Chooser',N'Distinct') THROW 51200,'Diagnostic exports are disabled',1;
 EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@GridId,@Operation=@Operation,@RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
END;
GO
