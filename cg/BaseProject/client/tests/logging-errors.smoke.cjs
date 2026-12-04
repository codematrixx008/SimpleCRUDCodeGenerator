// Live local application check intentionally requires no database or fixture writes.
// Run API with a test-only unreachable SQL connection to verify safe outage handling.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.PTS_TEST_CHROMIUM || '/usr/bin/chromium', headless: true,
    args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  const failures=[]; page.on('pageerror',error=>failures.push(error.message));
  try {
    await page.goto(process.env.PTS_TEST_APP || 'http://127.0.0.1:5173/login');
    await page.getByRole('button',{name:'Sign in',exact:true}).waitFor();
    assert.match(await page.title(), /BTS Office Employee/);
    const direct = await page.evaluate(async()=>{const r=await fetch('/api/auth/me');return {status:r.status,reference:r.headers.get('X-Request-ID')};});
    assert.equal(direct.status,401);assert.ok(direct.reference);
    const code=page.getByLabel('User code',{exact:true});
    const password=page.getByLabel('Password',{exact:true});
    await code.fill('LOGGING-SMOKE'); await password.fill('Synthetic-test-only');
    const response=page.waitForResponse(r=>r.url().endsWith('/api/auth/login') && r.request().method()==='POST');
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    const rejected=await response;
    assert.ok(rejected.status()>=500,`Use the documented unreachable test database; received ${rejected.status()}`);
    const text=await rejected.text();assert.ok(!text.includes('SqlException') && !text.includes('Password='));
    await page.getByRole('alert').filter({hasText:'Reference:'}).waitFor();
    assert.equal(await code.inputValue(),'LOGGING-SMOKE');assert.equal(await password.inputValue(),'Synthetic-test-only');
    assert.equal(failures.length,0,failures.join('\n'));
    await page.context().setOffline(true);
    await page.getByRole('button',{name:'Sign in',exact:true}).click();
    await page.getByRole('alert').filter({hasText:'Unable to connect'}).waitFor();
    assert.equal(await code.inputValue(),'LOGGING-SMOKE');assert.equal(await password.inputValue(),'Synthetic-test-only');
    console.log('PASS: live Chromium brand, status-only reference, safe API outage, visible support reference, retained form values, offline recovery message, no uncaught page errors.');
  } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
