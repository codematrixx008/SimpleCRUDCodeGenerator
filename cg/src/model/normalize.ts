/* =========================================================================
   Schema normalisation — accepts the friendly JSON shapes a backend may send
   and converts them into the internal schema types.
   ========================================================================= */

import { SCHEMA_ID_BASE } from './defaults';
import { dedupeKey, displayName, toArray } from './helpers';
import type {
  Schemas,
  SectionSchema,
  SectionSchemaItem,
  TableSchema,
  TableSchemaItem,
  TabSchema,
  TabSchemaChild,
  TabSchemaTab,
} from '../types/model';

/** Narrow flexible imported JSON at the boundary, without leaking dynamic types. */
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object'
    ? value as Record<string, unknown>
    : {};
}

function columnsOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function tableName(table: unknown, fallback: string): string {
  const fields = record(table);
  const name = fields.table ?? fields.tableName;
  return displayName(table, typeof name === 'string' && name.trim() ? name : fallback);
}

/** Keep a real numeric id from the imported schema, else assign a stable one. */
function schemaId(value: unknown, base: number, index: number, used: Set<number>): number {
  const parsed = typeof value === 'number' ? value : Number(value);
  let id = Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : base + index;
  while (used.has(id)) id += 1;
  used.add(id);
  return id;
}

export function normalizeTabSchema(input: unknown): TabSchema {
  const src = record(input);
  let raw: unknown[] | undefined;

  if (Array.isArray(input)) raw = input;
  else if (src && Array.isArray(src.tabs)) raw = src.tabs;
  else if (src && Array.isArray(src.tabList)) raw = src.tabList;
  else if (src && src.tabs && typeof src.tabs === 'object') {
    raw = Object.entries(src.tabs).map(([name, children]) => ({ name, children }));
  } else if (src && typeof src === 'object') {
    raw = Object.entries(src)
      .filter(([, value]) => Array.isArray(value))
      .map(([name, children]) => ({ name, children }));
  }

  if (!raw || !raw.length) {
    throw new Error('No tabs found. Send an array of tabs, or { "tabs": [ ... ] }.');
  }

  const used = new Set<string>();
  const usedIds = new Set<number>();
  let childSeq = 0;
  const tabs: TabSchemaTab[] = raw.map((tab, index) => {
    const t = record(tab);
    const name = displayName(tab, `Tab ${index + 1}`);
    const childrenRaw =
      Array.isArray(tab) ? tab : t.children ?? t.childTabs ?? t.subTabs ?? t.tabs ?? [];
    const childUsed = new Set<string>();
    const children: TabSchemaChild[] = toArray<unknown>(childrenRaw).map((child, childIndex) => {
      const c = record(child);
      const childName = displayName(child, `Child ${childIndex + 1}`);
      const id = schemaId(c.id, SCHEMA_ID_BASE.Child, childSeq++, usedIds);
      return {
        id,
        key: dedupeKey(c.key ?? c.id ?? childName, childUsed),
        name: childName,
      };
    });
    return {
      id: schemaId(t.id, SCHEMA_ID_BASE.Tab, index, usedIds),
      key: dedupeKey(t.key ?? t.id ?? name, used),
      name,
      children,
    };
  });

  return { tabs };
}

export function normalizeSectionSchema(input: unknown): SectionSchema {
  const src = record(input);
  let raw: unknown[] | undefined;

  if (Array.isArray(input)) raw = input;
  else if (src && Array.isArray(src.sections)) raw = src.sections;
  else if (src && Array.isArray(src.sectionList)) raw = src.sectionList;
  else if (src && src.sections && typeof src.sections === 'object') {
    raw = Object.entries(src.sections).map(([name, value]) => ({
      name,
      ...(value && typeof value === 'object' ? (value as object) : {}),
    }));
  }

  if (!raw || !raw.length) {
    throw new Error('No sections found. Send an array of sections, or { "sections": [ ... ] }.');
  }

  const used = new Set<string>();
  const usedIds = new Set<number>();
  const sections: SectionSchemaItem[] = raw.map((section, index) => {
    const fields = record(section);
    const name = displayName(section, `Section ${index + 1}`);
    return {
      id: schemaId(fields.id, SCHEMA_ID_BASE.Section, index, usedIds),
      key: dedupeKey(fields.key ?? fields.id ?? name, used),
      name,
    };
  });

  return { sections };
}

