import type { BsRecordPreviewDocument, RecordPreviewQueryArgs } from './employeePreview.types';
const object = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown, max = 2000): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
function keys(v: Record<string, unknown>, allowed: readonly string[]) {
  if (Object.keys(v).some(k => !allowed.includes(k))) throw Error('Unexpected preview field');
}
const definitions = {
  'employee-summary': { module: 'employees', fields: ['company', 'advisor'] },
} as const;
export function validateRecordPreview(value: unknown, args: Pick<RecordPreviewQueryArgs, 'module' | 'recordId' | 'previewKey'>): BsRecordPreviewDocument {
  const def = definitions[args.previewKey as keyof typeof definitions];
  if (!def || def.module !== args.module || !object(value)) throw Error('Invalid preview definition');
  keys(value, ['version','module','recordId','view','title','subtitle','sections','dataMode','modifiedUtc']);
  if (value.version !== 1 || value.module !== args.module || value.recordId !== args.recordId || value.view !== args.previewKey || !text(value.title, 200)) throw Error('Preview identity/version mismatch');
  if (value.subtitle !== undefined && !text(value.subtitle, 500)) throw Error('Invalid preview subtitle');
  if (value.dataMode !== undefined && value.dataMode !== 'demo' && value.dataMode !== 'live') throw Error('Invalid preview data mode');
  if (value.modifiedUtc !== undefined && value.modifiedUtc !== null && (typeof value.modifiedUtc !== 'string' || !Number.isFinite(Date.parse(value.modifiedUtc)))) throw Error('Invalid preview date');
  if (!Array.isArray(value.sections) || value.sections.length > 10) throw Error('Invalid preview sections');
  const sectionKeys = new Set<string>();
  for (const section of value.sections) {
    if (!object(section) || section.key !== 'basic' || sectionKeys.has(section.key) || section.kind !== 'fields') throw Error('Unsupported preview section');
    sectionKeys.add(section.key);
    keys(section, ['key','kind','title','fields']);
    if (section.title !== undefined && !text(section.title,200)) throw Error('Invalid section title');
    if (!Array.isArray(section.fields) || section.fields.length > 30) throw Error('Invalid preview fields');
    const fieldKeys = new Set<string>();
    for (const field of section.fields) {
      if (!object(field) || !text(field.key,80) || !(def.fields as readonly string[]).includes(field.key) || fieldKeys.has(field.key)) throw Error('Unsupported preview field');
      fieldKeys.add(field.key);
      keys(field, ['key','label','value','format']);
      if (!text(field.label,200) || !(field.value === null || typeof field.value === 'boolean' || (typeof field.value === 'number' && Number.isFinite(field.value)) || (typeof field.value === 'string' && field.value.length <= 4000))) throw Error('Invalid preview value');
      if (field.format !== undefined && !['text','email','phone','date','time','datetime','boolean'].includes(String(field.format))) throw Error('Invalid preview format');
    }
  }
  // Custom sections are portable extension points; none are allowlisted in this V1 registry.
  return value as unknown as BsRecordPreviewDocument;
}
