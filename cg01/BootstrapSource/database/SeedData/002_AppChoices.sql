-- Scope  : Integration
-- Module : AppChoices
SET XACT_ABORT ON;
BEGIN TRANSACTION;
DECLARE @Groups TABLE(Id INT, GroupKey nvarchar(80), GroupName nvarchar(100));
INSERT @Groups VALUES (1,N'employee-gender',N'Employee Gender'),(2,N'employee-status',N'Employee Status'),
    (3,N'employee-employment-type',N'Employment Type'),(4,N'employee-source',N'Employee Source');
IF EXISTS (SELECT 1 FROM @Groups s JOIN dbo.AppChoicesGroups g ON g.Id=s.Id OR g.GroupKey=s.GroupKey WHERE g.Id<>s.Id OR g.GroupKey<>s.GroupKey)
    THROW 51056, 'AppChoice group identity mismatch.', 1;
SET IDENTITY_INSERT dbo.AppChoicesGroups ON;
INSERT dbo.AppChoicesGroups(Id,GroupKey,GroupName)
SELECT s.Id,s.GroupKey,s.GroupName FROM @Groups s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppChoicesGroups g WHERE g.Id=s.Id);
SET IDENTITY_INSERT dbo.AppChoicesGroups OFF;

DECLARE @Choices TABLE(GroupId INT, ChoiceCode nvarchar(100), ChoiceName nvarchar(200));
INSERT @Choices VALUES (1,N'female',N'Female'),(1,N'male',N'Male'),
    (2,N'active',N'Active'),(2,N'inactive',N'Inactive'),
    (3,N'full-time',N'Full-time'),(3,N'part-time',N'Part-time'),
    (4,N'referral',N'Referral'),(4,N'direct',N'Direct');
INSERT dbo.AppChoices(GroupId,ChoiceCode,ChoiceName)
SELECT s.GroupId,s.ChoiceCode,s.ChoiceName FROM @Choices s
WHERE NOT EXISTS(SELECT 1 FROM dbo.AppChoices c WHERE c.GroupId=s.GroupId AND c.ChoiceCode=s.ChoiceCode);
COMMIT TRANSACTION;
GO
