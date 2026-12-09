"""Source and extracted AR02 adapter probe, not native C#/Scriban or target build."""
from pathlib import Path
import csv,json,re,subprocess,tempfile
root=Path(__file__).resolve().parents[1]
from reference_roots import reference_root
server=root/'Server';ref=reference_root()
engine=server/'CodeGeneration'; fixtures=root/'tests/fixtures/ar02-reverse'
metadata=(engine/'Metadata/FormSchemaMetadata.cs').read_text();builder=(engine/'Metadata/GenerationMetadataBuilder.cs').read_text();tokens=(engine/'TokenBuilders/ReactTokenBuilder.cs').read_text();backend=(engine/'TokenBuilders/BackendInputTokenBuilder.cs').read_text();repo=(engine/'TokenBuilders/RepositoryServiceTokenBuilder.cs').read_text()
assert 'properties.Length == 1' in metadata and 'properties[0].Name == "EmptyValue"' in metadata and 'properties[0].Value.ValueKind == JsonValueKind.Null' in metadata
assert 'c.SqlIsNullable != true || c.DataType != "text"' in metadata and '!FormSchemaMetadata.SupportsValidationSettings(column)' in builder
assert 'c.ValueAdapterKey == "NullableNumericOption"' in metadata and 'c.SqlDataType == "int"' in metadata and 'c.ChoiceGroupId is null && c.OptionsJson is null' in metadata
assert 'schema is not null && numericOptionAdapter' in builder and 'cs + (nullable ? "?" : "")' in builder
assert 'f.ValueAdapterKey == "NullableNumericOption"' in backend and 'is <= 0' in backend and 'f.SqlIsNullable != true' in backend and 'D010' in repo
assert 'hook_adapter_binding' in (server/'Templates/StandardCrud/React/DetailHook.sbn').read_text() and 'detail_adapter_prop' in (server/'Templates/StandardCrud/React/DetailPage.sbn').read_text()
assert 'schema_adapter_export' in (server/'Templates/StandardCrud/React/FormSchema.sbn').read_text() and 'number | null | undefined' in tokens
# Extract the actual pure adapter and public types from the authoritative AR02 reference.
source=(ref/'client/packages/my-bs-controls/src/components/controls/basecontrol/BsCommon/BsFormBinding.tsx').read_text()
types=source[source.index('export type BsFieldChangeReason'):source.index('export { BsFormProvider }')]
adapter=source[source.index('export const bsNullableNumericOptionAdapter:'):source.index('type ControlKind')].strip()
assert 'fromControl' in adapter and '2147483647' in adapter
with tempfile.TemporaryDirectory(prefix='ar02-adapter-') as temp:
 p=Path(temp)
 (p/'adapter.ts').write_text(types+'\n'+adapter+'\n')
 (p/'probe.ts').write_text('''import { bsNullableNumericOptionAdapter, type BsFormFieldAdapters } from './adapter';
interface FormValues { parentId: number | null; name: string; }
// Manual token shape matching the new R04 export. No native rendering claim.
const numericOptionAdapter = {
  ...bsNullableNumericOptionAdapter,
  toControl: (value: number | null | undefined) => bsNullableNumericOptionAdapter.toControl!(value ?? null),
};
const FIELD_ADAPTERS = { parentId: numericOptionAdapter } satisfies BsFormFieldAdapters<FormValues>;
const editAdapters: BsFormFieldAdapters<FormValues> = FIELD_ADAPTERS;
const createAdapters: BsFormFieldAdapters<Partial<FormValues>> = FIELD_ADAPTERS;
const meta = { fieldName: 'parentId', reason: 'change' as const, rawValue: null };
const to = createAdapters.parentId!.toControl!;
const from = editAdapters.parentId!.fromControl!;
const eq = (a: unknown,b: unknown) => { if (!Object.is(a,b)) throw new Error(`${a} !== ${b}`); };
for (const [value, expected] of [[null, ''], [undefined, ''], [17, '17']] as const) eq(to(value),expected);
for (const [value, expected] of [['17',17],[17,17],['',null],[null,null],['x',null],['0',null],[-1,null],[1.5,null],[2147483648,null]] as const) eq(from(value,meta),expected);
console.log('PASS actual AR02 numeric adapter: 12 conversion cases and strict create/edit map assignability (manual token shape)');
''')
 subprocess.run(['tsc','--strict','--target','ES2020','--module','commonjs','adapter.ts','probe.ts'],cwd=p,check=True)
 subprocess.run(['node','probe.js'],cwd=p,check=True)
print('PASS narrow EmptyValue and adapter source guards; SQL non-null and dynamic parent-validation blockers retained')
# Side-by-side control evidence (the third column is an expectation, not generated code).
rows=[]
for ev in json.loads((fixtures/'reverse-evidence.json').read_text()):
 snap=json.loads((fixtures/(ev['module']+'.json')).read_text());cols={c['ColumnId']:c for c in snap['Layout']['Columns']}
 for c in ev['controls']:
  f=cols[c['columnId']];settings=[]
  if f.get('ValidationSettingsJson'):settings.append(f['ValidationSettingsJson'])
  if f.get('OptionsJson'):settings.append('static options: '+', '.join(o['Value'] for o in json.loads(f['OptionsJson'])))
  if f.get('ValueAdapterKey'):settings.append(f['ValueAdapterKey']+'; '+f['SourceKey']+'; '+f['OptionLoadingMode']+'/'+f['OptionSearchMode'])
  rows.append([ev['module'],c['field'],c['columnId'],c['referenceComponent'],f['ControlType'],c['row'],c['colSpan'],'; '.join(settings),'Source eligible, subject to native generation','Not rendered'])
report=root/'docs/CG-Rebuild-V1/BATCH01_FORM_CONTROL_SOURCE_COMPARISON.csv'
with report.open('w',newline='') as f:
 w=csv.writer(f);w.writerow(['Module','ReferenceField','ColumnId','ReferenceComponent','MetadataControlType','Row','ColSpan','SavedSettings','ExpectedSourceEligibility','NativeGeneratedStatus']);w.writerows(rows)
assert len(rows)==16
print('PASS 16 source-level control comparison rows; actual generated files not rendered')
