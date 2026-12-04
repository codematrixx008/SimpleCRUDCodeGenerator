import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import assert from 'node:assert/strict';
import { useBsEntityFormSession } from 'bs-session-under-test';
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
Object.assign(globalThis, {
  window: dom.window,
  document: dom.window.document,
  HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true,
});
let session: ReturnType<typeof useBsEntityFormSession<any>>;
let source = { values: { name: 'Original', quantity: 1, enabled: true }, revision: 'r1' };
const captured: any[] = [];
let conflict = false;
function App() {
  session = useBsEntityFormSession({
    recordKey: 'grade:1',
    ...source,
    schema: [
      { field: 'name', label: 'Name' },
      { field: 'quantity', label: 'Quantity' },
      { field: 'enabled', label: 'Enabled' },
    ],
    invalid: () => {
      throw Error('Unexpected invalid form');
    },
    commit: async (patch, context) => {
      captured.push({ patch, context });
      return conflict
        ? { ok: false }
        : { ok: true, values: context.values, revision: 'saved-' + captured.length };
    },
  });
  return null;
}
async function run() {
  const root = createRoot(document.getElementById('root')!);
  await act(async () => root.render(<App />));
  await act(async () => session.setValue('name', 'Dirty'));
  source = { values: { ...source.values }, revision: 'r2' };
  await act(async () => root.render(<App />));
  await act(async () => {
    assert.equal(await session.save(), true);
  });
  assert.equal(captured[0].context.expectedVersion, 'r2');
  assert.deepEqual(captured[0].patch, { name: 'Dirty' });
  await act(async () => session.setValue('name', 'Dirty again'));
  source = { values: { name: 'Concurrent change', quantity: 1, enabled: true }, revision: 'r4' };
  await act(async () => root.render(<App />));
  conflict = true;
  await act(async () => {
    assert.equal(await session.save(), false);
  });
  assert.equal(captured[1].context.expectedVersion, 'saved-1');
  assert.equal(session.values.name, 'Dirty again');
  assert.equal(session.isDirty, true);
  conflict = false;
  await act(async () => session.setValues(() => ({ quantity: 0, enabled: false })));
  await act(async () => {
    assert.equal(await session.save(), true);
  });
  assert.equal(captured[2].patch.quantity, 0);
  assert.equal(captured[2].patch.enabled, false);
  assert.equal(captured[2].context.expectedVersion, 'saved-1');
  await act(async () => root.unmount());
  console.log(
    'PASS actual BS React session: revision-only rebase, dirty/refetch revision capture, conflict retention, successful revision refresh, sparse false/zero. No framework source changes or doubles.',
  );
}
run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
