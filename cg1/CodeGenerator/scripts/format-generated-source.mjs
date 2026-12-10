// Internal batch worker. Read only source over stdin, use pinned local npm packages;
// no shell, no target filesystem writes, no config/plugin discovery in generated paths.
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

async function main() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  const files = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  if (!Array.isArray(files) || files.length > 4096) throw new Error('Invalid formatting inventory.');
  let prettier, ts;
  try {
    prettier = await import('prettier');
    ts = (await import('typescript')).default;
  } catch {
    throw new Error('Formatter dependencies missing. Run npm ci --include=dev at the Code Generator root.');
  }
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const config = JSON.parse(await readFile(path.join(root, '.prettierrc.json'), 'utf8'));
  function requireSyntax(file, source) {
    const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, kind);
    const diagnostics = ast.parseDiagnostics;
    if (diagnostics.length) {
      const d = diagnostics[0];
      const loc = ast.getLineAndCharacterOfPosition(d.start ?? 0);
      throw new Error(`${file}:${loc.line + 1}:${loc.character + 1}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
    }
  }
  const result = [];
  for (const file of files) {
    if (typeof file?.path !== 'string' || !/\.tsx?$/.test(file.path) || typeof file.source !== 'string')
      throw new Error('Invalid TypeScript artifact.');
    requireSyntax(file.path, file.source);
    const formatted = await prettier.format(file.source, {
      ...config,
      parser: 'typescript',
      endOfLine: 'lf',
      singleAttributePerLine: true,
    });
    requireSyntax(file.path, formatted);
    result.push(formatted);
  }
  process.stdout.write(JSON.stringify(result));
}

main().catch((error) => {
  process.stderr.write(String(error?.message ?? error) + '\n');
  process.exitCode = 1;
});
