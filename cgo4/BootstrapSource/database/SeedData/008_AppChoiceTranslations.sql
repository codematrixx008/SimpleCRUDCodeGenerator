-- Scope  : Integration
-- Module : AppChoiceTranslations
INSERT dbo.AppChoiceTranslations(AppChoiceId,LanguageCode,DisplayLabel)
    SELECT c.Id,N'hi',v.Caption FROM dbo.AppChoices c
    JOIN (VALUES (1,N'female',N'महिला'),(1,N'male',N'पुरुष'),
        (2,N'active',N'सक्रिय'),(2,N'inactive',N'निष्क्रिय'),
        (3,N'full-time',N'पूर्णकालिक'),(3,N'part-time',N'अंशकालिक'),
        (4,N'referral',N'सिफारिश'),(4,N'direct',N'सीधा'))
        v(GroupId,ChoiceCode,Caption) ON v.GroupId=c.GroupId AND v.ChoiceCode=c.ChoiceCode;

GO
