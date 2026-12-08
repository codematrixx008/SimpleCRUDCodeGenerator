// Interactive, operator-guided capture of the running application. No credentials are stored.
const { mkdir, writeFile, readFile } = require('node:fs/promises');
const { createInterface } = require('node:readline/promises');
const path = require('node:path');
const { stdin, stdout } = require('node:process');

const steps = [
  ['admin', 'Admin workspace', 'Sign in with the standalone ADMIN account; verify the two notification menus.'],
  ['admin', 'Navbar quick access', 'Open the notification bell and inspect the inbox and authorized shortcuts.'],
  ['admin', 'Management list', 'Open Notification Management > List; inspect the published-notice grid.'],
  ['admin', 'Compose notice', 'Open Compose and enter a normal test subject and message.'],
  ['admin', 'Draft persistence', 'Save two independent test drafts, select the first from Saved drafts, reload it and confirm both remain listed.'],
  ['admin', 'Module-specific lock setup', 'Select Critical L1, choose a non-Employee business module and inspect the scope and expiry before publishing. Use a disposable recipient.'],
  ['admin', 'Audience lookup and preview', 'Select a test user via lookup and preview the recipient list; verify no duplicate recipients.'],
  ['admin', 'Publish and detail', 'Confirm the preview and publish a normal test notice; inspect the Detail tab.'],
  ['admin', 'Recipient progress', 'Open Recipients for the published test notice; inspect the GridId rows.'],
  ['admin', 'Activity', 'Open Activity for the selected notice; inspect audit events.'],
  ['admin', 'Delivery', 'Open Delivery and refresh the live diagnostic snapshot.'],
  ['admin', 'Policies', 'Open Policies and inspect L1/L2/L3 configuration and fixed L3 rules.'],
  ['employee', 'Employee workspace', 'Sign in as a test employee in this independent browser context; inspect permitted menus.'],
  ['employee', 'Inbox', 'Open My Notifications > Inbox and select the normal test notice.'],
  ['employee', 'Received detail', 'Open Detail; inspect the message and mark the notice read.'],
  ['employee', 'Needs Action', 'Ask ADMIN to publish a test L1 notice with a valid expiry; inspect the pending action list.'],
  ['employee', 'Postponed', 'Postpone the L1 notice using an allowed interval; inspect Postponed.'],
  ['employee', 'History', 'Acknowledge the test L1 notice; inspect History.'],
  ['admin', 'Publish scoped test notice', 'Publish a Critical L1 notice scoped to Department with a valid expiry and one non-admin test recipient.'],
  ['employee', 'Module write restriction', 'Verify that Department writes are refused, other authorized module writes remain available, and acknowledge the scoped notice.'],
  ['employee', 'Preferences', 'Open Preferences; inspect browser alert and quiet-hours options.'],
  ['employee', 'Delegated compose', 'Use an explicitly authorized test sender and select an eligible test recipient; compose a Normal notice.'],
  ['employee', 'Sent list', 'Publish the delegated test notice and open Sent.'],
  ['employee', 'Sent detail', 'Open Sent Detail and inspect sender-owned recipient progress (GridId 1041).'],
  ['second', 'Second session', 'Sign in as the SAME test employee in an independent browser context.'],
  ['admin', 'Publish strict lock', 'Publish Critical L3 to the test employee only; verify no administrator recipient.'],
  ['employee', 'Strict lock — session 1', 'Verify the global non-dismissible lock and no postpone control.'],
  ['second', 'Strict lock — session 2', 'Verify that the second session is also locked.'],
  ['employee', 'Acknowledge and unlock', 'Acknowledge in the first session and inspect the restored workspace.'],
  ['second', 'Cross-session unlock', 'Verify that the second session restores access after the acknowledgement.'],
  ['admin', 'Final recipient audit', 'Refresh recipient and activity grids; confirm the acknowledgement is recorded.'],
  ['admin', 'Reminder and withdrawal', 'Use a separate eligible test notice; verify audited reminder and withdrawal actions.'],
  ['employee', 'Browser reminder delivery', 'With browser alerts enabled and a valid subscription, inspect the actual reminder alert if delivered; otherwise record the reason and skip.'],
  ['employee', 'Hindi localization', 'Select Hindi through the existing language menu and inspect localized notification headings and grid labels.'],
];

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ZIP stored entries; CRC32 is required even when PNG files are already compressed.
function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

