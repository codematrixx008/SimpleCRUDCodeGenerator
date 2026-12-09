import { createContext, useContext, type ReactNode } from 'react';
import type {
  BsEnterpriseColumnConfig,
  BsEnterpriseGridDataSource,
  BsEnterpriseGridPageRequest,
  BsEnterpriseGridPageResult,
  BsEnterpriseGridRow,
  BsGridExportSource,
} from '../core/types';
export interface BsGridChooserField {
  ColumnId: number;
  ColumnHeader: string;
  DataType: string;
  IsRowId: boolean;
  Selectable: boolean;
  DefaultVisible: boolean;
}
export interface BsGridChooserMetadata {
  GridId: number;
  SchemaVersion: number;
  RowIdColumnId: number;
  DefaultVisibleColumnIds: number[];
  Tables: {TableId:number;TableName:string;TableLabel?:string;Columns:BsGridChooserField[]}[];
}
export interface GridChooserPreference {
  VisibleColumnIds: number[];
  Widths: Record<string,number>;
}
/** App-independent port. Consumers may use Redux, RTK Query, fetch, IndexedDB or custom providers. */
export interface BsGridByIdSchema { columns: BsEnterpriseColumnConfig[]; rowIdField: string; schemaVersion: number; exportCapabilities?: Pick<BsGridExportSource, 'dateRangeLabel' | 'formats' | 'allowSelected' | 'allowAllMatching'> }
/** Existing navigation contexts forwarded to owner-scoped GridId queries. */
export type BsGridByIdContextIds = Readonly<Record<string, string | number>>;
/** Explicit report-only scope; omission always retains legacy GridId behavior. */
export type BsGridByIdScopeMode = 'all';
export interface BsGridByIdClient {
  /** For HTTP GridId hosts the server owns the default visibility/order, not old Redux state. */
  serverManagedDefaults?: boolean;
  /** Stable account/provider identity; display preference changes are not configuration reloads. */
  configurationKey?: string | number;
  getSchema(gridId: string | number, signal: AbortSignal, selectedColumnIds?: number[], contextIds?:BsGridByIdContextIds, scopeMode?:BsGridByIdScopeMode): Promise<BsGridByIdSchema>;
  loadPage(gridId: string | number, request: BsEnterpriseGridPageRequest, selectedColumnIds?:number[], contextIds?:BsGridByIdContextIds, scopeMode?:BsGridByIdScopeMode, rowIdField?:string): Promise<BsEnterpriseGridPageResult<BsEnterpriseGridRow> & {schemaVersion?: number}>;
  loadDistinctValues?(gridId: string | number, request: Parameters<NonNullable<BsEnterpriseGridDataSource<BsEnterpriseGridRow>['loadDistinctValues']>>[0], selectedColumnIds?:number[], contextIds?:BsGridByIdContextIds, scopeMode?:BsGridByIdScopeMode): Promise<{values:string[];totalDistinct?:number;truncated?:boolean}>;
  getChooserMetadata?(gridId: string|number, signal:AbortSignal):Promise<BsGridChooserMetadata>;
  loadPreferences?(gridId:string|number):Promise<GridChooserPreference|null>;
  savePreferences?(gridId:string|number,preference:GridChooserPreference):Promise<void>;
  resetPreferences?(gridId:string|number):Promise<void>;
  exportRows?(gridId: string | number, request: Parameters<NonNullable<BsEnterpriseGridDataSource<BsEnterpriseGridRow>['exportRows']>>[0], selectedColumnIds?:number[], contextIds?:BsGridByIdContextIds, scopeMode?:BsGridByIdScopeMode): Promise<{content:string;mimeType:string;fileName:string}>;
}
const Context = createContext<BsGridByIdClient | null>(null);
export function BsGridByIdProvider({client,children}:{client:BsGridByIdClient;children:ReactNode}){
  return <Context.Provider value={client}>{children}</Context.Provider>;
}
export function useBsGridByIdClient(){const client=useContext(Context);if(!client)throw Error('BsGridByIdProvider is required for GridId mode');return client;}
