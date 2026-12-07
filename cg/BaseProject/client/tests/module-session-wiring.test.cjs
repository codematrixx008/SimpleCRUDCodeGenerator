const assert = require('node:assert/strict');
const { test } = require('node:test');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { JSDOM } = require('jsdom');
const React = require('react');
const { createRoot } = require('react-dom/client');

const clientRoot = path.resolve(__dirname, '..');
// Exercise the real page layout alongside the existing session/validation mocks.
const layoutSource = buildSync({
  absWorkingDir: clientRoot,
  entryPoints: ['packages/my-bs-controls/src/page-framework/layout/BsPageColumns.tsx'],
  bundle: true, platform: 'node', format: 'cjs', write: false, jsx: 'automatic',
  loader: { '.css': 'empty' }, external: ['react', 'react/jsx-runtime'],
}).outputFiles[0].text;
const layout = { exports: {} };
new Function('module', 'exports', 'require', layoutSource)(layout, layout.exports, require);

for (const [folder, stem, label] of [
  ['appChoices', 'AppChoice', 'Choice'],
  ['appChoicesGroups', 'AppChoiceGroup', 'Group'],
]) {
  test(`${stem} page passes one session to its form, preserving loading, Save and Cancel wiring`, async () => {
    const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost' });
    global.window = dom.window;
    global.document = dom.window.document;
    global.IS_REACT_ACT_ENVIRONMENT = true;
    let saves = 0;
    let cancels = 0;
    let sessions = 0;
    let suppliedValidation;
    const validation = { draft: 'Unsaved value', errors: { name: 'Server rejection' } };
    const session = {
      loading: true, saving: false, creating: true, id: null, savedOwnerId: null,
      values: { groupId: 1 }, groups: [{ id: 1, groupName: 'Demo', isActive: true }],
      validation, message: 'Server rejection',
      save: async () => { saves++; return false; },
      cancel: () => { cancels++; },
    };
    const controls = {
      ...layout.exports,
      BsModuleDetailPage: ({ children }) => children,
      BsSectionForm: ({ children, bodyClassName }) => React.createElement('div', { className: bodyClassName }, children),
      BsFieldScope: ({ children, form }) => { suppliedValidation = form.form; return children; },
      useBsMessages: () => (_key, fallback) => fallback,
      ...Object.fromEntries(['BsInputControl', 'BsTextAreaControl', 'BsCheckboxControl', 'BsComboboxControl']
        .map((name) => [name, ({ fieldName }) => React.createElement('div', { 'data-field': fieldName })])),
    };
    const compiled = buildSync({
      absWorkingDir: clientRoot,
      entryPoints: [`src/modules/${folder}/pages/${stem}Detail.tsx`],
      bundle: true, platform: 'node', format: 'cjs', write: false, jsx: 'automatic',
      external: [
        'react', 'react/jsx-runtime', 'my-bs-controls',
        `../hooks/use${stem}DetailPage`,
        '../config/appChoice.schema', '../config/appChoiceGroup.schema',
        '../../../app/i18n/localizationAccountApi',
        './AppChoiceTranslationEditor', '../sections/AppChoiceGroupChoicesSection',
        '../../../framework/gridById/UnavailableOwnerSectionGrid',
      ],
    }).outputFiles[0].text;
    const output = { exports: {} };
    function dependencies(name) {
      if (name === 'my-bs-controls') return controls;
      if (name.includes('/hooks/')) return { [`use${stem}DetailPage`]: () => { sessions++; return session; } };
      if (name.includes('/config/')) return {};
      if (name.includes('localizationAccountApi')) return { accountLocalizationEnabled: true };
      if (name.includes('AppChoiceTranslationEditor')) return {
        AppChoiceTranslationEditor: ({ id }) => React.createElement('aside', { 'data-related': 'translation', 'data-available': String(id !== null) }, 'Translation editor'),
      };
      if (name.includes('UnavailableOwnerSectionGrid')) return {
        UnavailableOwnerSectionGrid: () => React.createElement('aside', { 'data-related': 'group', 'data-available': 'false' }, 'Choices unavailable'),
      };
      if (name.includes('AppChoiceGroupChoicesSection')) return {
        AppChoiceGroupChoicesSection: () => React.createElement('aside', { 'data-related': 'group', 'data-available': 'true' }, 'Group choices'),
      };
      return require(name);
    }
    new Function('module', 'exports', 'require', compiled)(output, output.exports, dependencies);
    const root = createRoot(document.getElementById('root'));
    try {
      await React.act(async () => root.render(React.createElement(output.exports.default)));
      assert.match(document.body.textContent, /Loading/);
      assert.equal(document.querySelectorAll('button').length, 0);
      assert.equal(sessions, 1);
      session.loading = false;
      await React.act(async () => root.render(React.createElement(output.exports.default)));
      assert.equal(sessions, 2, 'exactly one session owner per render');
      assert.equal(suppliedValidation, validation, 'the existing validation/draft object is passed intact');
      assert.match(document.body.textContent, /Server rejection/);
      const pageColumns = document.querySelector('#root > .bs-page-columns--grid');
      assert.ok(pageColumns, 'the page retains its outer grid');
      assert.equal(pageColumns.querySelectorAll(':scope > .bs-page-column').length, 2,
        'UI-21B keeps the related column visible before Save');
      assert.equal(document.querySelector('[data-related]').dataset.available, 'false');
      assert.ok(document.querySelector('.app-section-fields > .bs-page-columns--grid > .bs-page-column > [data-field]'),
        'AR-03 fields stay direct children of the authored grouped column');
      assert.equal(document.querySelectorAll('button').length, 0, 'no duplicate inline page actions');
      const hookSource = require('node:fs').readFileSync(path.join(clientRoot, `src/modules/${folder}/hooks/use${stem}DetailPage.ts`), 'utf8');
      assert.match(hookSource, /bsStandardAction\(ActionId.Save/);
      assert.match(hookSource, /bsStandardAction\(ActionId.Cancel/);
      assert.equal(saves, 0);
      assert.equal(validation.draft, 'Unsaved value');
      assert.equal(suppliedValidation.errors.name, 'Server rejection');
      assert.equal(cancels, 0);
      session.creating = false;
      session.id = 7;
      session.savedOwnerId = 7;
      await React.act(async () => root.render(React.createElement(output.exports.default)));
      const columns = [...document.querySelector('#root > .bs-page-columns--grid').querySelectorAll(':scope > .bs-page-column')];
      assert.equal(columns.length, 2, 'persisted records keep form and related content in separate page blocks');
      assert.ok(columns[0].querySelector('.app-section-fields'));
      assert.equal(columns[1].querySelector('[data-related]').dataset.available, 'true');
      assert.ok(columns.every(column => column.style.getPropertyValue('--bs-page-column-base') === '12'
        && column.style.getPropertyValue('--bs-page-column-xl') === '6'));
      assert.doesNotMatch(columns[1].textContent, /[()]/, 'layout wrappers must not render JSX expression parentheses');
      assert.equal(suppliedValidation, validation, 'editing uses the same existing form session');
    } finally {
      await React.act(async () => root.unmount());
      dom.window.close();
    }
  });
}
