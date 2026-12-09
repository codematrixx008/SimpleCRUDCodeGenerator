-- Scope  : Integration
-- Module : ModuleStructureMetadata
-- oc05 to oc06: navigation and toolbar metadata only; no business or log records changed.
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    UPDATE dbo.AppTabs SET TabType=N'Detail' WHERE TabId=2002 AND TabType=N'Section';
    DECLARE @Actions TABLE (TabId int, ActionId int, PreferredOrder int);
    INSERT @Actions VALUES (1402,10,2),(1502,10,2),(2002,105,0),
        (2101,1,0),(2101,111,1),(2101,14,2),(2101,15,3),(2101,101,4),(2101,102,5),(2101,104,6),
        (2102,9,0),(2102,105,1);
    INSERT dbo.ToolbarActions(ChildTabId,SectionId,ActionId,ActionOrder)
    SELECT a.TabId,N'',a.ActionId,
        COALESCE((SELECT MAX(t.ActionOrder)+1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=a.TabId AND t.SectionId=N''),0)
        + ROW_NUMBER() OVER(PARTITION BY a.TabId ORDER BY a.PreferredOrder)-1
    FROM @Actions a
    WHERE EXISTS (SELECT 1 FROM dbo.AppTabs t WHERE t.TabId=a.TabId)
      AND NOT EXISTS (SELECT 1 FROM dbo.ToolbarActions t WHERE t.ChildTabId=a.TabId AND t.SectionId=N'' AND t.ActionId=a.ActionId);
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF @@TRANCOUNT>0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
GO
