const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const bell = read('src/app/notifications/AppNotificationBell.tsx');
const css = read('src/app/notifications/AppNotificationBell.css');
const tokens = read('src/app/styles/app-theme.tokens.css');
const menu = read('packages/my-bs-controls/src/components/controls/customcomponent/BsActionMenu/BsActionMenu.tsx');

// Execute the exact menu declaration/conditions from the application, not a parallel implementation.
function commands(summary, pending = false, actionPending = false) {
  const source = bell.slice(bell.indexOf('  const moreItems:'), bell.indexOf('  return <AppNavbarPopup'));
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022 } }).outputText;
  const calls = [];
  const items = new Function('summary', 'unread', 'pending', 'action', 'text', 'readAll', 'navigate', 'NOTIFICATION_MANAGEMENT_IDS', 'window', `${js}\nreturn moreItems;`)(
    summary, summary?.unread ?? 0, pending, { pending: actionPending }, (_key, fallback) => fallback,
    () => calls.push(['read']), (...args) => calls.push(['navigate', ...args]), { parent: 2400, delivery: 2405 }, { open: (...args) => calls.push(['open', ...args]) });
  return { items, calls };
}

test('NT-01 More commands preserve access, snapshot semantics and operator-only new tab', () => {
  assert.equal(commands(undefined).items.length, 0);
  assert.equal(commands({ unread: 0, publishingAccess: true }).items.length, 0);
  const ordinary = commands({ unread: 2 });
  assert.equal(ordinary.items.length, 1);
  assert.match(ordinary.items[0].title, /newer arrivals remain unread/);
  ordinary.items[0].onClick(); assert.deepEqual(ordinary.calls, [['read']]);
  assert.equal(commands({ unread: 1 }, true).items[0].disabled, true);
  assert.equal(commands({ unread: 1 }, false, true).items[0].disabled, true);
  const admin = commands({ unread: 1, operatorAccess: true, publishingAccess: true });
  admin.items[1].onClick(); assert.deepEqual(admin.calls, [['navigate', 2405, undefined, 2400]]);
  const operator = commands({ unread: 0, operatorAccess: true, delegatedSendingAccess: true });
  operator.items[0].onClick(); assert.deepEqual(operator.calls, [['open', '/app/notification-operations', '_blank', 'noopener']]);
});

test('NT-01 approved tokens and scoped navbar extension; existing global geometry remains unchanged', () => {
  for (const [key, value] of Object.entries({ 'popup-width': '355px', 'popup-max-height': 'min(65dvh, 560px)', 'popup-radius': '4px', 'padding-inline': '8px', 'row-padding-block': '6px', 'content-gap': '2px', 'action-gap': '4px', 'compact-height': '24px', 'icon-box': '24px' })) {
    assert.ok(tokens.includes(`--app-notification-${key}: ${value};`), key);
  }
  assert.match(tokens, /--app-popup-width: 400px;/);
  assert.match(tokens, /--app-action-height: 28px;/);
  assert.match(bell, /popupClassName="app-notification-popover"/);
  const navbar = read('src/app/layout/header/AppNavbarPopup.tsx');
  assert.match(navbar, /popupClassName\?: string/);
  assert.match(navbar, /placement="bottom-end"/);
  assert.match(navbar, /popupClassName = ''/);
  assert.match(css, /\.bs-anchored-popover\.app-navbar-card\.app-notification-popover\s*\{[^}]*padding: 0;/);
});

test('NT-01 compact grouping, separate footer actions, inline count and unread accessibility', () => {
  assert.equal((css.match(/^\.app-notification-tabs\s*\{/gm) || []).length, 1);
  assert.equal((css.match(/^\.app-notification-list\s*\{/gm) || []).length, 1);
  assert.equal((css.match(/^\.app-notification-item\s*\{/gm) || []).length, 1);
  assert.match(css, /grid-template-columns: repeat\(4, minmax\(0, 1fr\)\)/);
  assert.match(css, /\.app-notification-content\s*\{[^}]*overflow-y: auto/);
  assert.match(css, /-webkit-line-clamp: 2/);
  assert.match(css, /@media \(max-width: 340px\)/);
  assert.match(css, /@media \(max-height: 360px\)/);
  assert.match(bell, /app-notification-filter[\s\S]*NotificationFilterTotalCompact[\s\S]*app-notification-content/);
  assert.match(bell, /app-notification-unread" role="img" aria-label=/);
  assert.match(bell, /<BsActionMenu iconOnly keyboardNavigation/);
  const footer = bell.slice(bell.indexOf('<footer'), bell.indexOf('</footer>'));
  assert.match(footer, /MY_NOTIFICATION_IDS.inbox/);
  assert.match(footer, /summary\?\.publishingAccess \|\| summary\?\.delegatedSendingAccess/);
  assert.doesNotMatch(footer, /NotificationOperations|NotificationReadSnapshot/);
  assert.doesNotMatch(bell, /<(button|input|select|textarea)\b/);
});

test('NT-01 existing list request, cursor, read guards, error handling and connection state retained', () => {
  for (const snippet of ['getNotificationPage(bucket, AbortSignal.any', 'before, unreadOnly)', 'markSnapshotRead(summary)', 'if (working.current || !summary) return', "!item.readUtc && !terminal.has(item.state)", "action.run(item, 'Read')", 'changePage(nextCursor)', 'changePage(); setUnreadOnly(value)', "failure === 'load') refresh(); else void readAll()", "connectionStatus === 'exhausted'", 'if (await openPage({ workspace, parentId, childId, recordId })) props.onClose()']) assert.ok(bell.includes(snippet), snippet);
  assert.doesNotMatch(bell, /action.run\(item, '(Acknowledge|Close|Postpone)'/);
});

test('NT-01 existing shared menu opt-in keyboard handling and localized labels', () => {
  assert.match(menu, /keyboardNavigation = false/);
  assert.match(bell, /closeOnEscape=\{!moreOpen\}/);
  assert.match(bell, /onOpenChange=\{setMoreOpen\}/);
  assert.match(menu, /\[role="menuitem"\]:not\(:disabled\)/);
  assert.match(menu, /\['ArrowDown', 'ArrowUp', 'Home', 'End'\]/);
  assert.match(menu, /event.key === 'Escape'[\s\S]*event.stopPropagation\(\)/);
  assert.match(menu, /trigger.current\?\.focus\(\{ preventScroll: true \}\)/);
  for (const locale of ['en', 'hi']) {
    const messages = JSON.parse(read(`src/app/i18n/locales/${locale}/common.json`));
    for (const key of ['NotificationMoreActions', 'NotificationNeedsActionCompact', 'NotificationFilterTotalCompact', 'NotificationFilterTotalCompactOne', 'NotificationSnapshotReadHelp', 'NotificationFilterTotal']) assert.ok(messages[key], `${locale}:${key}`);
  }
});
