const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(path.join(path.dirname(process.env.TSC_PATH || require.resolve('typescript/bin/tsc')), '../lib/typescript.js'));
const code = ts.transpileModule(fs.readFileSync('src/model/generationDiff.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText;
const m={exports:{}}; new Function('exports','module',code)(m.exports,m);
const {diffSource}=m.exports;
for(const [a,b] of [['one\ntwo\nthree','one\nnew\nthree'],['',''],['a\na\nb','a\nb\na'],['x\r\ny\r\n','x\ny\n'],['a','b\nc'],['a\n','a']]){
 const d=diffSource(a,b);
 assert.equal(d.filter(l=>l.kind!=='added').map(l=>l.text).join('\n'),a.replace(/\r\n/g,'\n'));
 assert.equal(d.filter(l=>l.kind!=='removed').map(l=>l.text).join('\n'),b.replace(/\r\n/g,'\n'));
}
assert.equal(diffSource('a\nb','a\nc').filter(l=>l.kind==='added').length,1);
assert.equal(diffSource('a\nb','a\nc').filter(l=>l.kind==='removed').length,1);
assert.equal(diffSource('a\n'.repeat(2000),'b\n'.repeat(2000)),null);
console.log('PASS line diff: reconstruction, line ending normalization, repeated lines, insert/delete and size limit');
