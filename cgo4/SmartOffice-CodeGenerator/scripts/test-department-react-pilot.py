"""Department-only source-rule replay of active StandardCrud React templates.
Not native C#/Scriban. No DB or target writes. Emits into an explicit evidence directory.
Only supported Department fixture shape; reject unexpected metadata instead of pretending general engine parity.
"""
import copy,difflib,hashlib,json,re,shutil,subprocess,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]; server=root/'Server'; ref=root.parent/'BootstrapSource/client/src/modules/departments'
out=Path(sys.argv[1]).resolve();out.mkdir(parents=True,exist_ok=True)
base=json.loads((root/'tests/fixtures/ar02-reverse/departments.json').read_text())
q=lambda x:json.dumps(x,ensure_ascii=True,separators=(',',':'))
lit=lambda x:'{'+q(x)+'}'
# Fixture B: unchanged fields, grid, page, two existing fields moved.
two=copy.deepcopy(base);doc=two['Layout']['Document']; rows=doc['AppLayoutMappings'];left=next(x for x in rows if x['LayoutType']=='Section');rid=940001;sid=110202
assert not any(x['LayoutID']==rid for x in rows) and not any(x['SectionID']==sid for x in doc['AppSections'])
rows.append(dict(left,LayoutID=rid,SectionID=sid,ColumnNo=7,PositionIndex=2,ClientKey='department-comparison-right'))
doc['AppSections'].append(dict(doc['AppSections'][0],SectionID=sid,SectionName='department-extra',SectionTitle='Additional details',SortOrder=2))
doc['AppLayoutProperties'].append({'LayoutID':rid,'Settings':{'SectionColumns':6,'AutoHeight':True}})
for i,cid in enumerate([83807,83805],1):next(x for x in rows if x['ColumnID']==cid).update(ParentLayoutID=rid,PositionIndex=i,RowNo=i)
assert two['Layout']['Columns']==base['Layout']['Columns'] and doc['AppGrids']==base['Layout']['Document']['AppGrids']
# Assert source touchpoints so stale replays fail explicitly.
for name,needles in {
 'TokenBuilders/DetailFormTokenBuilder.cs':['GroupedFormLayout.Plan','AppendGrid','canvasColumns','independentForm'],
 'TokenBuilders/GroupedFormLayout.cs':['count * 12 % parentWidth != 0','BuildLanes','combineVerticalControls'],
 'TokenBuilders/ReactTokenBuilder.cs':['module_title_json','model.ParentTabTitle','f.FormSchema is not null','optional: true','f.SqlIsNullable == true','patch_concurrency'],
 'TokenBuilders/DetailHookTokenBuilder.cs':['OrderBy(s => s.SectionId)','OrderBy(c => c.ColumnId)','context.expectedVersion','Object.is','!== undefined'],
 'Metadata/GenerationMetadataBuilder.cs':['ParentTabTitle: doc.AppTabs.Tabs.Single','grid.GridID && c.Searchable','columns.OrderBy(c => c.ColumnId)'],
 'Metadata/FormSchemaMetadata.cs':['PhysicalColumnName','props.Add("EmptyValue", null!)','Add("Searchable", c.Searchable)']}.items():
 text=(server/'CodeGeneration'/name).read_text();assert all(n in text for n in needles),(name,[n for n in needles if n not in text])
entries=re.findall(r'new\("(R\d{2})", "([^"\n]+)", "([^"\n]+)"\)',(server/'CodeGeneration/Engine/TemplateCatalog.cs').read_text());assert len(entries)==14
pattern=re.compile(r'{{\s*(\w+)\s*}}')
def render(text,t):return pattern.sub(lambda m:t[m[1]],text).rstrip()+'\n'
def geometry(x):return tuple(x[k] for k in ('RowNo','ColumnNo','RowSpan','ColSpan'))
def canflow(rows,w):
 r,c=1,1
 for x in rows:
  R,C,RS,CS=geometry(x)
  if RS!=1 or R!=r or C!=c or CS<1 or CS>w-c+1 or CS*12%w:return False
  c+=CS
  if c==w+1:r+=1;c=1
 return True
