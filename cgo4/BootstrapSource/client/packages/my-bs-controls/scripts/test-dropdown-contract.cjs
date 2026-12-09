/* Dependency-light contract tests: TypeScript is a dev dependency of the library. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const Module=require('node:module');
const ts=require('typescript');
const source=fs.readFileSync(path.resolve(__dirname,'../src/dropdown/registry.ts'),'utf8');
const js=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
const filename=path.resolve(__dirname,'registry.js');const m=new Module(filename,module);m.filename=filename;m.paths=module.paths;m._compile(js,filename);
const {createBsDropdownRegistry,bsDropdownOptions,bsMergeBatchFilters,bsFilterParent}=m.exports;
let count=0;
function check(name,callback){callback();count++;console.log('PASS',name);}
check('extensibility: custom registration',()=>{
  const custom=async()=>[];const registry=createBsDropdownRegistry({countryApi:custom});
  assert.equal(registry.countryApi,custom);
});
check('id-valued entities',()=>assert.deepEqual(bsDropdownOptions([{id:4,text:'IT'}],{sourceType:'batch'}),[{value:'4',label:'IT',disabled:false}]));
check('string-valued AppChoices',()=>assert.equal(bsDropdownOptions([{id:2,value:'Female',text:'Female'}],{sourceType:'appChoice',valueMode:'name'})[0].value,'Female'));
check('different keys coalesce',()=>assert.deepEqual(bsMergeBatchFilters([{key:'state',filters:{}},{key:'company',filters:{}}]),{}));
check('single parent filter',()=>assert.deepEqual(bsMergeBatchFilters([{key:'city',filters:{stateId:5}}]),{city:{stateId:5}}));
check('same-key union of two parent ids',()=>assert.deepEqual(bsMergeBatchFilters([{key:'city',filters:{stateId:5}},{key:'city',filters:{stateId:8}}]),{city:{stateIds:[5,8]}}));
check('mixed filtered and unfiltered uses unrestricted data',()=>assert.deepEqual(bsMergeBatchFilters([{key:'city',filters:{stateId:5}},{key:'city',filters:{}}]),{}));
check('separate city options by ParentId',()=>assert.deepEqual(bsFilterParent([{id:11,text:'Pune',parentKey:'state',parentId:5},{id:12,text:'Bengaluru',parentKey:'state',parentId:8}],'state',5).map(x=>x.id),[11]));
check('other relational key unchanged',()=>assert.deepEqual(bsFilterParent([{id:1,text:'Mumbai',parentKey:'company',parentId:12},{id:2,text:'Pune',parentKey:'company',parentId:13}],'company',13).map(x=>x.id),[2]));
console.log(`Passed ${count} dropdown contract tests`);

// Runtime batch queue test, using minimal hook mocks (no browser or React dependency needed).
async function runQueueTests() {
  const mockReact={
    createContext:()=>({}),useCallback:fn=>fn,useMemo:fn=>fn(),
    useRef:initial=>({current:initial}),useContext:()=>null,
  };
  const runtimeName=path.resolve(__dirname,'../src/dropdown/BsDropdownSourceProvider.tsx');
  const compiled=ts.transpileModule(fs.readFileSync(runtimeName,'utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX},
  }).outputText;
  const runtimeModule=new Module(runtimeName,module);runtimeModule.filename=runtimeName;runtimeModule.paths=module.paths;
  runtimeModule.require=specifier=>{
    if(specifier==='react')return mockReact;
    if(specifier==='react/jsx-runtime')return {jsx:(type,props)=>({type,props})};
    if(specifier==='./registry')return m.exports;
    return require(specifier);
  };
  runtimeModule._compile(compiled,runtimeName);
  const {BsDropdownSourceProvider}=runtimeModule.exports;
  let calls=[];
  const loader=async(keys,filters)=>{
    calls.push({keys,filters});
    return {state:[{id:5,text:'Maharashtra'}],city:[
      {id:11,text:'Pune',parentKey:'state',parentId:5},
      {id:12,text:'Bengaluru',parentKey:'state',parentId:8},
    ]};
  };
  const view=BsDropdownSourceProvider({batchLoader:loader,loaders:{custom:async()=>[{id:'X',text:'Custom'}]},children:null});
  const runtime=view.props.value;
  const a=new AbortController(),b=new AbortController(),c=new AbortController();
  const promises=[
    runtime.loadBatchItem('state',{},a.signal),
    runtime.loadBatchItem('city',{stateId:5},b.signal),
    runtime.loadBatchItem('city',{stateId:8},c.signal),
  ];
  const [state,city1,city2]=await Promise.all(promises);
  assert.equal(calls.length,1);
  assert.deepEqual(calls[0],{keys:['state','city'],filters:{city:{stateIds:[5,8]}}});
  assert.equal(state[0].text,'Maharashtra');
  assert.equal(city1.length,2);assert.equal(city2.length,2);
  check('provider batches independent keys and merges city parents',()=>assert.equal(calls.length,1));
  const custom=await runtime.loadSource('custom',{sourceKey:'any',signal:new AbortController().signal,filters:{}});
  check('registered custom loader runs without library edits',()=>assert.equal(custom[0].text,'Custom'));
  const aborted=new AbortController();aborted.abort();
  const ignored=await runtime.loadBatchItem('city',{},aborted.signal);
  check('aborted requests do not invoke the batch API',()=>{assert.deepEqual(ignored,[]);assert.equal(calls.length,1)});
  console.log(`Passed ${count} total dropdown contract tests`);
}
runQueueTests().catch(error=>{console.error(error);process.exitCode=1;});
