const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// Original host snapshot only; an explicit external baseline must also exist.
const client = process.env.PTS_CONTACT_CLIENT_ROOT
  ?? path.resolve(__dirname, 'fixtures/contact-baseline/client');
const contacts = path.join(client, 'src/modules/contacts');
const formPath = path.join(contacts, 'form/ContactDetailForm.tsx');
const detailPath = path.join(contacts, 'pages/ContactDetail.tsx');

test('Contact tabs delegate their optional leave guards to the owning page', () => {
  const source = fs.readFileSync(formPath, 'utf8');
  assert.match(source, /tabLeaveValidation\?: Partial<Record<'kyc' \| 'demo', \(\) => boolean \| Promise<boolean>>>/);
  for (const id of ['kyc', 'demo']) {
    assert.ok(source.includes(`validateOnTabLeave={Boolean(tabLeaveValidation?.${id})} onValidateLeave={tabLeaveValidation?.${id}}`));
  }
});

test('Create and Edit retain canonical form binding and the Contact tab control', () => {
  const source = fs.readFileSync(formPath, 'utf8');
  const detail = fs.readFileSync(detailPath, 'utf8');
  assert.match(detail, /<BsFormProvider form=\{form.validation\}/);
  assert.match(detail, /binding=\{edit.binding\}/);
  assert.equal(detail.match(/<ContactDetailForm selectedValues=\{form.values\} updateValues=\{form.setValues\}/g)?.length, 2);
  assert.match(source, /<BsTabControl/);
  assert.match(source, /keepMounted/);
});
