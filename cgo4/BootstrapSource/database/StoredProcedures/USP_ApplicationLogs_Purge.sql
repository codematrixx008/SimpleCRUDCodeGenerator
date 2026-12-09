-- Scope  : Base
-- Module : USP_ApplicationLogs_Purge
-- Final definition from source 36.
CREATE OR ALTER PROCEDURE dbo.USP_ApplicationLogs_Purge
    @Application NVARCHAR(128), @RetentionDays INT = 30, @BatchSize INT = 1000, @MaxBatches INT = 20
AS
BEGIN
    SET NOCOUNT ON;
    IF @Application IS NULL OR LEN(@Application) NOT BETWEEN 1 AND 64
        OR @Application COLLATE Latin1_General_100_BIN2 NOT LIKE N'[A-Z]%'
        OR @Application COLLATE Latin1_General_100_BIN2 LIKE N'%[^A-Z0-9_]%'
        OR DATALENGTH(@Application) <> LEN(@Application) * 2
        OR @Application IN (N'CON', N'PRN', N'AUX', N'NUL', N'COM1', N'COM2', N'COM3', N'COM4', N'COM5', N'COM6', N'COM7', N'COM8', N'COM9', N'LPT1', N'LPT2', N'LPT3', N'LPT4', N'LPT5', N'LPT6', N'LPT7', N'LPT8', N'LPT9')
        OR @RetentionDays IS NULL OR @BatchSize IS NULL OR @MaxBatches IS NULL
        OR @RetentionDays NOT BETWEEN 1 AND 3650 OR @BatchSize NOT BETWEEN 1 AND 10000 OR @MaxBatches NOT BETWEEN 1 AND 100
        THROW 51900, 'Invalid log retention limits.', 1;
    DECLARE @Cutoff DATETIME2(3)=DATEADD(DAY,-@RetentionDays,SYSUTCDATETIME()), @Batch INT=0;
    WHILE @Batch<@MaxBatches
    BEGIN
        DELETE TOP (@BatchSize) FROM dbo.ApplicationLogs WHERE Application=@Application AND CreatedUtc<@Cutoff;
        IF @@ROWCOUNT<@BatchSize BREAK;
        SET @Batch+=1;
    END;
END;
GO
