const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const read = file => fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
const mod = file => read('src/modules/' + file);
for (const [folder, name, id] of [['phoneNumbers','Phone','phoneId'],['addresses','Address','addressId']]) {
  test(`${name} ID is always presentation-only in the loaded editor`, () => {
    const source = mod(`${folder}/form/${name}SectionCrudForm.tsx`);
    assert.doesNotMatch(source, /\{form\.recordId &&/);
    assert.match(source, new RegExp(`fieldName="${id}"[\\s\\S]*?validationRegistration="presentation"[\\s\\S]*?value=\\{form.recordId \\?\\? ''\\}\\s+readOnly`));
    assert.match(source, /onClick=\{\(\) => \{\s*void form\.save\(\);/);
    if (name === 'Address') {
      assert.doesNotMatch(source, /\{props.owner &&/);
      assert.match(source, /props.owner\?\.ownerTypeName/);
      assert.match(source, /props.owner\?\.displayName/);
    }
  });
}
test('User Create has same field order and keeps system values presentation-only', () => {
  const create = mod('users/form/UserCreateForm.tsx');
  const detail = mod('users/form/UserDetailForm.tsx');
  const fields = source => [...source.matchAll(/fieldName="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(fields(create), fields(detail));
  for (const field of ['id','activatedUtc','createdUtc']) {
    assert.match(create, new RegExp(`fieldName="${field}"[^\\n]*value=""[^\\n]*validationRegistration="presentation" readOnly`));
    assert.doesNotMatch(mod('users/config/userCreate.schema.ts'), new RegExp(`ColumnName: '${field}'`));
  }
});
for (const [folder, name] of [['appChoicesGroups','AppChoiceGroup'],['appChoices','AppChoice']]) {
  test(`${name} related availability requires matching successfully loaded owner`, () => {
    const hook = mod(`${folder}/hooks/use${name}DetailPage.ts`);
    assert.match(hook, /setLoadedId\(null\)/);
    assert.match(hook, /setLoadedId\(record\.id\)/);
    assert.match(hook, /savedOwnerId: loadedId === id \? loadedId : null/);
    assert.match(hook, /if \(controller\.signal\.aborted\)/);
    assert.match(hook, /navigateWithinWorkspace\([^;]*String\((?:saved|result)\.id\)\)/);
  });
}
test('Group choices keeps the registered GridId in a metadata-only empty shell', () => {
  const source = mod('appChoicesGroups/form/AppChoiceGroupDetailForm.tsx');
  assert.match(source, /<BsPageColumn xl=\{6\}>\s*\{form.savedOwnerId !== null \? \(/);
  assert.match(source, /groupId=\{form.savedOwnerId\}/);
  assert.match(source, /<UnavailableOwnerSectionGrid[\s\S]*?gridId=\{APPLICATION_GRID_IDS.groupChoices\}[\s\S]*?sectionId="group-choices"/);
  assert.doesNotMatch(source, /groupId=\{0\}/);
});
test('Translation feature visibility and saved-owner availability are separate', () => {
  const source = mod('appChoices/form/AppChoiceDetailForm.tsx');
  assert.match(source, /\{accountLocalizationEnabled && \(/);
  assert.match(source, /<AppChoiceTranslationEditor key=\{form.savedOwnerId \?\? 'unavailable'\} id=\{form.savedOwnerId\}/);
  const editor = mod('appChoices/form/AppChoiceTranslationEditor.tsx');
  assert.match(editor, /if \(!available\) return;/);
  assert.match(editor, /id === null \|\| !available \|\| saving/);
  assert.equal((editor.match(/disabled=\{!available \|\| saving/g) || []).length, 4);
  assert.match(editor, /localizationRequest\([\s\S]*?method: remove \? 'DELETE' : 'PUT'/);
});
test('Documents always render file region; disabled upload has no bound file or callback', () => {
  const source = mod('documents/form/DocumentSectionCrudForm.tsx');
  assert.match(source, /<div className="bs-owned-record-current-file">\s*\{record && editor.id \? \(/);
  assert.match(source, /const canUpload = !readOnly && \(!record \|\| replacing\)/);
  const disabled = source.split('{canUpload ? fileInput : (')[1].split('/>')[0];
  assert.match(disabled, /pendingFile=\{null\}[\s\S]*validationRegistration="presentation"[\s\S]*disabled/);
  assert.doesNotMatch(disabled, /fieldName=|onFileChange=|onRejected=/);
  assert.match(source, /record && !replacing \? DOCUMENT_METADATA_FIELDS : DOCUMENT_FORM_FIELDS/);
  assert.match(source, /documentApi.replace\(owner, recordId, record.rowVersion, file!\)/);
  assert.match(source, /documentApi.update\(owner, recordId, values, record.rowVersion\)/);
  assert.match(source, /documentApi.create\(owner, values, file!\)/);
  assert.match(source, /documentApi.downloadUrl\(owner, editor.id\)/);
  assert.match(source, /setReplacing\(false\);\s*setFile\(null\);\s*validation.change\('file'\)/);
});
test('Both locale catalogs include new messages', () => {
  for (const language of ['en','hi']) {
    const data = JSON.parse(read(`src/app/i18n/locales/${language}/common.json`));
    for (const key of ['SaveAppChoiceGroupFirst','SaveAppChoiceFirst','OwnerUnavailable','NoSavedDocumentFile','DocumentUploadUnavailable']) assert.ok(data[key]);
  }
});
