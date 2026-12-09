const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { JSDOM } = require('jsdom');
const React = require('react');
const { createRoot } = require('react-dom/client');

const root = path.resolve(__dirname, '..');
const compiled = buildSync({
  absWorkingDir: root,
  stdin: { contents: [
    "export * from './src/framework/data/api/apiFailure';",
    "export * from './packages/my-bs-controls/src/page-framework/reliability/BsErrorBoundary';",
    "export * from './src/framework/diagnostics/reportClientError';",
    "export { setAccountUserId } from './src/framework/userContext/accountSession';",
    "export { useBsEntityCreate } from './packages/my-bs-controls/src/page-framework/entity/useBsEntityCreate';",
  ].join('\n'), resolveDir: root, loader: 'ts' },
  bundle: true, platform: 'node', format: 'cjs', write: false,
  external: ['react', 'react-dom', 'react/jsx-runtime'], loader: { '.css': 'empty' }, jsx: 'automatic',
}).outputFiles[0].text;
const bundled = { exports: {} };
new Function('module', 'exports', 'require', compiled)(bundled, bundled.exports, require);
const { normalizeApiFailure, failureMessage, responseFailure, apiFailureError,
  BsErrorBoundary, reportClientError, installBrowserErrorReporting, setAccountUserId, useBsEntityCreate } = bundled.exports;

