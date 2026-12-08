import { ActionId } from 'my-bs-controls';

/** Default registration for a writable GridId list with the existing export adapter. */
export const crudListToolbarActions = [ActionId.Add, ActionId.Edit, ActionId.Delete, ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings, ActionId.ExportCsv, ActionId.ExportXlsx, ActionId.ExportPdf, ActionId.ExportOptions, ActionId.Print, ActionId.Refresh] as const;
export const crudDetailToolbarActions = [ActionId.Save, ActionId.BackToList] as const;
export const ownedGridToolbarActions = [ActionId.Add, ActionId.Edit, ActionId.Delete, ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings, ActionId.ExportCsv, ActionId.Print, ActionId.Refresh] as const;
export const readOnlySectionToolbarActions = [ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings, ActionId.Refresh] as const;
