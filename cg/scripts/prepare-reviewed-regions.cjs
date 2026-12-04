// Maintainer tool: derive reviewed array boundaries from the pinned baseline AST.
// Not a production generator. Review changes to targets.json before committing.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const ts=require(path.join(path.dirname(process.env.TSC_PATH||require.resolve('typescript/bin/tsc')),'../lib/typescript.js'));
const file='Server/Templates/SmartOffice/targets.json';
const targets=JSON.parse(fs.readFileSync(file)).filter(t=>!t.region);
const inventory=JSON.parse(fs.readFileSync('tests/fixtures/generation/inventory-sources.json'));
const configs=[
 ['employee','employee.schema.ts','EMPLOYEE_FORM_SCHEMA',null,'EmployeeFormValues','../model/EmployeeModel','EMPLOYEE_FIELD_ADAPTERS'],
 ['phoneNumbers','phone.schema.ts','PHONE_FORM_SCHEMA','PHONE_FORM_FIELDS','PhoneFormValues','../model/PhoneModel'],
 ['addresses','address.schema.ts','ADDRESS_FORM_SCHEMA','ADDRESS_FORM_FIELDS','AddressFormValues','../model/AddressModel'],
 ['notes','note.schema.ts','NOTE_FORM_SCHEMA','NOTE_FORM_FIELDS','NoteValues','../model/NoteModel'],
 ['documents','document.schema.ts','DOCUMENT_FORM_SCHEMA','DOCUMENT_FORM_FIELDS','DocumentFormValues',null],
 ['appChoices','appChoice.schema.ts','APP_CHOICE_FORM_SCHEMA','APP_CHOICE_FORM_FIELDS','AppChoiceWrite','../model/AppChoiceModel'],
 ['appChoices','appChoice.schema.ts','CHOICE_TRANSLATION_SCHEMA','CHOICE_TRANSLATION_FIELDS','ChoiceTranslationValues',null],
 ['users','user.schema.ts','USER_FORM_SCHEMA','USER_FORM_FIELDS','UserFormValues','../model/UserModel'],
 ['users','userRole.schema.ts','USER_ROLE_FORM_SCHEMA','USER_ROLE_FORM_FIELDS','UserRoleValues','../model/UserRoleModel'],
 ['users','userSecurity.schema.ts','USER_SECURITY_SCHEMA','USER_SECURITY_FIELDS','UserSecurity','../model/UserSecurityModel'],
];
function val(n){if(ts.isStringLiteral(n)||ts.isNumericLiteral(n))return ts.isStringLiteral(n)?n.text:Number(n.text);if(n.kind===ts.SyntaxKind.TrueKeyword)return true;if(n.kind===ts.SyntaxKind.FalseKeyword)return false;if(n.kind===ts.SyntaxKind.NullKeyword)return null;if(ts.isArrayLiteralExpression(n))return n.elements.map(val);if(ts.isObjectLiteralExpression(n))return Object.fromEntries(n.properties.map(p=>[p.name.getText(),val(p.initializer)]));if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.AsteriskToken)return val(n.left)*val(n.right);throw Error(n.getText());}
const guardKeys=['ControlType','ComponentType','SourceKey','ActionKey','ChoiceGroup','ChoiceValueMode','Options','OptionDependsOn','IsReadOnly','IsDisabled','PhysicalColumnName','ResetOnFilterChange','RetainCurrentOption','OptionColumns','OptionLoadingMode','OptionSearchMode'];
for(const [module,name,schemaExport,fieldsExport,modelType,modelImport,adaptersExport] of configs){
 const relativePath=`client/src/modules/${module}/config/${name}`,source=inventory.find(x=>x.path===relativePath).source;
 const sf=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true);assert.equal(sf.parseDiagnostics.length,0);
 const vars=sf.statements.filter(ts.isVariableStatement).flatMap(s=>s.declarationList.declarations);
 const array=vars.find(v=>v.name.getText()===schemaExport).initializer;assert(ts.isArrayLiteralExpression(array));
 const guards=[],virtualFields=[],expressions=[],externalOptionFields=[],modelFields=[],allowedSources=new Set(),allowedActions=new Set(),allowedChoiceGroups=new Set();let tableId;
 const adapters=adaptersExport?vars.find(v=>v.name.getText()===adaptersExport).initializer.properties.map(p=>p.name.getText()):[];
 for(const e of array.elements){
  const obj=Object.fromEntries(e.properties.map(p=>[p.name.getText(),p.initializer]));const field=val(obj.ColumnName);modelFields.push(field);
  if(obj.IsVirtual){virtualFields.push({fieldName:field,properties:Object.fromEntries(Object.entries(obj).map(([k,v])=>[k,val(v)]))});continue;}
  tableId??=val(obj.TableId);assert.equal(val(obj.TableId),tableId);
  const exactSecurity=schemaExport==='USER_SECURITY_SCHEMA'||schemaExport==='USER_FORM_SCHEMA'||schemaExport==='USER_ROLE_FORM_SCHEMA';
  const properties={};for(const k of exactSecurity?Object.keys(obj):guardKeys){if(!obj[k])continue;let value;try{value=val(obj[k]);}catch{
   const expr=obj[k].getText();
   if(expr==='PHONE_TYPE_OPTIONS'||expr==='ADDRESS_TYPE_OPTIONS')value=val(vars.find(v=>v.name.getText()===expr).initializer.expression);
   else if(expr.startsWith('EMPLOYEE_CHOICE_GROUPS.'))value=val(vars.find(v=>v.name.getText()==='EMPLOYEE_CHOICE_GROUPS').initializer.expression.properties.find(p=>p.name.getText()===expr.split('.')[1]).initializer);
   else if(expr==='Object.entries(languages).map(([Value, Label]) => ({ Value, Label }))')value=[{Value:'en',Label:'English'},{Value:'hi',Label:'हिंदी'}];
   else throw Error(expr);
   expressions.push({fieldName:field,property:k,expression:expr});
  }properties[k]=value;}
  for(const k of ['SourceKey','ActionKey','ChoiceGroup'])if(properties[k])({SourceKey:allowedSources,ActionKey:allowedActions,ChoiceGroup:allowedChoiceGroups}[k]).add(properties[k]);
  if(['RAD','CMB'].includes(properties.ControlType)&&!properties.SourceKey&&!properties.ChoiceGroup&&!properties.Options)externalOptionFields.push(field);
  // Guard companion-sensitive values and identities. Other settings remain metadata driven.
  const guard={fieldName:field,columnId:val(obj.ColumnId),properties,exact:exactSecurity};
  if(schemaExport==='USER_SECURITY_SCHEMA'&&field==='isActive')guard.placement={baseHeader:'Active',baseLabelKey:'Active',header:'Account active',labelKey:'AccountActive'};
  if(schemaExport==='USER_SECURITY_SCHEMA'&&field==='activatedUtc')guard.placement={baseHeader:'Activated',baseLabelKey:'ActivatedUtc',header:'Activated on',labelKey:'ActivatedUtc'};
  guards.push(guard);
 }
 targets.push({tableId,relativePath,modelType,modelImport,schemaExport,fieldsExport,adaptersExport,modelFields,allowedSources:[...allowedSources],allowedActions:[...allowedActions],allowedChoiceGroups:[...allowedChoiceGroups],externalOptionFields,region:{sourceHash:crypto.createHash('sha256').update(source).digest('hex'),start:array.getStart(sf),length:array.getWidth(sf),guards,virtualFields,expressions,adapterFields:adapters}});
}
fs.writeFileSync(file,JSON.stringify(targets,null,2)+'\n');console.log(`Prepared ${configs.length} reviewed region contracts; UserSecurity uses exact read-only contract and explicit placement labels.`);
