const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { loadLocalTypeScript } = require('./helpers/local-typescript-loader.cjs');
const grid = path.resolve(__dirname, '../src/components/controls/customcomponent/BsEnterpriseDataGrid');
const load = loadLocalTypeScript();
const { remoteBatchSize } = load(path.join(grid, 'features/pagination/remoteBatchSize.ts'));
const { hasMoreRows } = load(path.join(grid, 'features/scrolling/scrolling.ts'));

test('All uses a positive bounded remote batch even with standard 250-row options', () => {
  assert.equal(remoteBatchSize(0), 100);
  assert.equal(remoteBatchSize(0, [10, 25, 50, 100, 250]), 100);
  assert.equal(remoteBatchSize(0, [10, 25, 50, 100]), 100);
});

test('All respects smaller configured maximum and ignores invalid options', () => {
  assert.equal(remoteBatchSize(0, [12, 25, 50]), 50);
  assert.equal(remoteBatchSize(0, [10, 25]), 25);
  assert.equal(remoteBatchSize(0, [0, -1, NaN, 2.5]), 100);
  assert.equal(remoteBatchSize(0, [0, 1]), 1);
});

test('ordinary page sizes retain their established behavior', () => {
  for (const size of [1, 10, 25, 50, 100, 250]) assert.equal(remoteBatchSize(size), size);
  assert.equal(remoteBatchSize(500), 250);
});

test('All loads beyond 100 and 250 with unchanged page boundaries', () => {
  const batch = remoteBatchSize(0);
  const total = 251;
  let received = 0;
  for (let page = 0; ; page++) {
    const rows = Math.min(batch, total - received);
    assert.ok(rows > 0 && rows <= 100);
    received += rows;
    if (!hasMoreRows(rows, page, batch, total)) break;
  }
  assert.equal(received, total);
  assert.equal(hasMoreRows(0, 0, batch, 0), false);
});

test('shared base grid uses resolved batch for remote requests and preserves All scroll mode', () => {
  const source = fs.readFileSync(path.join(grid, 'core/BsBaseDataGrid.tsx'), 'utf8');
  assert.match(source, /remoteBatchSize\(state\.pageSize, config\.pageSizeOptions\)/);
  assert.match(source, /serverMode && state\.pageSize === 0/);
  assert.match(source, /page: state\.page, pageSize: batchSize/);
  assert.match(source, /if \(serverMode\) remote\.loadNext\(\)/);
  assert.match(source, /: state\.pageSize > 0 \? Math\.min\(250, state\.pageSize\) : 250/);
});