async function zipScreenshots(output, files) {
  const local = [];
  const directory = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(path.basename(file));
    const data = await readFile(file);
    const crc = crc32(data);
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0); header.writeUInt16LE(20, 4); header.writeUInt32LE(crc, 14);
    header.writeUInt32LE(data.length, 18); header.writeUInt32LE(data.length, 22); header.writeUInt16LE(name.length, 26);
    local.push(header, name, data);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6);
    entry.writeUInt32LE(crc, 16); entry.writeUInt32LE(data.length, 20); entry.writeUInt32LE(data.length, 24);
    entry.writeUInt16LE(name.length, 28); entry.writeUInt32LE(offset, 42);
    directory.push(entry, name);
    offset += header.length + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(directory.reduce((size, part) => size + part.length, 0), 12); end.writeUInt32LE(offset, 16);
  await writeFile(output, Buffer.concat([...local, ...directory, end]));
}

async function capture() {
  const { chromium } = require('playwright');
  const url = process.env.APP_URL || 'http://localhost:5173';
  const output = path.resolve(process.env.NOTIFICATION_SCREENSHOT_DIR || 'notification-screenshots');
  await mkdir(output, { recursive: true });
  const input = createInterface({ input: stdin, output: stdout });
  const browser = await chromium.launch({ headless: false });
  const files = [];
  const records = [];
  try {
    const pages = {};
    for (const account of ['admin', 'employee', 'second']) {
      const context = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
      pages[account] = await context.newPage();
      await pages[account].goto(url, { waitUntil: 'domcontentloaded' });
    }
    const annotationContext = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
    const annotationPage = await annotationContext.newPage();
    console.log('Use only disposable test data. Never capture passwords, activation tokens, real employee data or confidential notices.');
    for (const [index, [account, title, description]] of steps.entries()) {
      const page = pages[account];
      const number = String(index + 1).padStart(2, '0');
      await page.bringToFront();
      const choice = (await input.question(`\n${number}. ${title} [${account}]\n${description}\nEnter = capture verified screen; s = skip; q = finish: `)).trim().toLowerCase();
      if (choice === 'q') break;
      if (choice === 's') { records.push(`${number}. SKIPPED — ${title}`); continue; }
      const screenshot = await page.screenshot({ animations: 'disabled' });
      const banner = `${number}. ${title}`;
      await annotationPage.setContent(`<html><body style="margin:0;font:18px Arial,sans-serif;background:#fff"><header style="padding:18px 24px;background:#edf3f8;color:#213b50"><h1 style="font-size:24px;margin:0 0 8px">${escapeHtml(banner)}</h1><p style="margin:0">${escapeHtml(description)}</p></header><img alt="Captured application" style="display:block;width:1600px" src="data:image/png;base64,${screenshot.toString('base64')}"></body></html>`);
      await annotationPage.locator('img').evaluate(image => image.decode());
      const file = path.join(output, `${number}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/-$/, '')}.png`);
      await annotationPage.screenshot({ path: file, fullPage: true, animations: 'disabled' });
      files.push(file); records.push(`${number}. CAPTURED — ${title} (operator-confirmed)`);
    }
  } finally {
    input.close();
    await browser.close();
    const manifest = path.join(output, 'capture-log.txt');
    await writeFile(manifest, `Actual captured application screens, manually confirmed. Not an automated acceptance test.\n${records.join('\n')}\nCaptured: ${files.length}/${steps.length}\n`);
    if (files.length) await zipScreenshots(`${output}.zip`, [...files, manifest]);
  }
}

if (require.main === module) capture().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { crc32, zipScreenshots, steps };
