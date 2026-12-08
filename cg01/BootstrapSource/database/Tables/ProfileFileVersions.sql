-- Scope  : Project
-- Module : ProfileFileVersions
-- Final table definition. Source: 51 plus later schema changes.
CREATE TABLE dbo.ProfileFileVersions
(
    Id               INT           IDENTITY NOT NULL PRIMARY KEY,
    EmployeeId       INT           NOT NULL REFERENCES dbo.Employee(EmployeeId),
    Kind             VARCHAR(10)   NOT NULL CHECK(Kind IN('photo','resume')),
    FileAssetId      INT           NOT NULL REFERENCES dbo.FileAsset(Id),
    VersionNo        INT           NOT NULL CHECK(VersionNo>0),
    CreatedUtc       DATETIME2(3)  NULL,
    CreatedByUserId  INT           NULL REFERENCES dbo.Users(UserId),
    IsBackfilled     BIT           NOT NULL DEFAULT(0),
    CONSTRAINT UQ_ProfileVersion UNIQUE(EmployeeId,Kind,VersionNo)
);
GO
