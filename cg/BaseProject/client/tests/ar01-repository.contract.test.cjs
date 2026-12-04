const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const baseline = require('./fixtures/ar02-source-repository.json');
const root = path.resolve(__dirname, '../..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8').replace(/\r\n/g, '\n');
const api = 'server/ptsOffice.Api/';
const norm = value => value.replace(/\s+/g, '');
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]);

test('AR01: all 30 flat canonical interfaces match approved AR-02 source signatures', () => {
  assert.equal(baseline.repositories.length, 30);
  let total = 0;
  for (const r of baseline.repositories) {
    const text = read(r.interfaceFile);
    const body = text.match(new RegExp(`public interface I${r.name}Repository\\s*\\{([^]*?)\\n\\}`))?.[1];
    assert.ok(body, r.name);
    const methods = body.replace(/\/\/[^\n]*/g, '').split(';').filter(x => x.trim()).map(x => norm(x) + ';').sort();
    assert.deepEqual(methods, r.signatures, r.name);
    total += methods.length;
  }
  assert.equal(total, 141);
});

test('AR01: repository method bodies match reviewed AR-02 source snapshots', () => {
  let count = 0;
  for (const r of baseline.repositories) {
    for (const m of r.methods) {
      const text = read(m.file);
      const begin = text.indexOf('    ' + m.start);
      assert.notEqual(begin, -1, `${r.name}: ${m.start}`);
      const after = begin + 4 + m.start.length;
      const tail = text.slice(after);
      const end = /^\s*=>/.test(tail) ? /;[ \t]*(?=\n|$)/.exec(tail) : /^    \}[ \t]*(?=\n|$)/m.exec(tail);
      assert.ok(end, m.start);
      const actual = text.slice(begin, after + end.index + end[0].length);
      assert.equal(crypto.createHash('sha256').update(actual).digest('hex'), m.sha256, m.start);
      count++;
    }
  }
  assert.equal(count, baseline.repositories.reduce((sum,r)=>sum+r.methods.length,0));
});

test('AR01: primary DI registered once, one line; only Account and Grid keep shared concrete aliases', () => {
  const program = read(api+'Program.cs');
  const regs = [...program.matchAll(/builder\.Services\.AddScoped<([^>]+)>\(([^;]*?)\);/g)];
  for (const r of baseline.repositories) {
    const primary = 'I'+r.name+'Repository';
    const impl = r.name+'Repository';
    const matching = regs.filter(m => m[1].split(',')[0].trim().split('.').at(-1)===primary);
    assert.equal(matching.length, 1, primary);
    const m = matching[0];
    assert.doesNotMatch(m[0], /\n/, primary);
    const aliases = baseline.exceptions[impl];
    if (aliases) {
      assert.match(m[2], new RegExp(`GetRequiredService<[^>]*${impl}>\\(\\)`));
      assert.equal(regs.filter(x=>x[1].split('.').at(-1)===impl && x[2]==='').length,1);
      for (const alias of aliases) {
        const a = regs.filter(x=>x[1].split('.').at(-1)===alias);
        assert.equal(a.length,1);
        assert.match(a[0][2],new RegExp(`GetRequiredService<[^>]*${impl}>\\(\\)`));
      }
    } else {
      assert.equal(m[1].split(',')[1].trim().split('.').at(-1),impl);
      assert.equal(m[2],'');
      assert.equal(regs.filter(x=>x[1].split('.').at(-1)===impl && !x[1].includes(',')).length,0);
    }
  }
});

test('AR01: all former contracts retired in production and each implementation has its primary interface', () => {
  const retired = new RegExp('\\b(?:'+baseline.retiredContracts.join('|')+')\\b');
  for (const file of walk(path.join(root,api)).filter(x=>x.endsWith('.cs'))) {
    assert.doesNotMatch(fs.readFileSync(file,'utf8'),retired,file);
  }
  for (const r of baseline.repositories) {
    const code = read(r.implementationFile);
    const header = code.match(new RegExp(`class ${r.name}Repository\\b([^]*?)\\n?\\{`))?.[1];
    assert.ok(header,r.name);
    assert.match(header,new RegExp(`\\bI${r.name}Repository\\b`));
  }
});

test('AR01: narrow session and SQL streaming contracts remain; preference services inject one dependency', () => {
  const session = read(api+'Modules/Auth/Services/IAuthSessionStore.cs');
  assert.match(session,/internal interface IAuthSessionStore/);
  assert.match(session,/bool recordActivity = true/);
  assert.match(read(api+'Modules/Grids/Data/IGridExportReader.cs'),/Func<SqlDataReader, Task>/);
  assert.doesNotMatch(read(api+'Modules/Grids/Data/IGridRepository.cs'),/SqlDataReader/);
  for (const [folder,name] of [['Settings','AccountPreference'],['Grids','GridPreference']]) {
    const code=read(api+`Modules/${folder}/Services/${name}Service.cs`);
    assert.equal((code.match(new RegExp(`I${name}Repository\\s+repository`,'g'))||[]).length,1);
    assert.doesNotMatch(code,/\b(?:queries|writes)\./);
  }
});
