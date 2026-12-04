const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { settingsTestLoader } = require('./settings-test-loader.cjs');
const library = path.resolve(__dirname, '../packages/my-bs-controls/src');
const { revealSectionField } = settingsTestLoader()(path.join(library, 'validation/hooks/revealSectionField.ts'));

function fixture({ conditional = false, disabled = false, stale = false, refuse = false, wrongPanel = false } = {}) {
  const clicked = [];
  let current = true;
  const element = (kind, parentElement, hidden = false) => ({
    parentElement, hidden, isConnected: true, id: kind,
    classList: { contains: name => name === kind },
    getClientRects: () => [1], closest: () => null,
  });
  const outer = element('outer', null), outerBody = element('bs-section__body', outer, true);
  outerBody.id = 'outer-panel';
  const inner = element('inner', outerBody), innerBody = element('bs-section__body', inner, true);
  innerBody.id = 'inner-panel';
  for (const [section, body] of [[outer, outerBody], [inner, innerBody]]) {
    section.querySelector = () => ({ disabled: disabled && section === outer,
      getAttribute: () => wrongPanel ? 'unrelated' : body.id,
      click: () => {
        clicked.push(section.id);
        if (!refuse) body.hidden = false;
        if (stale) current = false;
      },
    });
  }
  const field = element('field', innerBody, conditional);
  return { clicked, field, outerBody, innerBody, current: () => current };
}
async function run(options, expected, clicks) {
  const f = fixture(options);
  const previous = global.requestAnimationFrame;
  global.requestAnimationFrame = callback => { callback(0); return 1; };
  try {
    assert.equal(await revealSectionField(f.field, f.current), expected);
    assert.deepEqual(f.clicked, clicks);
  } finally { global.requestAnimationFrame = previous; }
}
test('nested mounted sections open outer before inner', () => run({}, true, ['outer', 'inner']));
test('conditional hidden field never opens sections', () => run({ conditional: true }, false, []));
test('disabled section never opens', () => run({ disabled: true }, false, []));
test('stale record cancels before opening descendant', () => run({ stale: true }, false, ['outer']));
test('controlled owner refusing expansion stops reveal', () => run({ refuse: true }, false, ['outer']));
test('unrelated aria-controls target is rejected', () => run({ wrongPanel: true }, false, []));
test('default keepMounted, lazy mount and active visibility remain intact', () => {
  const shell = fs.readFileSync(path.join(library, 'components/controls/customcomponent/BsSections/BsSectionShell.tsx'), 'utf8');
  assert.match(shell, /keepMounted = true/);
  assert.match(shell, /expanded \|\| \(keepMounted && everOpened\)/);
  assert.match(shell, /parentActive && expanded/);
  assert.match(shell, /hidden=\{!expanded\}/);
});
test('coordinator is record-scoped and has no global field-name lookup', () => {
  const source = fs.readFileSync(path.join(library, 'validation/hooks/BsFormCoordinator.ts'), 'utf8');
  assert.match(source, /Object\.is\(identity, this\.options\.recordKey\) && revision === this\.revision/);
  assert.doesNotMatch(source, /document\.querySelectorAll.*data-field/);
  assert.match(source, /await revealSectionField\(target, isCurrent\)/);
});
test('search host shares reveal logic and uses dialog width', () => {
  const host = fs.readFileSync(path.resolve(__dirname, '../src/framework/search/custom/CustomSearchFormHost.tsx'), 'utf8');
  assert.match(host, /revealSectionField\(target,.*fieldsRef\.current\?\.contains\(target\)/);
  assert.match(host, /className="app-custom-search-fields"/);
  assert.match(host, /panelClassName="app-custom-search-dialog"/);
  const css = fs.readFileSync(path.resolve(__dirname, '../src/app/styles/app-form.css'), 'utf8');
  assert.match(css, /@container custom-search/);
  assert.match(css, /\[hidden\] \{\s*display: none !important/);
});