export function normalizeTableSchema(input: unknown): TableSchema {
  const src = record(input);
  const rawTables: Array<{ id?: unknown; name: string; columns: unknown[] }> = [];

  if (Array.isArray(input)) {
    const looksLikeTables = input.every(
      (item) =>
        item &&
        typeof item === 'object' &&
        (Array.isArray(record(item).columns) ||
          Array.isArray(record(item).fields) ||
          record(item).table ||
          record(item).tableName)
    );
    if (looksLikeTables) {
      input.forEach((table, index) => {
        const t = record(table);
        rawTables.push({
          id: t.id,
          name: tableName(t, `Table ${index + 1}`),
          columns: columnsOf(t.columns ?? t.fields),
        });
      });
    } else {
      rawTables.push({ id: src.id, name: 'Table', columns: input });
    }
  } else if (src && Array.isArray(src.tables)) {
    src.tables.forEach((table: unknown, index: number) => {
      const t = record(table);
      rawTables.push({
        id: t.id,
        name: tableName(table, `Table ${index + 1}`),
        columns: columnsOf(t.columns ?? t.fields ?? t.cols),
      });
    });
  } else if (src && Array.isArray(src.columns)) {
    rawTables.push({
      id: src.id,
      name: tableName(src, 'Table'),
      columns: src.columns,
    });
  } else if (src && Array.isArray(src.fields)) {
    rawTables.push({
      id: src.id,
      name: tableName(src, 'Table'),
      columns: src.fields,
    });
  } else if (src && typeof src === 'object') {
    Object.entries(src)
      .filter(([, value]) => Array.isArray(value))
      .forEach(([name, columns]) => rawTables.push({ name, columns: columns as unknown[] }));
  }

  if (!rawTables.length) {
    throw new Error('No table columns found. Send { "table": "Country", "columns": [...] }.');
  }

  const tableUsed = new Set<string>();
  const usedIds = new Set<number>();
  let columnSeq = 0;
  const tables: TableSchemaItem[] = rawTables.map((table, tableIndex) => {
    const tableName = String(table.name || 'Table');
    const columnUsed = new Set<string>();
    const columns = toArray<unknown>(table.columns).map((column, index) => {
      const fields = record(column);
      const name =
        typeof column === 'string'
          ? column
          : fields.name ??
            fields.column ??
            fields.field ??
            fields.key ??
            fields.label ??
            `column_${index + 1}`;
      const label =
        typeof column === 'string'
          ? column
          : fields.label ?? fields.caption ?? fields.title ?? name;
      const type =
        typeof column === 'string' ? 'text' : fields.type ?? fields.dataType ?? 'text';
      return {
        id: schemaId(fields.id, SCHEMA_ID_BASE.Column, columnSeq++, usedIds),
        key: dedupeKey(`${tableName}.${name}`, columnUsed),
        name: String(name),
        label: String(label),
        type: String(type),
      };
    });
    return {
      id: schemaId(table.id, SCHEMA_ID_BASE.Table, tableIndex, usedIds),
      key: dedupeKey(tableName, tableUsed),
      name: tableName,
      columns,
    };
  });

  return { tables };
}

/** Fill in ids on drafts saved before schemas carried them. */
export function ensureSchemaIds(schemas: Schemas): Schemas {
  const used = new Set<number>();
  let childSeq = 0;
  let columnSeq = 0;
  return {
    tabs: {
      tabs: schemas.tabs.tabs.map((tab, index) => ({
        ...tab,
        children: tab.children.map((child) => ({
          ...child,
          id: schemaId(child.id, SCHEMA_ID_BASE.Child, childSeq++, used),
        })),
        id: schemaId(tab.id, SCHEMA_ID_BASE.Tab, index, used),
      })),
    },
    sections: {
      sections: schemas.sections.sections.map((section, index) => ({
        ...section,
        id: schemaId(section.id, SCHEMA_ID_BASE.Section, index, used),
      })),
    },
    tables: {
      tables: schemas.tables.tables.map((table, index) => ({
        ...table,
        columns: table.columns.map((column) => ({
          ...column,
          id: schemaId(column.id, SCHEMA_ID_BASE.Column, columnSeq++, used),
        })),
        id: schemaId(table.id, SCHEMA_ID_BASE.Table, index, used),
      })),
    },
  };
}
