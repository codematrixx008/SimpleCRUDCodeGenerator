import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const included = [];
function walk(dir) { for (const item of fs.readdirSync(dir, { withFileTypes: true })) { const file=path.join(dir,item.name); if(item.isDirectory()) walk(file); else if(/\.(ts|tsx|css)$/.test(item.name)) included.push(file); } }
walk(root);
const missing=[];
for (const file of included) {
  const text = fs.readFileSync(file,'utf8').replace(/^\s*\/\/.*$/gm, '');
  const specs = [ ...text.matchAll(/\b(?:from|import)\s*(?:\(\s*)?['"]([^'"]+)['"]/g), ...text.matchAll(/@import\s+['"]([^'"]+)['"]/g) ].map(match=>match[1]);
  for(const spec of specs) {
    if(!spec.startsWith('.')) continue;
    const base=path.resolve(path.dirname(file),spec);
    const candidates=[base,base+'.ts',base+'.tsx',base+'.css',base+'.js',path.join(base,'index.ts'),path.join(base,'index.tsx')];
    if(!candidates.some(c=>fs.existsSync(c) && fs.statSync(c).isFile())) missing.push(`${path.relative(root,file)} => ${spec}`);
  }
}
console.log(`Checked ${included.length} local files; unresolved relative paths: ${missing.length}`);
if(missing.length) { console.error(missing.join('\n')); process.exitCode=1; }
