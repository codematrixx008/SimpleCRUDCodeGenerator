import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { outputFiles } = await build({ absWorkingDir: client, stdin: { contents: `
import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BsControlProvider, BsInputControl, BsDropdownControl, BsComboboxControl, BsCheckboxControl, BsTextAreaControl } from 'my-bs-controls';
const options = [{value:'a',label:'Alpha'},{value:'b',label:'Disabled',disabled:true},{value:'c',label:'Charlie'}];
window.events = [];
function App(){ const [text,setText]=useState('Hello'); const [choice,setChoice]=useState('a'); const [combo,setCombo]=useState('a'); const [checked,setChecked]=useState(false);
return <BsControlProvider defaults={{enterKeyBehavior:'default'}}><form onSubmit={e=>{e.preventDefault();window.events.push('submit')}}>
<BsInputControl id="first" label="First" value={text} onChange={e=>setText(e.target.value)}/>
<BsDropdownControl id="choice" label="Choice" value={choice} options={options} onChange={v=>{setChoice(v);window.events.push('choice:'+v)}}/>
<BsComboboxControl id="combo" label="Combo" value={combo} options={options} onChange={v=>{setCombo(v);window.events.push('combo:'+v)}}/>
<BsInputControl id="last" label="Last" enterKeyBehavior="nextField"/>
<BsTextAreaControl id="notes" label="Notes"/>
<BsCheckboxControl id="check" label="Check" checked={checked} onValueChange={v=>setChecked(v)} onChange={()=>window.events.push('checkbox')}/>
</form></BsControlProvider>}
createRoot(document.getElementById('root')).render(<App/>);`, resolveDir: client, loader: 'tsx' }, bundle: true, write: false, outdir: 'keyboard-fixture', jsx: 'automatic', platform: 'browser', loader: { '.css': 'empty' } });
const browser = await chromium.launch({ headless: true });
try {
    const page = await browser.newPage();
    await page.setContent('<div id="root"></div>');
    await page.addScriptTag({ content: outputFiles.find(f => f.path.endsWith('.js')).text });
    await page.locator('#first').waitFor();
    const focus = () => page.evaluate(() => document.activeElement?.id);
    await page.locator('#first').focus(); await page.keyboard.press('Tab'); assert.equal(await focus(), 'choice');
    await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Tab'); assert.equal(await focus(), 'combo');
    assert.deepEqual(await page.evaluate(() => window.events), ['choice:c']);
    await page.keyboard.press('Shift+Tab'); assert.equal(await focus(), 'choice');
    await page.keyboard.press('Delete'); assert.equal(await page.evaluate(() => window.events.at(-1)), 'choice:');
    await page.keyboard.press('Space'); await page.keyboard.press('Enter'); assert.equal(await focus(), 'choice');
    await page.keyboard.press('Tab'); assert.equal(await focus(), 'combo');
    await page.keyboard.press('Alt+Delete'); assert.equal(await page.evaluate(() => window.events.at(-1)), 'combo:');
    await page.keyboard.press('Tab'); assert.equal(await focus(), 'last');
    await page.keyboard.press('Enter'); assert.equal(await focus(), 'notes');
    await page.keyboard.press('Enter'); assert.equal(await page.locator('#notes').inputValue(), '\n');
    await page.locator('#check').focus(); await page.keyboard.press('Space'); assert.equal(await page.locator('#check').isChecked(), true);
    assert.equal(await page.evaluate(() => window.events.filter(e=>e==='checkbox').length), 1);
    assert.equal(await page.evaluate(() => window.events.includes('submit')), false);
    console.log('PASS actual Chromium focus order, selection, clearing, Enter-as-Tab, textarea and checkbox interaction');
} finally { await browser.close(); }
