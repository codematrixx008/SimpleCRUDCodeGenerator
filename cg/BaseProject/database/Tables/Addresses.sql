-- Scope  : Base
-- Module : Addresses
-- Final table definition. Source: 09 plus later schema changes.
CREATE TABLE dbo.Addresses
(
    addressId        INT             NOT NULL CONSTRAINT PK_Addresses PRIMARY KEY
        CONSTRAINT DF_Addresses_AddressId DEFAULT (NEXT VALUE FOR dbo.AddressIdSequence),
    entityTypeId     INT             NOT NULL CONSTRAINT FK_Addresses_EntityTypes REFERENCES dbo.EntityTypes(entityTypeId),
    entityId         NVARCHAR(64)    COLLATE Latin1_General_100_BIN2 NOT NULL,
    addressType      NVARCHAR(60)    NOT NULL CONSTRAINT CK_Addresses_Type CHECK (addressType IN (N'Mailing', N'Business', N'Home', N'Other')),
    completeAddress  NVARCHAR(2000)  NOT NULL,
    map              BIT             NOT NULL,
    isDeleted        BIT             NOT NULL CONSTRAINT DF_Addresses_IsDeleted DEFAULT 0
);
GO

-- Indexes
CREATE INDEX IX_Addresses_Owner ON dbo.Addresses (entityTypeId, entityId, isDeleted);
GO
