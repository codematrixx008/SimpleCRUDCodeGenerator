-- Scope  : Base
-- Module : fn_IsSingleJsonValue
-- SQL Server 2019 equivalent of ISJSON(value, VALUE).
CREATE OR ALTER FUNCTION dbo.fn_IsSingleJsonValue
(
    @Value NVARCHAR(MAX)
)
RETURNS BIT
AS
BEGIN
    IF @Value IS NULL RETURN 0;

    DECLARE @Wrapped NVARCHAR(MAX) = N'[' + @Value + N']';
    IF ISJSON(@Wrapped) <> 1 RETURN 0;

    DECLARE @Count BIGINT;
    SELECT @Count = COUNT_BIG(*) FROM OPENJSON(@Wrapped);
    RETURN CONVERT(BIT, CASE WHEN @Count = 1 THEN 1 ELSE 0 END);
END;
GO
