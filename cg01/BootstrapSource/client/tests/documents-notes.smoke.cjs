const assert = require('node:assert/strict');
const { mkdtempSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { chromium } = require('playwright');
const { app, client, signIn } = require('./account-test.cjs');

const route = '/app/employee/t/1000/';
const pdf = '%PDF-1.7\nOffice test';
const replacement = '%PDF-1.7\nReplacement';
const write = (method, body) => ({ method, body });
const multipart = (values, text = pdf, name = 'fixture.pdf') => {
  const form = new FormData();
  for (const [field, value] of Object.entries(values)) form.append(field, String(value));
  form.append('file', new Blob([text], { type: 'application/pdf' }), name);
  return form;
};
async function response(client, status, path, options) {
  const result = await client.request(path, options);
  assert.equal(result.status, status, path + ' ' + JSON.stringify(result.value));
  return result;
}
const value = async (...params) => (await response(...params)).value;

async function checkApi() {
  const editor = client(), reader = client(), anonymous = client();
  await editor.login('EMP-001');
  await reader.login('EMP-002');
  const entityTypeId = (await value(editor, 200, '/entity-types')).find(entity => entity.entityTypeCode === 'EMP').entityTypeId;
  const own = { entityTypeId, entityId: '1' };
  const other = { entityTypeId, entityId: '2' };
  const ownerQuery = owner => '?' + new URLSearchParams(owner);
  const ownerAccess = owner => '/documents/owner-access' + ownerQuery(owner);
  assert.equal((await value(editor, 200, ownerAccess(own))).canWrite, true);
  assert.equal((await value(reader, 200, ownerAccess(own))).canWrite, false);
  assert.equal((await value(reader, 200, ownerAccess(other))).canWrite, true);
  await response(editor, 403, ownerAccess(other));
  await response(anonymous, 401, ownerAccess(own));
  await response(editor, 400, ownerAccess({ ...own, entityId: '01' }));
  const choice = (await value(editor, 200, '/app-choices/options?groupId=5&valueMode=id')).items[0];
  const body = { ...own, title: 'Review document', documentTypeChoiceId: choice.id };
  await response(editor, 400, '/documents', { ...write('POST', multipart(body)), verify: false });
  await response(editor, 422, '/documents', write('POST', multipart(body, 'not a PDF')));
  await response(editor, 422, '/documents', write('POST', multipart(body, pdf + 'a'.repeat(10 * 1024 * 1024))));
  await response(editor, 422, '/documents', write('POST', multipart({ ...body, documentTypeChoiceId: 2147483647 })));
  await response(reader, 403, '/documents', write('POST', multipart(body)));
  const doc = await value(editor, 201, '/documents', write('POST', multipart(body)));
  const docPath = '/documents/' + doc.documentId;
  const contentPath = docPath + '/content' + ownerQuery(own);
  assert.equal(doc.documentTypeChoiceId, choice.id);
  assert.equal(doc.originalFileName, 'fixture.pdf');
  assert.equal(doc.storageKey, undefined);
  await response(editor, 409, '/app-choices/' + choice.id, { method: 'DELETE' });
  await response(editor, 404, '/employee-files/' + doc.fileAssetId);
  await response(reader, 404, docPath + ownerQuery(other));
  const download = await response(reader, 200, contentPath);
  assert.match(download.headers.get('content-disposition'), /attachment.*fixture.pdf/i);
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(download.value, pdf);
  const edited = await value(editor, 200, docPath + ownerQuery(own), write('PATCH', { rowVersion: doc.rowVersion, title: 'Updated review' }));
  assert.equal(edited.fileAssetId, doc.fileAssetId);
  await response(editor, 409, docPath + ownerQuery(own), write('PATCH', { rowVersion: doc.rowVersion, title: 'Stale review' }));
  await response(reader, 403, docPath + ownerQuery(own), write('PATCH', { rowVersion: edited.rowVersion, title: 'Denied review' }));
  await response(editor, 409, docPath + '/replace-file' + ownerQuery(own), write('POST', multipart({ rowVersion: doc.rowVersion }, replacement)));
  assert.equal(await value(editor, 200, contentPath), pdf);
  const replaced = await value(editor, 200, docPath + '/replace-file' + ownerQuery(own),
    write('POST', multipart({ rowVersion: edited.rowVersion }, replacement, 'updated.pdf')));
  assert.notEqual(replaced.fileAssetId, doc.fileAssetId);
  assert.equal(replaced.title, edited.title);
  assert.equal(await value(editor, 200, contentPath), replacement);
  await response(editor, 404, '/employee-files/' + replaced.fileAssetId);

  await response(editor, 422, '/notes', write('POST', { ...own, subject: 'Empty', noteHtml: '<p>&nbsp;</p>' }));
  await response(reader, 403, '/notes', write('POST', { ...own, subject: 'Denied', noteHtml: '<p>Example</p>' }));
  const note = await value(editor, 201, '/notes', write('POST', {
    ...own, subject: 'Review note', noteHtml: '<p><strong>समीक्षा</strong></p><script>bad()</script>',
  }));
  assert.match(note.noteHtml, /<strong>समीक्षा<\/strong>/);
  assert.doesNotMatch(note.noteHtml, /<\/?script|onerror/i);
  const notePath = '/notes/' + note.noteId;
  const withLink = await value(editor, 200, notePath + ownerQuery(own), write('PATCH', {
    rowVersion: note.rowVersion,
    noteHtml: '<p><a href="https://example.test/guide?a=1&amp;b=2" target="_blank">Guide</a></p>',
  }));
  const reopened = await value(reader, 200, notePath + ownerQuery(own));
  assert.equal(reopened.noteHtml, withLink.noteHtml);
  assert.match(reopened.noteHtml, /<a href="https:\/\/example\.test\/guide\?a=1&amp;b=2" target="_blank" rel="noopener noreferrer">Guide<\/a>/);
  await response(reader, 404, notePath + ownerQuery(other));
  await response(editor, 200, notePath + ownerQuery(own), write('PATCH', { rowVersion: withLink.rowVersion, subject: 'Updated note' }));
  await response(editor, 409, notePath + ownerQuery(own), write('PATCH', { rowVersion: note.rowVersion, subject: 'Stale note' }));
  await value(reader, 201, '/notes', write('POST', { ...other, subject: 'Second owner note', noteHtml: '<p>Separate owner</p>' }));

  for (const [GridId, ColumnId, caption] of [[1019, 84302, 'Updated review'], [1020, 84402, 'Updated note']]) {
    const query = { GridId, ContextIds: own, PageSize: 10, PageNumber: 1, IncludeSchema: true };
    assert.equal((await value(reader, 200, '/grids/query', write('POST', query))).Data.Rows[0][ColumnId], caption);
    assert.ok((await value(reader, 200, '/grids/chooser-metadata', write('POST', { GridId }))).DefaultVisibleColumnIds.includes(ColumnId));
    await response(reader, 200, '/grids/' + GridId + '/preferences');
    assert.equal((await value(reader, 200, '/grids/distinct-values', write('POST', { ...query, ColumnId }))).totalDistinct, 1);
    const legacyCsv = await value(reader, 200, '/grids/export', write('POST', { ...query, Format: 'csv', HeaderLanguage: 'hi' }));
    const canonical = { GridQuery: { ...query, HeaderLanguage: 'hi' }, Format: 'csv', Scope: 'allMatching' };
    const streamed = await response(reader, 200, '/exports/download', write('POST', canonical));
    // fetch.text() removes a UTF-8 BOM; normalize only for this helper comparison.
    assert.equal(streamed.value.replace(/^\uFEFF/, ''), legacyCsv.content.replace(/^\uFEFF/, ''));
    assert.ok(streamed.value.includes(caption));
    const selected = await response(reader, 200, '/exports/download', write('POST', {
      ...canonical, Scope: 'selected', SelectedRowIds: [String(GridId === 1019 ? doc.documentId : note.noteId)] }));
    assert.ok(selected.value.includes(caption));
    const isolated = await response(reader, 200, '/exports/download', write('POST', {
      ...canonical, GridQuery: { ...canonical.GridQuery, ContextIds: other } }));
    assert.ok(!isolated.value.includes(caption));
    await response(editor, 403, '/exports/download', write('POST', { ...canonical, GridQuery: { ...query, ContextIds: other } }));
    await response(editor, 400, '/exports/download', write('POST', { ...canonical, GridQuery: { GridId } }));
    for (const op of ['query', 'distinct-values', 'export']) {
      await response(editor, 400, '/grids/' + op, write('POST', { GridId, ColumnId }));
      await response(editor, 403, '/grids/' + op, write('POST', { ...query, ColumnId, ContextIds: other }));
    }
    const rows = (await value(reader, 200, '/grids/query', write('POST', { ...query, ContextIds: other }))).Data.Rows;
    assert.ok(rows.every(row => row[ColumnId] !== caption));
  }
  console.log('PASS Documents/Notes API, reader/editor grants, owner-scoped GridId query/distinct/export, replacement, validation and row versions.');
}

const browserOptions = {
  executablePath: process.env.PTS_TEST_CHROMIUM || undefined, headless: true, args: ['--no-sandbox'],
};

async function checkBrowser() {
  const browser = await chromium.launch(browserOptions);
  try {
    const page = await browser.newPage({ viewport: { width: 1450, height: 920 } });
    page.setDefaultTimeout(15_000);
    await signIn(page, route + '1001');
    const documents = page.getByRole('tab', { name: 'Documents', exact: true });
    const notes = page.getByRole('tab', { name: 'Notes', exact: true });
    await documents.waitFor();
    assert.equal(await documents.isDisabled(), true);
    const own = page.getByRole('row').filter({ hasText: 'EMP-001' }).getByRole('checkbox');
    const other = page.getByRole('row').filter({ hasText: 'EMP-002' }).getByRole('checkbox');
    await own.check();
    await page.waitForURL(url => url.searchParams.get('ctx.employee') === '1');
    await other.check();
    await page.waitForURL(url => url.searchParams.get('ctx.employee') === null);
    assert.equal(await documents.isDisabled(), true);
    await other.uncheck();
    await page.waitForURL(url => url.searchParams.get('ctx.employee') === '1');
    await documents.click();
    await page.waitForURL('**/1003/r/1');
    const docSection = page.locator('#employee-documents');
    await docSection.waitFor();
    assert.equal(await docSection.locator('form').count(), 0);
    assert.equal(await docSection.getByRole('button', { name: 'Delete selected Document records' }).count(), 0);
    await docSection.getByRole('button', { name: 'Choose Grid Columns' }).click();
    const chooser = page.getByRole('dialog');
    await chooser.waitFor();
    assert.match(await chooser.innerText(), /Title/);
    await page.keyboard.press('Escape');
    await chooser.waitFor({ state: 'hidden' });
    await docSection.getByRole('button', { name: 'Add Document', exact: true }).click();
    const addDoc = docSection.getByRole('form', { name: 'Add Document' });
    const manageTypes = addDoc.getByRole('button', { name: 'Manage choices', exact: true });
    await manageTypes.click();
    const types = page.getByRole('dialog', { name: 'Manage Document Type', exact: true });
    await types.waitFor();
    await page.keyboard.press('Escape');
    await types.waitFor({ state: 'hidden' });
    assert.equal(await manageTypes.evaluate(button => button.ownerDocument.activeElement === button), true);
    await addDoc.getByRole('button', { name: 'Save', exact: true }).click();
    await addDoc.locator('input[aria-invalid="true"]').first().waitFor();
    await addDoc.getByLabel('Document title').fill('Browser document');
    await addDoc.getByRole('combobox', { name: 'Document type' }).fill('Agree');
    await page.getByRole('option', { name: 'Agreement', exact: true }).click();
    const [fileChooser] = await Promise.all([
      page.waitForEvent('filechooser'), addDoc.getByRole('button', { name: /Choose file/ }).click(),
    ]);
    await fileChooser.setFiles({ name: 'browser.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf) });
    await addDoc.getByRole('button', { name: 'Save', exact: true }).click();
    await addDoc.waitFor({ state: 'hidden' });
    const browserDoc = docSection.getByRole('row').filter({ hasText: 'Browser document' });
    await browserDoc.getByRole('checkbox').check();
    await docSection.getByRole('button', { name: 'Edit selected Document record' }).click();
    const editDoc = docSection.getByRole('form', { name: 'Edit Document' });
    const documentType = editDoc.getByRole('combobox', { name: 'Document type' });
    await documentType.waitFor();
    assert.equal(await documentType.inputValue(), 'Agreement');
    const downloadLink = editDoc.getByRole('link', { name: 'Download' });
    const [download] = await Promise.all([page.waitForEvent('download'), downloadLink.click()]);
    assert.equal(download.suggestedFilename(), 'browser.pdf');
    assert.equal(readFileSync(await download.path(), 'utf8'), pdf);
    await editDoc.getByRole('button', { name: 'Replace file', exact: true }).click();
    const [replacementChooser] = await Promise.all([
      page.waitForEvent('filechooser'), editDoc.getByRole('button', { name: /Choose file/ }).click(),
    ]);
    await replacementChooser.setFiles({ name: 'replace.pdf', mimeType: 'application/pdf', buffer: Buffer.from(replacement) });
    await editDoc.getByRole('button', { name: 'Replace file', exact: true }).click();
    await editDoc.waitFor({ state: 'hidden' });
    await notes.click();
    await page.waitForURL('**/1004/r/1');
    const noteSection = page.locator('#employee-notes-list');
    await noteSection.getByRole('button', { name: 'Add Note', exact: true }).click();
    const addNote = noteSection.getByRole('form', { name: 'Add Note' });
    await addNote.getByRole('textbox', { name: /^Subject/ }).fill('Browser note');
    const rich = addNote.locator('[contenteditable="true"]');
    await rich.fill('नया नोट');
    await documents.click();
    const pending = page.getByRole('dialog').filter({ hasText: 'Save your changes before changing tabs?' });
    await pending.getByRole('button', { name: 'Cancel', exact: true }).click();
    assert.equal(await rich.innerText(), 'नया नोट');
    await addNote.getByRole('button', { name: 'Save', exact: true }).click();
    await addNote.waitFor({ state: 'hidden' });
    const noteRow = noteSection.getByRole('row').filter({ hasText: 'Browser note' });
    await noteRow.getByRole('checkbox').check();
    await noteSection.getByRole('button', { name: 'Edit selected Note record' }).click();
    const editNote = noteSection.getByRole('form', { name: 'Edit Note' });
    assert.equal(await editNote.locator('[contenteditable="true"]').innerText(), 'नया नोट');
    await editNote.getByRole('textbox', { name: /^Subject/ }).fill('Browser note edited');
    await editNote.getByRole('button', { name: 'Save', exact: true }).click();
    const editedRow = noteSection.getByRole('row').filter({ hasText: 'Browser note edited' });
    await editedRow.getByRole('checkbox').check();
    await noteSection.getByRole('button', { name: 'Edit selected Note record' }).click();
    const subject = editNote.getByRole('textbox', { name: /^Subject/ });
    await subject.fill('Keep browser draft');
    const noteId = (await editedRow.getByRole('checkbox').getAttribute('aria-label')).split(' ').at(-1);
    const concurrent = client();
    assert.equal((await concurrent.login('EMP-001')).status, 200);
    const type = (await value(concurrent, 200, '/entity-types')).find(row => row.entityTypeCode === 'EMP').entityTypeId;
    const notePath = '/notes/' + noteId + '?entityTypeId=' + type + '&entityId=1';
    const current = await value(concurrent, 200, notePath);
    await response(concurrent, 200, notePath, write('PATCH', { rowVersion: current.rowVersion, subject: 'Parallel update' }));
    await editNote.getByRole('button', { name: 'Save', exact: true }).click();
    await editNote.getByRole('alert').filter({ hasText: 'This record changed' }).waitFor();
    assert.equal(await subject.inputValue(), 'Keep browser draft');
    await editNote.getByRole('button', { name: 'Cancel', exact: true }).click();
    await page.getByRole('dialog', { name: 'Confirm action', exact: true })
      .getByRole('button', { name: 'Confirm', exact: true }).click();
    await editNote.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 480, height: 840 });
    await page.locator('.topbar .app-navbar-language').click();
    await page.getByRole('button', { name: 'हिंदी', exact: true }).click();
    await page.getByRole('tab', { name: 'नोट्स', exact: true }).waitFor();
    await page.locator('.topbar .app-navbar-language').click();
    await page.getByRole('button', { name: 'English', exact: true }).click();
    await page.goto(app + route + '1004/r/2');
    await page.getByRole('alert').filter({ hasText: "Access to this owner's Documents and Notes is unavailable." }).waitFor();

    const reader = await browser.newPage({ viewport: { width: 1450, height: 920 } });
    await signIn(reader, route + '1003/r/1', 'EMP-002');
    const readSection = reader.locator('#employee-documents');
    await readSection.getByRole('row').filter({ hasText: 'Browser document' }).getByRole('checkbox').check();
    assert.equal(await readSection.getByRole('button', { name: 'Add Document', exact: true }).count(), 0);
    await readSection.getByRole('button', { name: 'View selected record' }).click();
    const view = readSection.getByRole('form', { name: 'View Document' });
    await view.getByRole('link', { name: 'Download' }).waitFor();
    assert.equal(await view.getByRole('combobox', { name: 'Document type' }).isDisabled(), true);
    assert.equal(await view.getByRole('button', { name: 'Save' }).count(), 0);
    console.log('PASS Chromium Employee tab selection and stale-owner prevention, inline validation/CRUD, download/replace, pending navigation and read-only mode.');
  } finally {
    await browser.close();
  }
}

async function checkRememberedDeepLink() {
  const profile = mkdtempSync(join(tmpdir(), 'pts-documents-remembered-'));
  const target = route + '1003/r/2';
  let context;
  try {
    context = await chromium.launchPersistentContext(profile, browserOptions);
    let page = context.pages()[0] ?? await context.newPage();
    await signIn(page, target, 'EMP-002', undefined, true);
    await page.locator('#employee-documents').waitFor();
    await context.close();
    context = await chromium.launchPersistentContext(profile, browserOptions);
    page = context.pages()[0] ?? await context.newPage();
    await page.goto(app + target);
    await page.locator('#employee-documents').getByRole('button', { name: 'Add Document', exact: true }).waitFor();
    assert.equal(new URL(page.url()).pathname, target);
    await page.goto(app + route + '1003/r/1');
    const section = page.locator('#employee-documents');
    await section.getByRole('button', { name: 'View selected record' }).waitFor();
    assert.equal(await section.getByRole('button', { name: 'Add Document', exact: true }).count(), 0);
    console.log('PASS remembered browser reopen to Employee Documents with owner/editor and read-only enforcement.');
  } finally {
    await context?.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

(async () => {
  assert.equal(process.env.PTS_TEST_DISPOSABLE_SQL, '1', 'Use a fresh, disposable SQL database.');
  await checkApi();
  await checkBrowser();
  await checkRememberedDeepLink();
})().catch(error => { console.error(error); process.exitCode = 1; });
