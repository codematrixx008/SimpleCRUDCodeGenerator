-- Scope  : Integration
-- Module : USP_AppChoice_IsUsed
-- Application-specific reference checks. Keep the contract stable for future metadata-driven validation.
CREATE OR ALTER PROCEDURE dbo.USP_AppChoice_IsUsed
    @GroupId INT,
    @Name NVARCHAR(MAX)
AS
BEGIN
    SET NOCOUNT ON;

    IF @GroupId IS NULL OR @GroupId <= 0
        OR @Name IS NULL OR LEN(LTRIM(RTRIM(@Name))) = 0
    BEGIN
        SELECT CAST(NULL AS BIT);
        RETURN;
    END;

    SELECT CONVERT(bit, CASE WHEN EXISTS(
        SELECT 1 FROM dbo.Employee e JOIN dbo.AppChoices c
            ON c.Id IN (e.GenderChoiceId,e.StatusChoiceId,e.EmploymentTypeChoiceId,e.SourceChoiceId)
        JOIN dbo.AppChoicesGroups g ON g.Id=c.GroupId
        WHERE c.GroupId=@GroupId AND c.ChoiceName=@Name
    ) OR EXISTS (
        SELECT 1 FROM dbo.Documents d JOIN dbo.AppChoices c ON c.Id=d.DocumentTypeChoiceId
        JOIN dbo.AppChoicesGroups g ON g.Id=c.GroupId
        WHERE c.GroupId=@GroupId AND c.ChoiceName=@Name AND d.IsDeleted=0
    ) THEN 1 ELSE 0 END);
END;
GO
