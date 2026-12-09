const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');

const moduleRoot = path.join(__dirname, '../src/modules/applicationLogs');
const read = (file) => readFileSync(path.join(moduleRoot, file), 'utf8');

test('log detail mounts only the two required section components in the standard layout', () => {
  const form = read('form/ApplicationLogDetailForm.tsx');
  assert.deepEqual([...form.matchAll(/<(\w+Section)\b/g)].map((match) => match[1]), [
    'LogInformationSection', 'RelatedApiRequestSection',
  ]);
  assert.match(form, /<BsFieldScope\b/);
  assert.match(form, /<BsPageColumns layout="grid">/);
  assert.equal([...form.matchAll(/<BsPageColumn xl=\{6\}>/g)].length, 2);
  assert.doesNotMatch(form, /BsTabControl|BsTabPage|LogExceptionSection|LogRequestTimelineSection|DatabaseLogsOnly/);
});

test('both sections use schema-bound read-only BS controls and contain no helper paragraphs', () => {
  for (const name of ['LogInformationSection', 'RelatedApiRequestSection']) {
    const section = read(`sections/${name}.tsx`);
    assert.match(section, /<BsSectionForm\b/);
    assert.match(section, /<BsFieldScope schema=/);
    assert.doesNotMatch(section, /<(?:input|textarea|button|select|p)\b/);
    const controls = [...section.matchAll(/<Bs(?:Input|TextArea)Control\b[\s\S]*?\/>/g)];
    assert.ok(controls.length > 0);
    for (const [control] of controls) {
      assert.match(control, /\breadOnly\b/);
      assert.match(control, /clearable=\{false\}/);
    }
  }
  const schema = read('config/applicationLog.schema.ts');
  assert.match(schema, /IsReadOnly: true/);
  assert.match(schema, /display\('message',[^\n]+ControlType: 'TXA'/);
  assert.doesNotMatch(read('sections/RelatedApiRequestSection.tsx'), /RequestCorrelationNote|MultipleRequestSummaries|FrontendCorrelationNote/);
});

test('the existing page shell and back action remain, and timeline support is retained off-page', () => {
  assert.match(read('pages/ApplicationLogsDetail.tsx'), /<BsModuleDetailPage>/);
  assert.match(read('hooks/useApplicationLogsDetailPage.ts'), /ActionId\.BackToList/);
  assert.match(read('config/applicationLog.gridIds.ts'), /timeline: APPLICATION_GRID_IDS\.applicationLogTimeline/);
  assert.match(readFileSync(path.join(__dirname, '../packages/grid-query-core/src/application-grid-ids.mjs'), 'utf8'), /applicationLogTimeline:\s*1022/);
  assert.match(read('sections/LogRequestTimelineSection.tsx'), /APPLICATION_LOG_GRID_IDS\.timeline/);
});


test('LG-01 saved exception and structured context remain inside Log Information', () => {
  const section = read('sections/LogInformationSection.tsx');
  assert.match(section, /fieldName="exception"[\s\S]*?value=\{log.exception/);
  assert.match(section, /fieldName="otherInfo"[\s\S]*?value=\{formatLogContext\(log.otherInfo\)\}/);
  const schema = read('config/applicationLog.schema.ts');
  assert.match(schema, /display\('exception',[^\n]+ControlType: 'TXA'/);
  assert.match(schema, /display\('otherInfo',[^\n]+ControlType: 'TXA'/);
});
