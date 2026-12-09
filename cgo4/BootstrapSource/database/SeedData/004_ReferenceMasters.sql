-- Scope  : Base
-- Module : ReferenceMasters
IF NOT EXISTS(SELECT 1 FROM dbo.Currency WHERE IsoCode='INR') INSERT dbo.Currency(IsoCode,DisplayName,Symbol,DecimalPlaces) VALUES('INR',N'Indian Rupee',N'₹',2);
IF NOT EXISTS(SELECT 1 FROM dbo.Currency WHERE IsoCode='GBP') INSERT dbo.Currency(IsoCode,DisplayName,Symbol,DecimalPlaces) VALUES('GBP',N'Pound Sterling',N'£',2);
IF NOT EXISTS(SELECT 1 FROM dbo.TimeZoneCatalog WHERE IanaId=N'Asia/Kolkata') INSERT dbo.TimeZoneCatalog(IanaId,DisplayName) VALUES(N'Asia/Kolkata',N'Asia/Kolkata');
IF NOT EXISTS(SELECT 1 FROM dbo.TimeZoneCatalog WHERE IanaId=N'Europe/London') INSERT dbo.TimeZoneCatalog(IanaId,DisplayName) VALUES(N'Europe/London',N'Europe/London');
GO