test('CRUD and Problem Details preserve field errors, localized issue parameters, and references', () => {
  const result = normalizeApiFailure({ status: 422, data: { error: 'Correct fields', code: 'VALIDATION_FAILED',
    traceId: 'abc', errors: { email: ['Required', 'Invalid'] }, issues: [{ field: 'email', code: 'required', params: { max: 50 } }] } });
  assert.equal(result.status, 422); assert.equal(result.errors.email, 'Required Invalid');
  assert.equal(result.issues[0].params.max, 50); assert.equal(result.traceId, 'abc');
  assert.equal(normalizeApiFailure({status:400,data:{title:'Validation failed',detail:'Correct it'}}).message,'Correct it');
});
test('GridId exact Code/Message and custom RTK error adapters retain metadata', () => {
  const failure = normalizeApiFailure({status:422,data:{Code:'INVALID_GRID_QUERY',Message:'Invalid filter',TraceId:'grid-1'}});
  assert.equal(failure.code,'INVALID_GRID_QUERY'); assert.equal(failure.message,'Invalid filter');
  const adapted = normalizeApiFailure({status:'CUSTOM_ERROR',error:'Conflict',data:{status:409,code:'ROW_VERSION_CONFLICT',traceId:'row-1'}});
  assert.equal(adapted.status,409); assert.equal(adapted.traceId,'row-1');
});
test('cancellation, timeout and connectivity are distinct', () => {
  assert.equal(normalizeApiFailure(new DOMException('Aborted','AbortError')).category,'cancelled');
  assert.equal(normalizeApiFailure({status:'TIMEOUT_ERROR'}).category,'timeout');
  assert.equal(normalizeApiFailure(new TypeError('fetch failed')).category,'network');
  assert.equal(normalizeApiFailure({status:'CUSTOM_ERROR',data:{category:'network'}}).category,'network');
  assert.match(normalizeApiFailure({status:'TIMEOUT_ERROR'}).message,/whether the operation completed/);
});
test('empty, malformed and proxy HTML error bodies remain safe and use reference header', async () => {
  for (const body of ['', '<html>private server dump</html>', '{broken']) {
    const response = new Response(body, {status:503,headers:{'X-Request-ID':'proxy-1'}});
    const failure = await responseFailure(response);
    assert.equal(failure.status,503); assert.equal(failure.traceId,'proxy-1');
    assert.ok(!failure.message.includes('private server dump'));
  }
});
test('preparsed responses and reference display do not read a body twice or duplicate suffix', async () => {
  const response = new Response('{"Code":"NO","Message":"Unavailable"}', {status:403,headers:{'X-Request-ID':'header-1'}});
  const body = await response.json();
  const failure = await responseFailure(response,body);
  assert.equal(failure.traceId,'header-1');
  const error = apiFailureError(failure);
  assert.equal(error.status,403); assert.equal(failureMessage(error),'Unavailable (Reference: header-1)');
});
test('hosted render boundary isolates error, calls reporting hook, and recovers on retry', async () => {
  const dom = new JSDOM('<div id="root"></div>',{url:'http://localhost'});
  global.window=dom.window; global.document=dom.window.document;
  global.IS_REACT_ACT_ENVIRONMENT=true;
  const root = createRoot(document.getElementById('root'));
  let throwing=true, reported=0;
  function Broken() { if(throwing)throw Error('private stack must not be displayed'); return React.createElement('p',null,'Recovered'); }
  const original=console.error; console.error=()=>{};
  try {
    await React.act(async()=>root.render(React.createElement('div',null,
      React.createElement('span',null,'Surrounding page'),
      React.createElement(BsErrorBoundary,{scopeKey:'one',onError:()=>reported++},React.createElement(Broken)))));
    assert.match(document.body.textContent,/Surrounding page/); assert.match(document.body.textContent,/Retry/);
    assert.ok(!document.body.textContent.includes('private stack')); assert.equal(reported,1);
    throwing=false;
    await React.act(async()=>document.querySelector('button').click());
    assert.match(document.body.textContent,/Recovered/);
  } finally { await React.act(async()=>root.unmount()); console.error=original; dom.window.close(); }
});
test('browser reporting deduplicates and ignores already classified API errors', async () => {
  const dom=new JSDOM('',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;
  const original=global.fetch;const requests=[];
  global.fetch=async(input,init)=>{
    const url=String(input);
    if(url.includes('antiforgery'))return Response.json({token:'test-token'});
    requests.push({url,init});return Response.json({traceId:'client-1'},{status:202});
  };
  const remove=installBrowserErrorReporting();setAccountUserId(1);
  try {
    reportClientError(Error('Unique render failure'));
    await new Promise(resolve=>setTimeout(resolve,20));
    reportClientError(Error('Unique render failure'));
    const event=new window.Event('unhandledrejection');Object.defineProperty(event,'reason',{value:{status:500,code:'SERVER_ERROR'}});window.dispatchEvent(event);
    await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(requests.length,1);assert.match(requests[0].url,/client-errors/);
    assert.ok(!JSON.parse(requests[0].init.body).userId);
    let rejected=0;global.fetch=async()=>{rejected++;throw new TypeError('network unavailable');};
    reportClientError(Error('Reporting transport failed'));
    await new Promise(resolve=>setTimeout(resolve,20));
    for(let i=0;i<10;i++)reportClientError(Error('Reporting transport failed'));
    await new Promise(resolve=>setTimeout(resolve,20));
    assert.equal(rejected,1,'reporting failures must not retry or recursively report');
  } finally { remove();setAccountUserId(0);global.fetch=original;dom.window.close(); }
});

test('existing managed create form preserves draft values on server failure without retrying writes', async () => {
  const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost'});global.window=dom.window;global.document=dom.window.document;
  global.IS_REACT_ACT_ENVIRONMENT=true;
  let form, writes=0;
  function Harness() {
    form=useBsEntityCreate({sessionKey:'logging-draft',initial:{name:''},schema:[{field:'name',fieldName:'name',kind:'text'}],invalid:()=>{},
      commit:{kind:'repository',create:async()=>{writes++;return {ok:false,message:'Server failed',errors:{name:'Server rejection'}};}}});
    return React.createElement('span',null,form.values.name);
  }
  const root=createRoot(document.getElementById('root'));
  try {
    await React.act(async()=>root.render(React.createElement(Harness)));
    await React.act(async()=>form.setValue('name','Unsaved Employee'));
    let result;await React.act(async()=>{result=await form.save();});
    assert.equal(result,false);assert.equal(form.values.name,'Unsaved Employee');assert.equal(form.isDirty,true);assert.equal(writes,1);
    assert.equal(form.errors.name,'Server rejection');
  } finally {await React.act(async()=>root.unmount());dom.window.close();}
});
