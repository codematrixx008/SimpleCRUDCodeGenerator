/** Generic 12-track layout: executable JSX contracts without a browser or npm install. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const ts = require('typescript');
const source = readFileSync(new URL('../src/page-framework/layout/BsPageColumns.tsx', import.meta.url), 'utf8');
const css = readFileSync(new URL('../src/page-framework/layout/BsPageColumns.css', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { fileName:'BsPageColumns.tsx', compilerOptions:{ target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX } }).outputText;
const exports = {};
const module = {exports};
const jsx = (type, props) => ({type, props});
new Function('require','module','exports',js)(name => name === 'react/jsx-runtime'
  ? {jsx,jsxs:jsx} : name === './BsPageColumns.css'
  ? {} : assert.fail(`unexpected import ${name}`), module, exports);
const {BsPageColumns,BsPageColumn} = module.exports;
function parent(p) {return BsPageColumns({children:'child', ...p}).props;}
function child(p) {return BsPageColumn({children:'child', ...p}).props;}
assert.equal(parent({layout:'grid'}).className, 'bs-page-columns bs-page-columns--grid');
assert.equal(parent({layout:'grid', gap:'5px'}).style['--bs-page-columns-gap'], '5px');
assert.equal(parent({layout:'grid'}).style, undefined);
assert.equal(parent({layout:'two-column'}).className, 'bs-page-columns');
assert.equal(parent({}).className, 'bs-page-columns');
assert.equal(parent({ratio:'60:40'})['data-bs-page-ratio'], '60:40');
assert.equal(parent({layout:'existing', className:'old-css'}).className, 'old-css');
assert.equal(parent({layout:'existing',gap:'5px'}).style, undefined);
assert.equal(parent({layout:'grid'})['data-bs-page-collapse'], undefined);
const d = child({});
assert.equal(d.className,'bs-page-column');
assert.deepEqual(Object.values(d.style), [12,12,12,12,12]);
const v = child({span:4,sm:6,md:8,lg:3,xl:2,className:'my-class'});
assert.equal(v.className,'bs-page-column my-class');
assert.deepEqual(Object.values(v.style),[4,6,8,3,2]);
assert.deepEqual(Object.values(child({span:3,md:6}).style),[3,3,6,6,6]);
assert.deepEqual(Object.values(child({span:3,xl:8}).style),[3,3,3,3,8]);
for(const breakpoint of ['base','sm','md','lg','xl']) assert.match(css,new RegExp('grid-column: span var\\(--bs-page-column-'+breakpoint));
for(const breakpoint of [576,768,992,1200]) assert.ok(css.includes(`@media (min-width: ${breakpoint}px)`));
assert.match(css,/grid-template-columns: repeat\(12, minmax\(0, 1fr\)\)/);
assert.match(css,/data-bs-page-collapse="tablet"/);
assert.match(css,/data-bs-page-ratio="60:40"/);
console.log('PASS generic 12-track grid: default 12, 4+8, 3x4, responsive inheritance, two-column/existing compatibility');
