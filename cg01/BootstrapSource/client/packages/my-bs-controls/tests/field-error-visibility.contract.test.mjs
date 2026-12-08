import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const root = fileURLToPath(new URL('../../../', import.meta.url));
const source = file => fs.readFileSync(path.join(root,file),'utf8');
const lib = 'packages/my-bs-controls/src/components/controls/basecontrol/';
const ctx = { value:null };
const fakeReact = {
  createContext(value) { ctx.value = value; return { Provider:'TEST_PROVIDER', value }; },
  useContext(value) { return ctx.value ?? value.value; },
  useMemo(factory) { return factory(); },
  useId() { return 'test-id'; },
  useRef(value) { return {current:value}; },
};
const jsx = (type,props) => ({ type,props: props ?? {} });
function loadTsx(file,mocks={}) {
  const js=ts.transpileModule(source(file),{fileName:file,compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  const module={exports:{}};
  const importer=name => {
    if(name==='react')return {...fakeReact,default:fakeReact};
    if(name==='react/jsx-runtime')return {jsx,jsxs:jsx,Fragment:'FRAGMENT'};
    if(name==='clsx')return (...parts)=>parts.flat().filter(Boolean).join(' ');
    if(name in mocks)return mocks[name];
    throw new Error('Unmocked import: '+name+' from '+file);
  };
  vm.runInNewContext('(function(require,module,exports){'+js+'\n})',{},{filename:file})(importer,module,module.exports);
  return module.exports;
}
const defaultsFile=lib+'BsCommon/BsControlConfig.tsx';
const {BsControlProvider,useBsControlDefaults}=loadTsx(defaultsFile, {'./BsAutoComplete':loadTsx(lib+'BsCommon/BsAutoComplete.ts'), './BsKeyboard':loadTsx(lib+'BsCommon/BsKeyboard.ts')});
assert.equal(useBsControlDefaults().showErrorMessages,true,'library fallback remains unchanged outside app');
const app=BsControlProvider({defaults:{showErrorMessages:false},children:null}).props.value;
assert.equal(app.showErrorMessages,false,'app default false');
ctx.value=app;
const inherited=BsControlProvider({defaults:{fieldChrome:'profile',reserveMessageSpace:false},children:null}).props.value;
assert.equal(inherited.showErrorMessages,false,'section with no override inherits app setting');
ctx.value=inherited;
const sectionOn=BsControlProvider({defaults:{showErrorMessages:true},children:null}).props.value;
assert.equal(sectionOn.showErrorMessages,true,'section explicit true overrides app false');
ctx.value=sectionOn;
const sectionOff=BsControlProvider({defaults:{showErrorMessages:false},children:null}).props.value;
assert.equal(sectionOff.showErrorMessages,false,'nested explicit false overrides section true');
ctx.value=app;
const appOn=BsControlProvider({defaults:{showErrorMessages:true},children:null}).props.value;
assert.equal(appOn.showErrorMessages,true,'checkbox ON propagates to descendants');
ctx.value=appOn;
const inheritedOn=BsControlProvider({defaults:{fieldChrome:'profile'},children:null}).props.value;
assert.equal(inheritedOn.showErrorMessages,true,'section re-inherits changed app setting');
let hiddenField;
const {BsFieldWrapper}=loadTsx(lib+'BsCommon/BsFieldWrapper.tsx',{
  './BsControlConfig':{useBsControlDefaults},
  '../../../../forms/SchemaFormContext':{useSchemaFieldHidden:name=>hiddenField!==undefined && name===hiddenField},
});
function strings(tree){
  if(tree==null||typeof tree==='boolean')return '';
  if(Array.isArray(tree))return tree.map(strings).join(' ');
  if(typeof tree==='string')return tree;
  if(typeof tree==='object')return strings(tree.props?.children);
  return String(tree);
}
function countErrorNode(tree){
  if(tree==null||typeof tree!=='object')return 0;
  if(Array.isArray(tree))return tree.reduce((n,x)=>n+countErrorNode(x),0);
  return Number(tree.props?.role==='alert')+countErrorNode(tree.props?.children);
}
function testRender(setting,fieldOverride,legacyOverride){
  ctx.value={...inherited,showErrorMessages:setting};
  return BsFieldWrapper({id:'test-last-name',label:'Last Name',fieldName:'lastName',required:true,errorText:'Last Name is required',showErrorMessages:fieldOverride,profileField:legacyOverride===undefined?undefined:{name:'lastName',showErrorMessage:legacyOverride},children:jsx('input',{})});
}
assert.equal(countErrorNode(testRender(false)),0,'app off hides inline errors');
assert.equal(countErrorNode(testRender(true)),1,'app on displays inline errors');
assert.equal(countErrorNode(testRender(false,true)),1,'control true overrides app false');
assert.equal(countErrorNode(testRender(true,false)),0,'control false overrides app true');
assert.equal(countErrorNode(testRender(false,undefined,true)),1,'legacy profile override preserved');
assert.equal(countErrorNode(testRender(true,false,true)),0,'explicit control override wins over legacy override');
assert.match(strings(testRender(true)),/Last Name is required/);
assert.doesNotMatch(strings(testRender(false)),/Last Name is required/);
hiddenField='lastName';
assert.equal(testRender(true).props.hidden,true,'The profile root hides the entire field');
assert.equal(countErrorNode(testRender(true)),1,'Hiding retains the field error node');
for(const layout of ['horizontal','vertical']){
  ctx.value={...app,fieldChrome:'standard',layout};
  assert.equal(BsFieldWrapper({fieldName:'lastName',label:'Last Name'}).props.hidden,true);
}
hiddenField=undefined;
assert.equal(testRender(true).props.hidden,false,'Fields without a hidden flag remain visible');
// Application wiring and module forms: no local forced error-message setting.
const appCode=source('src/app/providers/AppRuntimeProviders.tsx');
assert.match(appCode, /BsControlProvider defaults=\{resolveFormControlDefaults\(core\.formPreferences\)\}/);
const { DEFAULT_FORM_PREFERENCES, resolveFormControlDefaults } = loadTsx('src/framework/state/formPreferences.ts');
assert.equal(DEFAULT_FORM_PREFERENCES.showErrorMessages, false);
for (const showErrorMessages of [false, true]) {
  const defaults = resolveFormControlDefaults({ ...DEFAULT_FORM_PREFERENCES, showErrorMessages });
  assert.equal(defaults.showErrorMessages, showErrorMessages, 'actual account preference reaches control defaults');
}
// Verify the form that ships in this Employee baseline.
for(const [module,name] of [['employee','Employee']]){
  const form=source(`src/modules/${module}/form/${name}DetailForm.tsx`);
  assert.match(form,/<BsFieldScope\s+(?:schema=\{[^}]*\}\s+)?controls=\{\{[^}]*fieldChrome:\s*'profile'/s,`${name} retains profile rendering`);
  assert.doesNotMatch(form,/useBsShowValidationMessages\(|showErrorMessages\s*:/,`${name} must inherit global setting`);
}
// Exercise the actual native adapter against both application preference values.
const {useBsNativeField}=loadTsx('packages/my-bs-controls/src/validation/adapters/useBsNativeField.ts',{
  './useBsValidatedControl':{useBsValidatedControl:()=>({invalid:true,error:'Required field',blur(){},observe(){}})},
  '../../components/controls/basecontrol/BsCommon/BsControlConfig':{useBsControlDefaults},
});
ctx.value={...app,showErrorMessages:false};
const nativeOff=useBsNativeField({fieldName:'lastName'});
assert.equal(nativeOff.invalid,true,'native error state preserved when hidden');
assert.equal(nativeOff.errorText,'Required field','raw error remains available');
assert.equal(nativeOff.visibleErrorText,undefined,'native message hidden by app');
assert.equal(nativeOff.descriptionId,undefined,'native hidden error does not create invalid aria link');
ctx.value={...app,showErrorMessages:true};
const nativeOn=useBsNativeField({fieldName:'lastName'});
assert.equal(nativeOn.visibleErrorText,'Required field','native inherits app ON');
assert.equal(nativeOn.descriptionId,'field-lastName-error');
assert.equal(useBsNativeField({fieldName:'lastName',showErrorMessages:false}).visibleErrorText,undefined,'native explicit false wins');
assert.equal(useBsNativeField({fieldName:'lastName',showErrorMessages:true}).descriptionId,'field-lastName-error','native explicit true wins');
const native=source('packages/my-bs-controls/src/validation/adapters/useBsNativeField.ts');
assert.match(native,/options\.showErrorMessages \?\? defaults\.showErrorMessages/);
assert.match(native,/visibleErrorText:showErrorMessages \? validation\.error : undefined/);
assert.match(native,/invalid:validation\.invalid/,'invalid state persists while message is hidden');
for(const name of ['BsCheckboxControl/BsCheckboxControl.tsx','BsRadioButtonControl/BsRadioButtonControl.tsx']){
  const code=source(lib+name);
  assert.match(code,/showError \&\& errorText/);
  assert.match(code,/!hasError \&\& `\$\{inputId\}-help`/,'no aria references to unrendered help text');
}
console.log('PASS FV01-FV05: app/provider, section/control override, red-border semantics, native adapter, checkbox/radio a11y');

// Phase 2: profile field descriptions must be rendered, not silently discarded.
ctx.value={...inherited,showErrorMessages:true};
const profileHelp=BsFieldWrapper({id:'help-id',fieldName:'name',label:'Name',helpText:'Helpful text'});
assert.match(strings(profileHelp),/Helpful text/);
const profileSuccess=BsFieldWrapper({id:'success-id',fieldName:'name',helpText:'Old help',successText:'Saved'});
assert.match(strings(profileSuccess),/Saved/);
assert.doesNotMatch(strings(profileSuccess),/Old help/);
const profileError=BsFieldWrapper({id:'error-id',fieldName:'name',helpText:'Help',successText:'Saved',errorText:'Required'});
assert.match(strings(profileError),/Required/);
assert.doesNotMatch(strings(profileError),/Help|Saved/);
assert.equal(countErrorNode(profileError),1);
console.log('PASS Phase 2 profile help/success/error priority');
const phase2Binding=source(lib+'BsCommon/BsFormBinding.tsx');
assert.match(phase2Binding,/const visibleDescription = !error && Boolean\(props\.successText \|\| props\.helpText\)/);
assert.match(phase2Binding,/visibleError \|\| visibleDescription \? `\$\{id\}-desc`/);
