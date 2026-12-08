import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { outputFiles } = await build({ absWorkingDir: client, stdin: { contents: `
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BsToastProvider,useBsNotify} from 'my-bs-controls';
function Controls(){const n=useBsNotify();return <><button id="emit" onClick={()=>n.success('Saved')}>Save</button><button id="queue" onClick={()=>{for(let i=0;i<5;i++)n.info('Item '+i,{duration:0});}}>Queue</button><button id="dup" onClick={()=>{n.error('Duplicate',{duration:0,operationId:'same'});n.error('Duplicate',{duration:0,operationId:'same'});}}>Duplicate</button></>}
function App(){const [account,setAccount]=useState(1);return <><button id="reset" onClick={()=>setAccount(a=>a+1)}>Switch account</button><BsToastProvider key={account}><Controls/></BsToastProvider></>}
createRoot(document.getElementById('root')).render(<App/>);`, resolveDir: client, loader: 'tsx' }, bundle:true,write:false,outdir:'toast-fixture',jsx:'automatic',platform:'browser',loader:{'.css':'empty'}});
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage();
 await page.setContent('<div id="root"></div>');
 await page.addScriptTag({content:outputFiles.find(f=>f.path.endsWith('.js')).text});
 const host=page.locator('[data-bs-toast-host]'), item=host.locator('[data-toast-kind]');
 await page.locator('#emit').click();
 await item.waitFor(); assert.equal(await host.count(),1); assert.equal(await item.getAttribute('data-toast-kind'),'success');
 await page.waitForTimeout(700); assert.equal(await item.count(),1);
 await item.waitFor({state:'detached',timeout:4000});
 await page.locator('#queue').click(); assert.equal(await item.count(),3);
 await item.first().getByRole('button').click(); assert.equal(await item.count(),3); assert.match(await host.innerText(),/Item 3/);
 await page.locator('#reset').click(); assert.equal(await item.count(),0);
 await page.locator('#dup').click(); assert.equal(await item.count(),1);
 await page.locator('#reset').click(); assert.equal(await item.count(),0);
 console.log('PASS Toast host, duration, FIFO promotion, manual dismiss, duplicate ID and account isolation');
} finally {await browser.close();}
