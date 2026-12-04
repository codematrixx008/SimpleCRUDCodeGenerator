-- Scope  : Base
-- Module : fn_GridCsvCellSql
-- Final definition from source 04.
CREATE OR ALTER FUNCTION dbo.fn_GridCsvCellSql
(
    @ColumnId int,
    @DataType nvarchar(32)
)
RETURNS nvarchar(max)
AS
BEGIN
    DECLARE @Field nvarchar(100) =
        N'q.' + QUOTENAME(CONVERT(varchar(20), @ColumnId));
    DECLARE @Value nvarchar(max) = N'COALESCE(' + CASE WHEN @DataType=N'datetime'
        THEN N'CONVERT(nvarchar(23),'+@Field+N',126)+N''Z'''
        ELSE N'CONVERT(nvarchar(max),'+@Field+N')' END + N',N'''')';

    RETURN N'NCHAR(34)+REPLACE('
        + N'CASE WHEN LEFT(LTRIM(REPLACE(' + @Value
        + N',NCHAR(9),N'' '')),1) IN(N''='',N''+'',N''-'',N''@'')'
        + N' THEN NCHAR(39)+' + @Value
        + N' ELSE ' + @Value + N' END'
        + N',NCHAR(34),NCHAR(34)+NCHAR(34))+NCHAR(34)';
END;
GO
