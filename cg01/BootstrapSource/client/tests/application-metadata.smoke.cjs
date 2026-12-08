const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const manifest = require('./fixtures/sql-resource-identities.cjs');
const { signIn } = require('./account-test.cjs');

const app = process.env.PTS_TEST_APP || 'http://127.0.0.1:5173';
const workspaces = {
  employees: 'employee',
  phoneNumbers: 'phone-numbers',
  appChoices: 'app-choices',
  appChoicesGroups: 'app-choice-groups',
};

async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.PTS_TEST_CHROMIUM || undefined,
    headless: true,
    args: ['--no-sandbox'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1450, height: 920 } });
    page.setDefaultTimeout(12_000);
    await signIn(page);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const tabHosts = new Map(manifest.tabs.map(tab => [tab.layoutId, tab]));
    const rowHosts = new Map(manifest.rows.map(row => [row.layoutId, row.parentLayoutId]));
    const sectionIdsSeen = new Set();

    // This legacy identity suite covers the original ten master pages.
    // Management/notification pages have separate authenticated acceptance suites.
    for (const definition of manifest.pages.filter(page => page.pageId < 2000)) {
      const route = workspaces[definition.pageKey] ?? definition.pageKey;
      const path = app + '/app/' + route + '/t/' + definition.pageId + '/';
      const tabs = manifest.tabs.filter(tab => tab.parentLayoutId === definition.layoutId).sort((a,b)=>a.sortOrder-b.sortOrder);
      const [list, detail, ...childSections] = tabs;
      assert.deepEqual(childSections.map(tab => tab.tabId), definition.pageId === 1000 ? [1003, 1004] : []);
      await page.goto(path + list.tabId);
      const host = page.locator(`main[data-app-page-id="${definition.pageId}"]`);
      await host.waitFor();
      await host.locator(`button[role="tab"][data-app-page-id="${definition.pageId}"]`).waitFor();
      const tabButton = tab => host.locator(`button[role="tab"][data-tab-id="${tab.tabId}"][data-app-tab-id="${tab.tabId}"]`);
      const tabPanel = tab => host.locator(`[role="tabpanel"][data-app-tab-id="${tab.tabId}"]`);
      await tabPanel(list).waitFor();
      assert.equal(await tabButton(list).getAttribute('aria-selected'), 'true');
      await tabButton(detail).press('Enter');
      await tabPanel(detail).waitFor();

      const hasSavedRecordSections = definition.pageKey === 'employees' || definition.pageKey === 'appChoicesGroups';
      if (hasSavedRecordSections) {
        const isEmployee = definition.pageKey === 'employees';
        const formId = isEmployee ? 100201 : 150201;
        const conditionalId = isEmployee ? 100204 : 150202;
        await tabPanel(detail).locator(`[data-app-section-id="${formId}"]`).waitFor();
        await tabPanel(detail).locator(`[data-app-section-id="${conditionalId}"]`).waitFor();
        assert.equal(await tabPanel(detail).locator(`[data-app-section-id="${conditionalId}"] [aria-disabled="true"]`).count(), 1);
        await page.goto(path + detail.tabId + '/r/1');
      }

      await page.waitForLoadState('networkidle');
      const sections = manifest.sections.filter(section => {
        const owner = rowHosts.get(section.parentLayoutId) ?? section.parentLayoutId;
        return tabHosts.get(owner)?.tabId === detail.tabId;
      });
      for (const section of sections) {
        const element = tabPanel(detail).locator(`section[data-app-section-id="${section.sectionId}"]`);
        await element.waitFor();
        assert.equal(await element.count(), 1, section.sectionName);
        if (section.isCollapsible) {
          assert.equal(await element.getAttribute('id'), section.sectionName);
          assert.equal(await element.getAttribute('data-section-id'), section.sectionName);
          const toggle = element.locator(':scope > .bs-section__header > button.bs-section__toggle');
          assert.equal(await toggle.getAttribute('aria-expanded'), String(Boolean(section.defaultExpanded)), section.sectionName);
          if (section.sectionName === 'employee-notes') {
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
            await toggle.click();
            assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
          }
        }
        sectionIdsSeen.add(section.sectionId);
      }

      if (definition.pageKey === 'employees') {
        const employeeDetails = tabPanel(detail).locator('[data-app-section-id="100201"]');
        const pageColumns = tabPanel(detail).locator('.bs-page-columns--grid').first();
        const measureColumns = () => pageColumns.evaluate(grid => Array.from(grid.children, column => {
          const { x, y } = column.getBoundingClientRect();
          return { x, y, span: getComputedStyle(column).gridColumnStart };
        }));
        const desktop = await measureColumns();
        assert.deepEqual(desktop.map(column => column.span), ['span 6', 'span 6']);
        assert.ok(desktop[1].x > desktop[0].x);
        await page.setViewportSize({ width: 480, height: 840 });
        const mobile = await measureColumns();
        assert.deepEqual(mobile.map(column => column.span), ['span 12', 'span 12']);
        assert.ok(mobile[1].y > mobile[0].y);
        await page.setViewportSize({ width: 1450, height: 920 });

        const name = employeeDetails.locator('input[name="fullName"]');
        const draft = (await name.inputValue()) + ' draft';
        await name.fill(draft);
        await tabButton(list).click();
        const confirmation = page.getByRole('dialog').filter({ hasText: 'Save your changes before changing tabs?' });
        await confirmation.getByRole('button', { name: 'Cancel', exact: true }).press('Escape');
        await confirmation.waitFor({ state: 'hidden' });
        assert.equal(await name.inputValue(), draft);
        await tabButton(list).click();
        await confirmation.getByRole('button', { name: 'Discard', exact: true }).click();
        await tabPanel(list).waitFor();
      }
      for (const tab of childSections) {
        assert.equal(await tabButton(tab).isDisabled(), true);
        await page.goto(path + tab.tabId + '/r/1');
        await tabButton(tab).waitFor();
        assert.equal(await tabButton(tab).getAttribute('aria-selected'), 'true');
        for (const section of manifest.sections.filter(section => section.parentLayoutId === tab.layoutId)) {
          const element = tabPanel(tab).locator(`section[data-app-section-id="${section.sectionId}"]`);
          await element.waitFor();
          assert.equal(await element.getAttribute('id'), section.sectionName);
          assert.equal(await element.locator(':scope > .bs-section__header > button.bs-section__toggle').getAttribute('aria-expanded'), String(Boolean(section.defaultExpanded)));
          sectionIdsSeen.add(section.sectionId);
        }
        await page.goto(path + list.tabId);
        await tabPanel(list).waitFor();
      }
    }

    const originalPageLayouts = new Set(manifest.pages.filter(page => page.pageId < 2000).map(page => page.layoutId));
    const originalTabLayouts = new Set(manifest.tabs.filter(tab => originalPageLayouts.has(tab.parentLayoutId)).map(tab => tab.layoutId));
    const expectedSectionIds = manifest.sections
      .filter(section => originalTabLayouts.has(rowHosts.get(section.parentLayoutId) ?? section.parentLayoutId))
      .map(section => section.sectionId);
    assert.deepEqual([...sectionIdsSeen].sort((a, b) => a - b), expectedSectionIds.sort((a, b) => a - b));
    assert.deepEqual(errors, []);
    console.log(`PASS Chromium metadata identities for all 10 original pages and ${sectionIdsSeen.size} current sections; legacy keys, collapse, responsive layout and dirty-navigation guard preserved.`);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
