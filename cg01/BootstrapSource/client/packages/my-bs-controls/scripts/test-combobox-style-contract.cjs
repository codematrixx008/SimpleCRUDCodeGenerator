// Guard against visual drift between the shared BS Dropdown and editable Combobox.
// No external dependencies; run with `npm run test:combobox-styles`.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '../src/components/controls/basecontrol');
const read = (name) => fs.readFileSync(path.join(root, name), 'utf8');
const variable = read('BsCommon/BsVariables.css');
const dropdown = read('BsDropdownControl/BsDropdownControl.css');
const combobox = read('BsComboboxControl/BsComboboxControl.css');
const comboTsx = read('BsComboboxControl/BsComboboxControl.tsx');
const entity = read('BsEntityLookupControl/BsEntityLookupControl.css');
let passed = 0;
function check(name, fn) { fn(); passed++; console.log(`PASS ${name}`); }
const cssValue = (key) => {
  const m = variable.match(new RegExp(`--bs-control-${key}:\\s*([^;]+);`));
  assert.ok(m, `missing shared BS chrome variable --bs-control-${key}`);
  return m[1].trim();
};
check('Shared BS Dropdown dimensions remain unchanged', () => {
  assert.deepEqual(['xs','sm','md','lg'].map(x => cssValue(`height-${x}`)), ['25px','32px','25px','48px']);
  assert.equal(cssValue('radius'),'4px');
});
check('Combobox receives the BS Dropdown size preset through context', () => {
  assert.match(comboTsx, /useBsControlDefaults\(\)/);
  assert.match(comboTsx, /size \?\? defaults\.size/);
  assert.match(comboTsx, /size=\{resolvedSize\}/);
  assert.match(comboTsx, /bs-combobox-\$\{resolvedSize\}/);
  for(const size of ['xs','sm','md','lg']) {
    const key=`--bs-control-height-${size}`;
    assert.ok(dropdown.includes(`var(${key})`),`dropdown missing ${key}`);
    assert.ok(combobox.includes(`var(${key})`),`combobox missing ${key}`);
  }
});
check('Border, focus and popup colors are shared', () => {
  for(const key of ['bg','border','radius','focus-border','focus-shadow','menu-border','menu-shadow', 'option-hover', 'option-selected','option-active']) {
    assert.ok(dropdown.includes(`var(--bs-control-${key})`),`dropdown missing ${key}`);
    assert.ok(combobox.includes(`var(--bs-control-${key})`),`combobox missing ${key}`);
  }
});
check('Compact dropdown item density matches', () => {
  assert.match(dropdown,/\.bs-dropdown-option\s*\{[^}]*padding:\s*4px 8px;/s);
  assert.match(combobox,/\.bs-combobox-option\s*\{[^}]*padding:\s*4px 8px;/s);
  assert.match(combobox,/\.bs-combobox-option\[aria-selected="true"\]/);
});
check('Lookup search button is integrated, does not enlarge the frame', () => {
  assert.match(combobox,/\.bs-combobox-trailing > button\s*\{/);
  assert.match(entity,/\.bs-combobox-trailing > \.bs-entity-lookup-browse\s*\{[^}]*min-height:\s*0;/s);
  assert.doesNotMatch(entity, /\.bs-entity-lookup-browse\s*\{[^}]*min-height:\s*30px;/s);
});
check('Disabled/error/focus states and browser autofill are preserved', () => {
  assert.match(combobox,/\.bs-combobox--invalid \.bs-combobox-frame/);
  assert.match(combobox,/\.bs-combobox--disabled \.bs-combobox-frame/);
  assert.match(comboTsx,/aria-invalid=\{Boolean\(invalid \|\| errorText\)/);
  assert.match(comboTsx,/autoComplete=\{autoComplete\}/);
});
check('Popup stays portal-based and picker supports integrated action', () => {
  assert.match(comboTsx,/createPortal\(/);
  assert.match(comboTsx,/bs-combobox-trailing/);
  assert.match(comboTsx,/if \(event\.key === 'Tab'\)/);
});
console.log(`Passed ${passed} BS combobox visual-contract checks`);