def check(rows,w):
 used=set()
 for x in rows:
  r,c,rs,cs=geometry(x);assert min(r,c,rs,cs)>=1 and c+cs-1<=w
  for y in range(r,r+rs):
   for n in range(c,c+cs):assert (y,n) not in used;used.add((y,n))
def replay(snapshot):
 d=snapshot['Layout']['Document'];page=d['AppPages'][0];table=snapshot['Table'];cols=sorted(snapshot['Layout']['Columns'],key=lambda c:c['ColumnId']);byid={c['ColumnId']:c for c in cols};defs={s['SectionID']:s for s in d['AppSections']};settings={p['LayoutID']:p['Settings'] for p in d['AppLayoutProperties']};m=d['AppLayoutMappings'];tab=d['AppTabs']['Tabs'][0];child={t['TabType']:t for t in d['AppTabs']['ChildTabs']};grid=d['AppGrids'][0];rootid=next(x['LayoutID'] for x in m if x['LayoutType']=='Page');detail=next(x['LayoutID'] for x in m if x['TabID']==child['Detail']['TabID']);children=lambda p:sorted([x for x in m if x['ParentLayoutID']==p],key=lambda x:(x['PositionIndex'],x['RowNo'] or 0,x['ColumnNo'] or 0,x['LayoutID']))
 width=settings[rootid]['LayoutUnits'];sections=[x for x in children(detail) if defs[x['SectionID']]['IsVisible']];check(sections,width);assert canflow(sections,width)
 visible=[byid[x['ColumnID']] for s in sections for x in children(s['LayoutID'])];assert len(visible)==5 and len({c['ColumnId'] for c in visible})==5
 assert all(c['ControlType'] in ['TXT','DRP','CHK'] and not c.get('IsReadOnly') and not c.get('IsDisabled') for c in visible)
 visible_ids={c['ColumnId'] for c in visible};fields=[c for c in cols if c['ColumnId'] in visible_ids]
 wire=lambda c:c.get('FieldName') or c['ColumnName'][0].lower()+c['ColumnName'][1:]
 typ=lambda c:{'integer':'number','text':'string','boolean':'boolean','datetime':'string'}[c['DataType']]+(' | null' if c['SqlIsNullable'] else '')
 entity=table['TableName'];key=entity[0].lower()+entity[1:];constant=entity.upper();module=page['PageKey'];version=next(c for c in cols if c['SqlIsRowVersion']);search=[c['ColumnID'] for c in sorted(d['AppGridColumns'],key=lambda c:c['ColumnOrder']) if c['Searchable'] and c['GridID']==grid['GridID']];header=next(byid[c] for c in search if byid[c]['DataType']=='text')
 schema=[]
 for c in visible:
  p={'ColumnName':wire(c),'TableId':c['TableId'],'ColumnId':c['ColumnId'],'PhysicalColumnName':c['ColumnName'],'ColumnHeader':c['ColumnHeader'],'ControlType':c['ControlType']}
  for k in ['LabelKey','ValueKind','IsRequired','Length','Precision','Placeholder','PlaceholderKey','HelpText','HelpTextKey','Clearable','Searchable','Creatable']:
   if c.get(k) is not None:p[k]=c[k]
  if c['SqlIsNullable'] and c['DataType']=='text':p['EmptyValue']=None
  if c.get('OptionsJson'):p['Options']=json.loads(c['OptionsJson'])
  schema.append(p)
 initial=[]
 for c in fields:
  if c.get('SqlDefaultExpression')=='1' and c['DataType']=='boolean':initial.append(wire(c)+': true')
  elif c['SqlIsNullable'] and c['DataType']=='text':initial.append(wire(c)+': null')
  else:assert not c.get('SqlDefaultExpression')
 comps={'BsFieldScope','BsPageColumn','BsPageColumns','BsSectionForm','useBsMessages'};body=[];members=[]
 for s in sections:
  sd=defs[s['SectionID']];w=settings[s['LayoutID']]['SectionColumns'];controls=children(s['LayoutID']);check(controls,w);assert canflow(controls,w) and all(c['ColSpan']==w for c in controls)
  span=s['ColSpan']*12//width;outer='<BsPageColumn span={12}>' if span==12 else f'<BsPageColumn xl={{{span}}}>'
  body+=['          '+outer,'            <BsSectionForm',f'              title={{t({q(sd["SectionTitle"])}, {q(sd["SectionTitle"])})}}',f'              sectionId={lit(sd["SectionName"])} appSectionId={{{sd["SectionID"]}}}',f'              collapsible={{{str(sd["IsCollapsible"]).lower()}}} defaultOpen={{{str(sd["DefaultExpanded"]).lower()}}} keepMounted','              bodyClassName="app-section-fields"','            >','              <BsPageColumns layout="grid" responsive="container">','                <BsPageColumn span={12}>']
  for c in controls:
   col=byid[c['ColumnID']];tag={'TXT':'BsInputControl','DRP':'BsDropdownControl','CHK':'BsCheckboxControl'}[col['ControlType']];comps.add(tag);body.append(f'                  <{tag} fieldName={lit(wire(col))} disabled={{disabled}} />')
  body+=['                </BsPageColumn>','              </BsPageColumns>','            </BsSectionForm>','          </BsPageColumn>']
  names=[wire(byid[c['ColumnID']]) for c in sorted(controls,key=lambda c:c['ColumnID'])];members.append((sd['SectionID'],f'    {{ id: {q(sd["SectionName"])}, fields: {constant}_FORM_FIELDS.filter(f => ({q(names)} as readonly string[]).includes(f.field)) }}'))
 fns=[wire(c) for c in fields];pk=wire(byid[table['PrimaryKeyColumnId']]);v=wire(version)
 t=dict(additional_detail_tabs="",detail_child_context="",entity_name=entity,entity_key=key,entity_constant=constant,module_key=module,parent_tab_id=str(tab['TabID']),list_tab_id=str(child['List']['TabID']),detail_tab_id=str(child['Detail']['TabID']),grid_key=key+'List',grid_search_columns=', '.join(map(str,search)),primary_key_wire=pk,page_title_json=q(page['PageTitle']),module_title_json=q(tab['TabTitle']),page_label_key_json=q(page['PageName']),deleted_message_json=q('{{count}} record(s) deleted.'),partial_delete_message_json=q('{{done}} deleted; {{remaining}} not deleted. {{message}}'),form_fields='\n'.join(f'  {wire(c)}?: {typ(c)};' for c in fields),entity_fields='\n'.join(f'  {wire(c)}: {typ(c)};' for c in cols),write_form_type=entity+'FormValues',patch_concurrency=f' & {{ {v}: string }}',initial_values=', '.join(initial),detail_record_source=f'{{ ...record, recordVersion: record.{v} ?? undefined }}',schema_fields='\n'.join('  '+q(p)+',' for p in schema),schema_validation_source=constant+'_FORM_SCHEMA',schema_adapter_imports='',schema_validation_import='',schema_validation_overrides='',schema_adapter_export='',hook_adapter_import='',hook_adapter_binding='',detail_adapter_import='',detail_adapter_prop='',detail_parent_parameter='',detail_related_parameter='',detail_related_type='',detail_saved_parent_prop='',detail_form_imports="import { "+', '.join(sorted(comps))+" } from 'my-bs-controls';",detail_form_scope=f'cg-{module}-{page["PageID"]}',detail_form_styles='',detail_form_wrapper_open='',detail_form_wrapper_close='',detail_form_sections='<BsPageColumns layout="grid">\n'+'\n'.join(body)+'\n</BsPageColumns>',hook_sections=',\n'.join(s for _,s in sorted(members)),hook_field_projection=',\n'.join(f'    {f}: record.{f}' for f in fns),hook_merge_projection=''.join(f', ...(values.{f} !== undefined ? {{ {f}: values.{f} }} : {{}})' for f in fns),hook_create_projection=',\n'.join(f'    ...(values.{f} !== undefined ? {{ {f}: values.{f} }} : {{}})' for f in fns),hook_patch_projection=',\n'.join(f'    ...(!Object.is(record.{f}, next.{f}) && next.{f} !== undefined ? {{ {f}: next.{f} }} : {{}})' for f in fns),hook_header_value=f'query.data?.{wire(header)} ?? query.data?.{pk}?.toString()',hook_revision_guard="        const revision = context.expectedVersion;\n        if (!revision) throw new Error('Missing edit revision; reload before saving.');",hook_commit_context=', context: { recordKey: string; expectedVersion?: string }',hook_patch_request=f'{{ ...changes, {v}: revision }}',hook_revision_result=f', revision: saved.{v} ?? undefined')
 return {tid:(render(path,t).strip().split('/departments/',1)[1],render((server/'Templates/StandardCrud'/tpl).read_text(),t)) for tid,tpl,path in entries},schema
