const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Transpile real local modules; reject any unexpected external dependency.
function loadLocalTypeScript(overrides = {}) {
  const modules = new Map();
  function load(filename) {
    const absolute = path.resolve(filename);
    if (modules.has(absolute)) return modules.get(absolute).exports;
    if (absolute.endsWith('.json')) return JSON.parse(fs.readFileSync(absolute, 'utf8'));
    const module = { exports: {} };
    modules.set(absolute, module);
    const result = ts.transpileModule(fs.readFileSync(absolute, 'utf8'), {
      fileName: absolute,
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      reportDiagnostics: true,
    });
    const errors = (result.diagnostics ?? []).filter(d => d.category === ts.DiagnosticCategory.Error);
    if (errors.length) throw Error(ts.formatDiagnosticsWithColorAndContext(errors, {
      getCurrentDirectory: () => process.cwd(), getCanonicalFileName: name => name, getNewLine: () => '\n',
    }));
    const resolveImport = id => {
      if (Object.hasOwn(overrides, id)) return overrides[id];
      if (!id.startsWith('.')) throw Error('Unexpected test import: ' + id);
      const target = path.resolve(path.dirname(absolute), id);
      return load(fs.existsSync(target) ? target : `${target}.ts`);
    };
    new Function('require', 'module', 'exports', result.outputText)(resolveImport, module, module.exports);
    return module.exports;
  }
  return load;
}

module.exports = { loadLocalTypeScript };
