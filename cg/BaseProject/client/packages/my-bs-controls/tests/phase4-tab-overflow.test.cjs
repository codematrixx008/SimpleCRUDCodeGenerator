const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { loadLocalTypeScript } = require('./helpers/local-typescript-loader.cjs');
const filename = path.resolve(__dirname, '../src/navigation/useBsTabOverflow.ts');
// This harness executes the real hook with React/geometry doubles, not a rendered React tree.
function harness(width = 240, content = 480) {
  const slots = []; let cursor = 0, effects = [], activeIndex = 0;
  const root = { clientWidth: width };
  const tabs = [0, 120, 240, 360].map(x => ({offsetLeft:x,offsetWidth:120,getBoundingClientRect:()=>({left:x-viewport.scrollLeft,right:x+120-viewport.scrollLeft})}));
  const viewport = { clientWidth: width, scrollWidth: content, scrollLeft:0, children: tabs,
    getBoundingClientRect:()=>({left:0,right:viewport.clientWidth}), querySelector:()=>tabs[activeIndex],
    scrollBy({left}) { this.scrollLeft=Math.max(0, Math.min(this.scrollWidth-this.clientWidth,this.scrollLeft+left)); } };
  const react={useRef(value){const i=cursor++;return slots[i]??(slots[i]={current:value});},
    useState(value){const i=cursor++;if(!slots[i])slots[i]={value};return [slots[i].value,v=>{slots[i].value=typeof v==='function'?v(slots[i].value):v;}];},
    useCallback(fn){return fn;},useLayoutEffect(fn){effects.push(fn);}};
  const load=loadLocalTypeScript({react}); const {useBsTabOverflow}=load(filename);
  function render(){cursor=0;effects=[];const result=useBsTabOverflow('tabs');result.rootRef.current=root;result.viewportRef.current=viewport;effects.forEach(fn=>fn());return result;}
  function settle(){let result;for(let i=0;i<4;i++){result=render();viewport.clientWidth=result.position.overflow?root.clientWidth-60:root.clientWidth;}return render();}
  return {root,viewport,settle,active:i=>{activeIndex=i;}};
}
const originalWindow=global.window;
test.before(()=>{global.window={addEventListener(){},removeEventListener(){},matchMedia:()=>({matches:true})};});
test.after(()=>{global.window=originalWindow;});
test('both overflow strips independently scroll and preserve selection',()=>{
  const a=harness(),b=harness();let left=a.settle(),right=b.settle();assert.equal(left.position.overflow,true);assert.equal(right.position.overflow,true);
  assert.equal(left.position.left,false);assert.equal(left.position.right,true);
  left.shift(1);left.measure();left=a.settle();assert.ok(a.viewport.scrollLeft>0);assert.equal(b.viewport.scrollLeft,0);
  assert.equal(left.position.left,true);assert.equal(right.position.left,false);
  for(let i=0;i<4;i++)left.shift(1);left.measure();left=a.settle();assert.equal(left.position.right,false);
});
test('active tab change is revealed without snapping back after manual scroll',()=>{
  const h=harness();let v=h.settle();h.active(3);v=h.settle();assert.ok(h.viewport.scrollLeft>=300);
  v.shift(-1);v.measure();const manual=h.viewport.scrollLeft;h.settle();assert.equal(h.viewport.scrollLeft,manual);
});
test('resize to fit hides arrows and resets scroll offset',()=>{
  const h=harness();let v=h.settle();v.shift(1);h.root.clientWidth=600;h.viewport.clientWidth=600;h.viewport.scrollWidth=600;v=h.settle();assert.equal(v.position.overflow,false);assert.equal(h.viewport.scrollLeft,0);
});
