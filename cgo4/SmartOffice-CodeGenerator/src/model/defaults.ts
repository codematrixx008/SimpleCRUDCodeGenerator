import type { SectionSchema, TableSchema, TabSchema } from '../types/model';

// Local layout identifiers only; database IDs are supplied by the API.
export const SCHEMA_ID_BASE = {
  Tab: 1000,
  Child: 2000,
  Section: 3000,
  Column: 4000,
  Table: 5000,
} as const;

export const DEFAULT_TAB_SCHEMA: TabSchema = { tabs: [] };
export const DEFAULT_SECTION_SCHEMA: SectionSchema = { sections: [] };
export const DEFAULT_TABLE_SCHEMA: TableSchema = { tables: [] };
