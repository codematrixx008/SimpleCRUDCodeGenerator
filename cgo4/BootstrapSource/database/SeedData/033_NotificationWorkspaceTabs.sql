-- Scope  : Base
-- Module : NotificationWorkspaceTabs
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive) VALUES(2406,N'policies',N'Policies',N'Detail',6,NULL,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex) VALUES(910114,'Tab',900101,2406,6);
INSERT dbo.AppTabs(TabID,TabName,TabTitle,TabType,SortOrder,GridID,IsVisible,IsActive) VALUES(2309,N'compose',N'Compose',N'Detail',9,NULL,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,TabID,PositionIndex) VALUES(910115,'Tab',900100,2309,9);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(240601,N'notification-management-policies',N'Notification Policies',N'Form',1,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930117,'Section',910114,240601,1);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(230901,N'my-notification-compose',N'New Notification',N'Form',1,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930118,'Section',910115,230901,1);
INSERT dbo.AppSections(SectionID,SectionName,SectionTitle,SectionType,SortOrder,IsCollapsible,DefaultExpanded,IsVisible) VALUES(230804,N'sent-notification-recipients',N'Recipient Progress',N'Form',4,1,1,1);
INSERT dbo.AppLayoutMappings(LayoutID,LayoutType,ParentLayoutID,SectionID,PositionIndex) VALUES(930119,'Section',910107,230804,4);
UPDATE dbo.AppTabs SET SortOrder=4 WHERE TabID=2404;
UPDATE dbo.AppLayoutMappings SET PositionIndex=4 WHERE TabID=2404;
UPDATE dbo.AppTabs SET SortOrder=5 WHERE TabID=2405;
UPDATE dbo.AppLayoutMappings SET PositionIndex=5 WHERE TabID=2405;
UPDATE dbo.AppTabs SET SortOrder=7 WHERE TabID=2407;
UPDATE dbo.AppLayoutMappings SET PositionIndex=7 WHERE TabID=2407;
GO
