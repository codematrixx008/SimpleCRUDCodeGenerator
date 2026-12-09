import type { FormSchemaSnapshot, GeneratedFormSchema } from '../../models/generation/FormSchema';
import type { DesignerLayoutMapping } from '../../../../src/models/designer/DesignerLayoutContract';
import { formSchemaTarget } from './formSchemaTargets';
import { projectFormField } from './formSchemaFields';

/** Traverse a committed Detail tab by relational placement, never by ColumnID order. */
export function generateFormSchema(snapshot: FormSchemaSnapshot, pageId: number, tabId: number): GeneratedFormSchema {
  const { Document: document, Columns: columns } = snapshot;
  if (document.SchemaVersion !== 3 || pageId <= 0 || tabId <= 0 || !document.Revisions[String(pageId)]) {
    throw new Error('A committed Designer document is required.');
  }
  const page = document.AppPages.find(item => item.PageID === pageId);
  const root = document.AppLayoutMappings.find(item => item.PageID === pageId && item.LayoutType === 'Page' && item.ParentLayoutID === null);
  const tab = document.AppTabs.ChildTabs.find(item => item.TabID === tabId);
  const child = document.AppLayoutMappings.find(item => item.TabID === tabId && item.LayoutType === 'Tab');
  const parent = child && document.AppLayoutMappings.find(item => item.LayoutID === child.ParentLayoutID);
  if (!page || !root || !tab || tab.TabType !== 'Detail' || !child || !parent ||
    parent.LayoutType !== 'Tab' || parent.ParentLayoutID !== root.LayoutID ||
    !document.AppTabs.Tabs.some(item => item.TabID === parent.TabID)) {
    throw new Error('Choose a saved Detail tab under an explicit Parent Tab.');
  }
  const settings = new Map(document.AppLayoutProperties.map(item => [item.LayoutID, item.Settings]));
  const tableId = settings.get(parent.LayoutID)?.TableID ?? page.PrimaryTableID;
  if (!tableId) throw new Error('The selected form has no source table.');
  const target = formSchemaTarget(tableId);
  const columnIndex = new Map(columns.map(column => [column.ColumnId, column]));
  const references = new Map(document.AppColumns.DbColumns.map(column => [column.ColumnID, column.TableID]));
  const children = (id: number): DesignerLayoutMapping[] => document.AppLayoutMappings
    .filter(item => item.ParentLayoutID === id)
    .sort((a, b) => (a.PositionIndex ?? 0) - (b.PositionIndex ?? 0) || a.LayoutID - b.LayoutID);
  const fields: Record<string, unknown>[] = [];
  const names = new Set<string>();

  for (const sectionLayout of children(child.LayoutID)) {
    const section = document.AppSections.find(item => item.SectionID === sectionLayout.SectionID);
    if (sectionLayout.LayoutType !== 'Section' || !section) {
      throw new Error('Save the canonical section hierarchy before generating the form.');
    }
    if (section.SectionType === 'Grid') continue;
    if (section.SectionType !== 'Form') throw new Error('Unsupported form section type.');
    for (const control of children(sectionLayout.LayoutID)) {
      if (control.LayoutType !== 'Control' || control.ColumnID == null) {
        throw new Error('Unbound custom controls need a reviewed target-model contract.');
      }
      const column = columnIndex.get(control.ColumnID);
      if (!column || column.TableId !== tableId || references.get(control.ColumnID) !== tableId) {
        throw new Error(`Invalid source column ${control.ColumnID} for this form.`);
      }
      const field = projectFormField(column, settings.get(control.LayoutID)?.Label);
      const name = String(field.ColumnName);
      if (!target.modelFields.includes(name) || names.has(name)) {
        throw new Error(`Unknown or duplicate target-model field: ${name}.`);
      }
      names.add(name);
      fields.push(field);
    }
  }
  if (!fields.length) throw new Error('No database-bound controls found in the selected form.');
  const renderValue = (value: unknown) => JSON.stringify(value, null, 2).replace(/\n/g, '\n    ');
  const body = fields.map(field => '  {\n' + Object.entries(field)
    .map(([key, value]) => `    ${key}: ${renderValue(value)},`).join('\n') + '\n  },').join('\n');
  const content = [
    "import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';",
    `import type { ${target.modelType} } from '${target.modelImport}';`, '',
    `export const ${target.schemaExport}: readonly SchemaFormFieldInput<${target.modelType}>[] = [`,
    body, '];', '', `export const ${target.fieldsExport} =`,
    `  schemaToFieldDefinitions<${target.modelType}>(${target.schemaExport});`, '',
  ].join('\n');
  return { relativePath: target.relativePath, content, fields };
}
