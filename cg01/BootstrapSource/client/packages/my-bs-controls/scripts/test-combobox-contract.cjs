/** Offline checks of editable combobox selection / filtering / lookup wiring. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const combobox = path.join(root,'src/components/controls/basecontrol/BsComboboxControl');
const lookup = path.join(root,'src/components/controls/basecontrol/BsEntityLookupControl');
function loadTypescript(p) {
  const js=ts.transpileModule(fs.readFileSync(p,'utf8'),{fileName:p,reportDiagnostics:true,
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
  assert.equal((js.diagnostics??[]).filter(x=>x.category===ts.DiagnosticCategory.Error).length,0);
  const out=new Module(p,module);out.filename=p;out.paths=module.paths;out._compile(js.outputText,p);
  return out.exports;
}
const {filterComboboxOptions,nextComboboxIndex,exactComboboxOption}=loadTypescript(path.join(combobox,'comboboxUtils.ts'));
const options=[
  {value:'Female',label:'Female'},
  {value:'Hidden',label:'Inactive',disabled:true},
  {value:'Male',label:'Male'},
  {value:'Other',label:'Other'}
];
let tests=0;
function check(title,fn){fn();tests++;console.log('PASS',title);}
check('typing Fe filters to Female',()=>assert.deepEqual(filterComboboxOptions(options,'Fe',false).map(x=>x.value),['Female']));
check('case insensitive/autocomplete partial',()=>assert.deepEqual(filterComboboxOptions(options,'OT',false).map(x=>x.value),['Other']));
check('arrow expands all regardless of typed query',()=>assert.equal(filterComboboxOptions(options,'Fe',true).length,4));
check('disabled option skipped with ArrowDown',()=>assert.equal(nextComboboxIndex(options,0,1),2));
check('ArrowUp wraps from first to last',()=>assert.equal(nextComboboxIndex(options,0,-1),3));
check('all-disabled options cannot be selected by keyboard',()=>assert.equal(nextComboboxIndex([{value:'x',label:'x',disabled:true}],-1,1),-1));
check('exact match can commit only registered option',()=>assert.equal(exactComboboxOption(options,' female ')?.value,'Female'));
check('free-text does not create a new selection',()=>assert.equal(exactComboboxOption(options,'custom gender'),undefined));
check('disabled record cannot be selected by exact match',()=>assert.equal(exactComboboxOption(options,'Inactive'),undefined));
check('empty text does not select an item',()=>assert.equal(exactComboboxOption(options,'  '),undefined));
const control=fs.readFileSync(path.join(combobox,'BsComboboxControl.tsx'),'utf8');
const entity=fs.readFileSync(path.join(lookup,'BsEntityLookupControl.tsx'),'utf8');
const types=fs.readFileSync(path.join(lookup,'types.ts'),'utf8');
check('Enter never submits enclosing form',()=>assert.match(control,/event\.key === 'Enter'[\s\S]*?event\.preventDefault\(\)/));
check('lookup dialog Enter guard applies only to its search input',()=>assert.match(entity,/event\.target===searchRef\.current/));
check('keyboard Tab closes without committing free-text',()=>assert.match(control,/event\.key === 'Tab'[\s\S]*?close\(\)/));
check('single bordered component supports integrated actions',()=>{assert.match(control,/bs-combobox-frame/);assert.match(control,/bs-combobox-trailing/);});
check('popup is portalled to avoid form-card clipping',()=>assert.match(control,/createPortal\([\s\S]*document\.body/));
check('combobox is opt-in so legacy dropdown remains default',()=>{assert.match(types,/inputMode\?: 'dropdown' \| 'combobox'/);assert.match(entity,/inputMode = 'dropdown'/)});
check('search-dialog browse action uses the approved Lucide List icon',()=>{assert.match(entity,/<List aria-hidden/);assert.match(entity,/bs-entity-lookup-browse/)});
// A reusable package test must not require an Employee form from its original host project.
check('lookup routes the opt-in combobox without changing the default picker',()=>assert.match(entity,/inputMode === 'combobox' \? <BsComboboxControl/));
check('filter-reset opt-out is honored by the package',()=>assert.match(entity,/if \(resetOnFilterChange && value !== ''\) onChange\(''\)/));
check('Edit sends recordId for name-valued lookups',()=>assert.match(entity,/recordId \?\? value/));
console.log(`Passed ${tests} combobox/lookup contract tests`);
