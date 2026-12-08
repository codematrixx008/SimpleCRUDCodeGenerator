-- Scope  : Base
-- Module : fn_GridSqlType
-- Final definition from source 04.
CREATE OR ALTER FUNCTION dbo.fn_GridSqlType
(
    @DataType nvarchar(32)
)
RETURNS nvarchar(50)
AS
BEGIN
    RETURN CASE @DataType
        WHEN N'integer'  THEN N'bigint'
        WHEN N'decimal'  THEN N'decimal(38,10)'
        WHEN N'float'    THEN N'float'
        WHEN N'boolean'  THEN N'bit'
        WHEN N'date'     THEN N'date'
        WHEN N'time'     THEN N'time(0)'
        WHEN N'datetime' THEN N'datetime2(3)'
        ELSE N'nvarchar(4000)'
    END;
END;
GO
