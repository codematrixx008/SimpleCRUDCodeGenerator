-- Scope  : Integration
-- Module : USP_AttachmentGrid_Execute
-- Final definition from source 51.
CREATE OR ALTER PROCEDURE dbo.USP_AttachmentGrid_Execute
 @Operation nvarchar(20),@RequestJson nvarchar(max),@UserId int=NULL,@ResponseJson nvarchar(max) OUTPUT AS
BEGIN
 SET NOCOUNT ON;
 DECLARE @id int=TRY_CONVERT(int,JSON_VALUE(@RequestJson,'$.GridId'));
 IF @id NOT IN(1030,1031,1032) OR @Operation NOT IN(N'Query',N'Chooser',N'Distinct') THROW 51202,'Unsupported attachment grid operation.',1;
 EXEC dbo.USP_Grid_ExecuteCore @ExpectedGridId=@id,@Operation=@Operation,@RequestJson=@RequestJson,@UserId=@UserId,@ResponseJson=@ResponseJson OUTPUT;
END;
GO
