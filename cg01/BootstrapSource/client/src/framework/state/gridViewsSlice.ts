import { createGridPreferencesSlice } from 'my-bs-controls/navigation/redux';
import type { BsEnterpriseGridState } from 'my-bs-controls/enterprise-grid';
export type GridViews = Record<string, BsEnterpriseGridState>;
const slice = createGridPreferencesSlice<BsEnterpriseGridState>();
export const { setGridView, replaceGridViews } = slice.actions;
export const gridViewsReducer = slice.reducer;
