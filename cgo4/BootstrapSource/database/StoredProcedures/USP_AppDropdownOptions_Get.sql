-- Scope  : Integration
-- Module : USP_AppDropdownOptions_Get
-- Final definition from source 53.
CREATE OR ALTER PROCEDURE dbo.USP_AppDropdownOptions_Get
    @Queries nvarchar(max), @ActorId int, @CanManageRoles bit
AS
BEGIN
    SET NOCOUNT ON;
    IF @ActorId IS NULL OR @ActorId <= 0 OR ISJSON(@Queries) <> 1 OR DATALENGTH(@Queries) > 524288
        THROW 51270, 'Invalid options batch.', 1;
    DECLARE @requests TABLE (Ordinal int PRIMARY KEY, RequestKey nvarchar(80) NOT NULL, SourceKey nvarchar(64) NOT NULL,
        Mode nvarchar(10) NOT NULL, ParentId int NULL, SearchText nvarchar(128) NULL, [Limit] int NOT NULL, SelectedValues nvarchar(max) NULL);
    INSERT @requests
    SELECT TRY_CONVERT(int, j.[key]), q.RequestKey, q.SourceKey, q.Mode, q.ParentId, q.SearchText, q.[Limit], q.SelectedValues
    FROM OPENJSON(@Queries) j CROSS APPLY OPENJSON(j.value) WITH (
        RequestKey nvarchar(80) '$.requestKey', SourceKey nvarchar(64) '$.sourceKey', Mode nvarchar(10) '$.mode',
        ParentId int '$.parentId', SearchText nvarchar(128) '$.searchText', [Limit] int '$.limit', SelectedValues nvarchar(max) '$.selectedValues' AS JSON) q;
    IF (SELECT COUNT(*) FROM @requests) NOT BETWEEN 1 AND 32
        OR EXISTS(SELECT RequestKey COLLATE Latin1_General_100_BIN2 FROM @requests GROUP BY RequestKey COLLATE Latin1_General_100_BIN2 HAVING COUNT(*) > 1)
        OR EXISTS(SELECT 1 FROM @requests WHERE SourceKey COLLATE Latin1_General_100_BIN2 NOT IN
            (N'Department',N'Country',N'Skill',N'State',N'StateByCountry',N'City',N'CityByState',N'Currency',N'TimeZone',N'PhoneOwner',N'Role',N'EmployeeManager')
            OR Mode COLLATE Latin1_General_100_BIN2 NOT IN (N'list',N'search',N'resolve')
            OR [Limit] NOT BETWEEN 1 AND 500 OR (Mode <> N'list' AND [Limit] > 100)
            OR (Mode = N'search' AND (SearchText IS NULL OR LEN(SearchText)<2))
            OR (Mode <> N'search' AND SearchText IS NOT NULL)
            OR (Mode = N'resolve' AND (SelectedValues IS NULL OR (SELECT COUNT(*) FROM OPENJSON(SelectedValues)) NOT BETWEEN 1 AND 100))
            OR (Mode <> N'resolve' AND SelectedValues IS NOT NULL)
            OR (ParentId IS NOT NULL AND (ParentId <= 0 OR SourceKey NOT IN (N'State',N'StateByCountry',N'City',N'CityByState')))
            OR (SourceKey IN (N'StateByCountry',N'CityByState') AND ParentId IS NULL)
            OR (SourceKey = N'Role' AND ISNULL(@CanManageRoles,0) <> 1))
        OR (SELECT SUM([Limit]) FROM @requests) > 4000
        THROW 51270, 'Invalid options batch.', 1;
    -- The application passes validated JSON; also reject non-array and noncanonical values at the DB boundary.
    IF EXISTS (SELECT 1 FROM @requests WHERE Mode=N'resolve' AND LEFT(LTRIM(SelectedValues),1)<>N'[')
        OR EXISTS (SELECT 1 FROM @requests r CROSS APPLY OPENJSON(r.SelectedValues) j
            WHERE r.Mode=N'resolve' AND (j.[type] <> CASE WHEN r.SourceKey=N'PhoneOwner' THEN 1 ELSE 2 END
                OR TRY_CONVERT(int,j.value) IS NULL OR TRY_CONVERT(int,j.value)<=0
                OR j.value COLLATE Latin1_General_100_BIN2 <> CONVERT(nvarchar(64),TRY_CONVERT(int,j.value)) COLLATE Latin1_General_100_BIN2
                OR DATALENGTH(j.value)<>DATALENGTH(CONVERT(nvarchar(64),TRY_CONVERT(int,j.value)))))
        THROW 51270, 'Invalid options selected values.', 1;
    DECLARE @result TABLE (Ordinal int PRIMARY KEY, RequestKey nvarchar(80), ItemsJson nvarchar(max));
    DECLARE @i int, @key nvarchar(80), @source nvarchar(64), @mode nvarchar(10), @parent int,
        @search nvarchar(128), @limit int, @selected nvarchar(max), @items nvarchar(max);
    DECLARE requests CURSOR LOCAL FAST_FORWARD FOR SELECT Ordinal,RequestKey,SourceKey,Mode,ParentId,SearchText,[Limit],SelectedValues FROM @requests ORDER BY Ordinal;
    OPEN requests;
    FETCH NEXT FROM requests INTO @i,@key,@source,@mode,@parent,@search,@limit,@selected;
    WHILE @@FETCH_STATUS = 0
    BEGIN
        SET @items = N'[]';
        IF @source = N'Department'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code], CityName AS [cells.cityName]
                FROM dbo.Department WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0 OR CHARINDEX(LOWER(@search),LOWER(CityName)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'Country'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], IsoCode AS [cells.code]
                FROM dbo.Country WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(IsoCode)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'Skill'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code]
                FROM dbo.Skill WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source IN (N'State',N'StateByCountry')
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code], CountryId AS [cells.countryId]
                FROM dbo.State WHERE (@mode = N'resolve' OR IsActive=1) AND (@parent IS NULL OR CountryId=@parent)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source IN (N'City',N'CityByState')
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code], StateId AS [cells.stateId]
                FROM dbo.City WHERE (@mode = N'resolve' OR IsActive=1) AND (@parent IS NULL OR StateId=@parent)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'Currency'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], DisplayName AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], IsoCode AS [cells.code]
                FROM dbo.Currency WHERE IsActive=1
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(DisplayName)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY DisplayName, Id FOR JSON PATH);
        ELSE IF @source = N'TimeZone'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], DisplayName AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], IanaId AS [cells.code]
                FROM dbo.TimeZoneCatalog WHERE IsActive=1
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(DisplayName)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY DisplayName, Id FOR JSON PATH);
        ELSE IF @source = N'PhoneOwner'
            SELECT @items = (SELECT TOP (@limit+1) EmployeeId AS [id], CONVERT(nvarchar(64),EmployeeId) AS [value], CONCAT(FullName,N' (',EmployeeId,N')') AS [displayText], CONVERT(bit,0) AS [disabled]
                FROM dbo.Employee WHERE 1=1
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(CONCAT(FullName,N' (',EmployeeId,N')'))) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=1 AND j.value=CONVERT(nvarchar(64),EmployeeId)))
                ORDER BY FullName, EmployeeId FOR JSON PATH);
        ELSE IF @source = N'Role'
            SELECT @items = (SELECT TOP (@limit+1) Id AS [id], Id AS [value], Name AS [displayText], CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], Code AS [cells.code]
                FROM dbo.Roles WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(Name)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Code)) > 0 OR CHARINDEX(LOWER(@search),LOWER(Description)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),Id)))
                ORDER BY Name, Id FOR JSON PATH);
        ELSE IF @source = N'EmployeeManager'
            SELECT @items = (SELECT TOP (@limit+1) EmployeeId AS [id], EmployeeId AS [value], FullName AS [displayText],
                CONVERT(bit, CASE WHEN IsActive=1 THEN 0 ELSE 1 END) AS [disabled], EmployeeCode AS [cells.code]
                FROM dbo.Employee WHERE (@mode = N'resolve' OR IsActive=1)
                AND (@mode <> N'search' OR CHARINDEX(LOWER(@search),LOWER(FullName)) > 0 OR CHARINDEX(LOWER(@search),LOWER(EmployeeCode)) > 0)
                AND (@mode <> N'resolve' OR EXISTS(SELECT 1 FROM OPENJSON(@selected) j WHERE j.[type]=2 AND j.value=CONVERT(nvarchar(64),EmployeeId)))
                ORDER BY FullName, EmployeeId FOR JSON PATH);
        INSERT @result VALUES(@i,@key,COALESCE(@items,N'[]'));
        FETCH NEXT FROM requests INTO @i,@key,@source,@mode,@parent,@search,@limit,@selected;
    END;
    CLOSE requests;
    DEALLOCATE requests;
    SELECT RequestKey, ItemsJson FROM @result ORDER BY Ordinal;
END;
GO
