-- Scope  : Base
-- Module : fn_GridRuleConditionSql
-- Final definition from source 04.
CREATE OR ALTER FUNCTION dbo.fn_GridRuleConditionSql
(
    @ColumnId int,
    @RuleId int,
    @DataType nvarchar(32),
    @Operator nvarchar(40)
)
RETURNS nvarchar(max)
AS
BEGIN
    DECLARE @ColumnSql nvarchar(100) =
        N'q.' + QUOTENAME(CONVERT(varchar(20), @ColumnId));
    DECLARE @SqlType nvarchar(50) = dbo.fn_GridSqlType(@DataType);
    DECLARE @RuleKey varchar(20) = CONVERT(varchar(20), @RuleId);
    DECLARE @ValueSql nvarchar(max);
    DECLARE @Value2Sql nvarchar(max);
    DECLARE @TextSql nvarchar(max);
    DECLARE @CompareSql nvarchar(max);
    DECLARE @Condition nvarchar(max);
    DECLARE @CalendarZone nvarchar(max) = N'(SELECT CalendarZone FROM #RuleParams WHERE RuleId='+@RuleKey+N')';
    DECLARE @Today nvarchar(max) = N'CONVERT(date,(SYSUTCDATETIME() AT TIME ZONE N''UTC'') AT TIME ZONE '+@CalendarZone+N')';
    DECLARE @CalendarDay nvarchar(max) = N'CONVERT(date,' +
      CASE WHEN @DataType=N'datetime' THEN N'('+@ColumnSql+N' AT TIME ZONE N''UTC'') AT TIME ZONE '+@CalendarZone
      ELSE @ColumnSql END + N')';

    -- The boolean parser accepts true/false and 1/0, as in the original SP.
    SET @ValueSql = CASE WHEN @DataType = N'boolean' THEN
        N'(SELECT CASE WHEN LOWER(Val) IN(N''true'',N''1'') THEN CONVERT(bit,1)'
        + N' WHEN LOWER(Val) IN(N''false'',N''0'') THEN CONVERT(bit,0)'
        + N' ELSE NULL END FROM #RuleParams WHERE RuleId=' + @RuleKey + N')'
    ELSE
        N'(SELECT TRY_CONVERT(' + @SqlType
        + N',Val) FROM #RuleParams WHERE RuleId=' + @RuleKey + N')'
    END;

    SET @Value2Sql =
        N'(SELECT TRY_CONVERT(' + @SqlType
        + N',Val2) FROM #RuleParams WHERE RuleId=' + @RuleKey + N')';
    SET @TextSql = N'CONVERT(nvarchar(4000),' + @ColumnSql + N')';
    SET @CompareSql = CASE WHEN @DataType = N'text'
        THEN @TextSql ELSE @ColumnSql END;

    -- 01. Text and typed comparison operators.
    SET @Condition = CASE @Operator
        WHEN N'contains' THEN
            N'CHARINDEX(LOWER(' + @ValueSql + N'),LOWER(' + @TextSql + N'))>0'
        WHEN N'notContains' THEN
            N'CHARINDEX(LOWER(' + @ValueSql + N'),LOWER(' + @TextSql + N'))=0'
        WHEN N'startsWith' THEN
            N'LEFT(LOWER(' + @TextSql + N'),LEN(' + @ValueSql + N'))=LOWER(' + @ValueSql + N')'
        WHEN N'endsWith' THEN
            N'RIGHT(LOWER(' + @TextSql + N'),LEN(' + @ValueSql + N'))=LOWER(' + @ValueSql + N')'
        WHEN N'equals'     THEN @CompareSql + N'='  + @ValueSql
        WHEN N'notEquals'  THEN @CompareSql + N'<>' + @ValueSql
        WHEN N'gt'         THEN @CompareSql + N'>'  + @ValueSql
        WHEN N'gte'        THEN @CompareSql + N'>=' + @ValueSql
        WHEN N'lt'         THEN @CompareSql + N'<'  + @ValueSql
        WHEN N'lte'        THEN @CompareSql + N'<=' + @ValueSql
        WHEN N'between' THEN
            N'(' + @CompareSql + N' BETWEEN ' + @ValueSql + N' AND ' + @Value2Sql + N')'
        WHEN N'notBetween' THEN
            N'(' + @CompareSql + N' NOT BETWEEN ' + @ValueSql + N' AND ' + @Value2Sql + N')'
        WHEN N'isEmpty' THEN
            N'(' + @ColumnSql + N' IS NULL'
            + IIF(@DataType = N'text', N' OR ' + @TextSql + N'=N''''', N'') + N')'
        WHEN N'isNotEmpty' THEN
            N'(' + @ColumnSql + N' IS NOT NULL'
            + IIF(@DataType = N'text', N' AND ' + @TextSql + N'<>N''''', N'') + N')'
        WHEN N'isTrue'  THEN @ColumnSql + N'=CONVERT(bit,1)'
        WHEN N'isFalse' THEN @ColumnSql + N'=CONVERT(bit,0)'
        ELSE N'1=0'
    END;

    -- 02. Relative day filters use the effective display timezone.
    IF @Operator IN (N'today', N'yesterday', N'tomorrow')
    BEGIN
        SET @Condition = @CalendarDay + N'=' + CASE @Operator
            WHEN N'today' THEN @Today
            WHEN N'yesterday' THEN N'DATEADD(day,-1,' + @Today + N')'
            ELSE N'DATEADD(day,1,' + @Today + N')'
        END;
    END;

    -- 03. Calendar week/month/year filters, half-open [start,end).
    IF @Operator IN
    (
        N'thisWeek', N'lastWeek', N'thisMonth',
        N'lastMonth', N'thisYear', N'lastYear'
    )
    BEGIN
        DECLARE @Start nvarchar(max);
        DECLARE @End nvarchar(max);

        SET @Start = CASE @Operator
            WHEN N'thisWeek' THEN
                N'DATEADD(day,-(DATEDIFF(day,0,' + @Today + N')%7),' + @Today + N')'
            WHEN N'lastWeek' THEN
                N'DATEADD(day,-7-(DATEDIFF(day,0,' + @Today + N')%7),' + @Today + N')'
            WHEN N'thisMonth' THEN
                N'DATEFROMPARTS(YEAR(' + @Today + N'),MONTH(' + @Today + N'),1)'
            WHEN N'lastMonth' THEN
                N'DATEADD(month,-1,DATEFROMPARTS(YEAR(' + @Today + N'),MONTH(' + @Today + N'),1))'
            WHEN N'thisYear' THEN
                N'DATEFROMPARTS(YEAR(' + @Today + N'),1,1)'
            ELSE
                N'DATEFROMPARTS(YEAR(' + @Today + N')-1,1,1)'
        END;

        SET @End = CASE
            WHEN @Operator LIKE N'%Week' THEN N'DATEADD(day,7,' + @Start + N')'
            WHEN @Operator LIKE N'%Month' THEN N'DATEADD(month,1,' + @Start + N')'
            ELSE N'DATEADD(year,1,' + @Start + N')'
        END;

        SET @Condition = N'(' + @CalendarDay + N'>=' + @Start
            + N' AND ' + @CalendarDay + N'<' + @End + N')';
    END;

    RETURN @Condition;
END;
GO