alloutputs={}
for name,s in [('A-original',base),('B-two-sections',two)]:
 files,schema=replay(s);alloutputs[name]=files;folder=out/name;folder.mkdir(exist_ok=True);(folder/'metadata.json').write_text(json.dumps(s,indent=2)+'\n');(folder/'schema-token.json').write_text(json.dumps(schema,indent=2)+'\n')
 for tid,(rel,content) in files.items():
  p=folder/'modules/departments'/rel;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(content)
  assert (ref/rel).is_file() and not any(k not in ('count','done','remaining','message') for k in pattern.findall(content)),(tid,rel)
 # Preserve actual reference popup bytes in sample module only, never generate them.
 for p in (ref/'popups').glob('*.tsx'):
  target=folder/'modules/departments/popups'/p.name;target.parent.mkdir(parents=True,exist_ok=True);shutil.copyfile(p,target)
 r05=files['R05'][1];assert '<style>' not in r05 and 'cg-departments-' not in r05 and r05.count('<BsPageColumn xl={6}>')==(1 if name=='A-original' else 2)
 assert len(re.findall(r'fieldName=',r05))==5
 print(name, '14 templates replayed; 2 popup reference files preserved; 5 controls; no generated CSS')
a,b=alloutputs.values();assert {tid for tid in a if a[tid][1]!=b[tid][1]}=={'R05','R09'}
assert 'searchFields: [83802, 83803, 83804]' in a['R02'][1] and 'label: "Department"' in a['R02'][1] and 'gridTitle: "Departments"' in a['R02'][1]
assert 'rowVersion: string' in a['R03'][1] and 'isActive: true' in a['R03'][1] and 'category: null' in a['R03'][1] and 'cityName: null' in a['R03'][1]
assert 'context.expectedVersion' in a['R09'][1] and 'rowVersion: revision' in a['R09'][1] and 'recordVersion: record.rowVersion' in a['R07'][1]
(out/'A-to-B.diff').write_text(''.join(''.join(difflib.unified_diff(a[tid][1].splitlines(True),b[tid][1].splitlines(True),fromfile='A/'+a[tid][0],tofile='B/'+b[tid][0])) for tid in sorted(a)))
(out/'REFERENCE-to-A.diff').write_text(''.join(''.join(difflib.unified_diff((ref/rel).read_text().splitlines(True),code.splitlines(True),fromfile='Reference/'+rel,tofile='A/'+rel)) for rel,code in a.values()))
# File inventory and counts: source-driven replay, not actual native outputs.
(out/'file-inventory.json').write_text(json.dumps([{'templateId':tid,'file':rel,'referenceSha256':hashlib.sha256((ref/rel).read_bytes()).hexdigest(),'controlledAsha256':hashlib.sha256(code.encode()).hexdigest(),'controlledBsha256':hashlib.sha256(b[tid][1].encode()).hexdigest(),'layoutOnlyChange':code!=b[tid][1]} for tid,(rel,code) in sorted(a.items())],indent=2)+'\n')
print('PASS layout-only delta is R05 DetailForm + R09 DetailHook; other 12 files unchanged; original reference not written')
