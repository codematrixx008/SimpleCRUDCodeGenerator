-- Scope  : Project
-- Module : Phones
-- Final table definition. Source: 09 plus later schema changes.
CREATE TABLE dbo.Phones
(
    phoneId     INT            NOT NULL CONSTRAINT PK_Phones PRIMARY KEY
        CONSTRAINT DF_Phones_PhoneId DEFAULT (NEXT VALUE FOR dbo.PhoneIdSequence),
    employeeId  INT            NOT NULL CONSTRAINT FK_Phones_Employee REFERENCES dbo.Employee(EmployeeId),
    phoneType   NVARCHAR(60)   NOT NULL,
    dial        BIT            NOT NULL,
    fullPhone   NVARCHAR(60)   NOT NULL,
    remarks     NVARCHAR(500)  NOT NULL,
    isDeleted   BIT            NOT NULL CONSTRAINT DF_Phones_IsDeleted DEFAULT 0
);
GO

-- Indexes
CREATE INDEX IX_Phones_Employee ON dbo.Phones (employeeId, isDeleted);
GO
