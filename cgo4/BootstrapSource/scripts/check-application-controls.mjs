import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require = createRequire(new URL('../client/package.json', import.meta.url));
const ts = require('typescript');
const root = path.resolve(import.meta.dirname, '../client/src');
const sourceFiles = [];
function collect(dir) { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) collect(p); else if (/\.tsx?$/.test(p)) sourceFiles.push(p); } }
collect(root);
const program = ts.createProgram(sourceFiles, { jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ESNext, allowJs: false });
const checker = program.getTypeChecker();
let files = 0;
const violations = [];
function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { scan(file); continue; }
    if (!/\.tsx?$/.test(file)) continue;
    files++;
    const source = program.getSourceFile(file);
    function visit(node) {
      const tag = (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) ? node.tagName.getText(source) : '';
      const native = /^(button|input|select|textarea|dialog)$/.test(tag);
      const candidate = ts.isCallExpression(node) && /^(window\.)?(confirm|alert|prompt)$/.test(node.expression.getText(source));
      const expression = candidate ? node.expression : undefined;
      const symbol = expression && checker.getSymbolAtLocation(ts.isPropertyAccessExpression(expression) ? expression.name : expression);
      const dialog = candidate && (!symbol || symbol.declarations?.some(d => /lib\.dom\.d\.ts$/.test(d.getSourceFile().fileName)));
      if (native || dialog) violations.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: ${native ? tag : 'browser dialog'}`);
      // GT-17: application grids inherit the BS default. Generic fixed mode is
      // retained in the library, not used to opt application grids out of filling.
      const setting = ts.isJsxAttribute(node) || ts.isPropertyAssignment(node);
      if (setting) {
        const name = node.name.getText(source).replace(/^['"]|['"]$/g, '');
        const value = ts.isJsxAttribute(node) && node.initializer && ts.isJsxExpression(node.initializer)
          ? node.initializer.expression : node.initializer;
        const fixed = name === 'columnWidthMode' && value && ts.isStringLiteralLike(value) && value.text === 'fixed';
        if (fixed || name === 'stretchColumns') {
          violations.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.getStart()).line + 1}: GT-17 grid width override (${name})`);
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(source);
  }
}
scan(root);
console.log(`Application BS consumer audit: ${files} TS/TSX files; ${violations.length} violations.`);
for (const row of violations) console.error(row);
if (violations.length) process.exitCode = 1;
