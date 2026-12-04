// Parse source supplied by the backend. Do not load workspace modules, plugins or tsconfig.
const ts = require('typescript');
let input = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', chunk => {
  input += chunk;
  if (input.length > 13000000) process.exit(2);
});
process.stdin.on('end', () => {
  try {
    const payload = JSON.parse(input);
    const items = Array.isArray(payload) ? payload : [payload];
    if (items.length < 1 || items.length > 100) throw new Error('Bounded syntax batch required.');
    for (const { path, content, expectedImport, previousImport } of items) {
      const kind = path.endsWith('.tsx') ? ts.ScriptKind.TSX : /\.(mjs|cjs|js)$/.test(path) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
      const source = ts.createSourceFile(path, content, ts.ScriptTarget.Latest, true, kind);
      const imports = source.statements.filter(s => (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) && s.moduleSpecifier && ts.isStringLiteral(s.moduleSpecifier)).map(s => s.moduleSpecifier.text);
      if ((expectedImport && (!imports.includes(expectedImport) || imports.includes(previousImport))) || source.parseDiagnostics.length || /^(<{7}|={7}|>{7})/m.test(content)) {
        process.exitCode = 1;
        return;
      }
    }
    process.stdout.write('OK');
  } catch { process.exitCode = 2; }
});
