-- Scope  : Project
-- Module : Skill
-- Final table definition. Source: 15 plus later schema changes.
CREATE TABLE dbo.Skill
(
    Id                    INT            IDENTITY(1,1) NOT NULL CONSTRAINT PK_Skill PRIMARY KEY,
    Code                  NVARCHAR(30)   NOT NULL CONSTRAINT UQ_Skill_Code UNIQUE,
    Name                  NVARCHAR(150)  NOT NULL,
    IsActive              BIT            NOT NULL CONSTRAINT DF_Skill_IsActive DEFAULT 1,
    ApplicationAreasJson  NVARCHAR(200)  NOT NULL CONSTRAINT DF_Skill_ApplicationAreas DEFAULT(N'[]'),
    CONSTRAINT CK_Skill_ApplicationAreas CHECK(ISJSON(ApplicationAreasJson)=1 AND LEFT(LTRIM(ApplicationAreasJson),1)=N'[')
);
GO
