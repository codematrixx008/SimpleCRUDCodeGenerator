-- Scope  : Base
-- Module : fn_ApplicationLogViewerRows
-- Final definition from source 43.
CREATE OR ALTER FUNCTION dbo.fn_ApplicationLogViewerRows(
 @Application nvarchar(128),@FromUtc datetime2(3),@ToUtc datetime2(3),@MaxId bigint,
 @Module nvarchar(128),@Source nvarchar(128),@Search nvarchar(200),@UserId int,
 @Level varchar(20),@EventKind varchar(32),@Status int)
RETURNS TABLE AS RETURN
 SELECT l.* FROM dbo.ApplicationLogs l
 WHERE l.Application=@Application AND l.CreatedUtc>=@FromUtc AND l.CreatedUtc<@ToUtc AND l.ApplicationLogId<=@MaxId
   AND (@Module IS NULL OR l.Module=@Module) AND (@Source IS NULL OR CHARINDEX(@Source,l.Source)>0)
   AND (@Search IS NULL OR CHARINDEX(@Search,l.Message)>0 OR CHARINDEX(@Search,l.RequestId)>0)
   AND (@UserId IS NULL OR l.UserId=@UserId) AND (@Level IS NULL OR l.LogType=@Level)
   AND (@EventKind IS NULL OR l.EventKind=@EventKind) AND (@Status IS NULL OR l.StatusCode=@Status)
   -- Do not grow the default result due to successful reads of this viewer itself.
   AND NOT (l.EventKind='ApiRequest' AND ISNULL(l.Module,'')='ApplicationLogs' AND ISNULL(l.StatusCode,500)<400 AND ISNULL(l.Outcome,'')='Succeeded');
GO
