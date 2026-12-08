import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const client = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { outputFiles } = await build({ absWorkingDir: client, stdin: { contents: `
import React, {useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BsControlProvider, BsComboboxControl, BsDropdownControl, BsInputControl} from './packages/my-bs-controls/src/index.ts';
const short=[{value:'a',label:'Indian Rupee'},{value:'b',label:'Pound Sterling'}];
const long=Array.from({length:40},(_,i)=>({value:String(i),label:'Option '+i}));
function App(){const [options,setOptions]=useState(short);const [hidden,setHidden]=useState(false);const [v,setV]=useState('a'); const [d,setD]=useState('a'); window.grow=()=>setOptions(long);window.hideAnchor=()=>setHidden(true);window.events=[];
return <BsControlProvider><div id="scroll" style={{height:'100vh',overflow:'auto'}}><div style={{height:80}}/><div style={{width:300,marginLeft:40}}><BsDropdownControl id="top" label="Top" options={short} value={d} onChange={setD}/></div><div style={{height:300}}/><div id="anchor" style={{width:300,marginLeft:40}} hidden={hidden}><BsComboboxControl id="currency" label="Currency" options={options} value={v} onChange={setV}/></div><BsInputControl id="next" label="Next"/><div style={{height:300}}/></div></BsControlProvider>}
createRoot(document.getElementById('root')).render(<App/>);`, resolveDir: client, loader:'tsx' }, bundle:true,write:false,outdir:'ui13-fixture',jsx:'automatic',platform:'browser',loader:{'.css':'css','.svg':'dataurl','.woff':'dataurl','.woff2':'dataurl','.ttf':'dataurl','.png':'dataurl'} });
const browser=await chromium.launch({headless:true});
try {
 const page=await browser.newPage({viewport:{width:800,height:550}});
 await page.setContent('<style>body{margin:0}</style><div id="root"></div>');
 for(const f of outputFiles.filter(f=>f.path.endsWith('.css'))) await page.addStyleTag({content:f.text});
 await page.addScriptTag({content:outputFiles.find(f=>f.path.endsWith('.js')).text});
 await page.locator('#currency').waitFor();
 const checkGap=async (selector,popupSelector)=>{
   const anchor=page.locator(selector),popup=page.locator(popupSelector);
   await popup.waitFor({state:'visible'});
   await page.waitForFunction(({selector,popupSelector})=>{const a=document.querySelector(selector)?.getBoundingClientRect(),p=document.querySelector(popupSelector)?.getBoundingClientRect(); return a&&p&&(Math.abs(p.top-a.bottom-4)<=1||Math.abs(a.top-p.bottom-4)<=1)&&p.top>=7&&p.bottom<=innerHeight-7;},{selector,popupSelector});
   const a=await anchor.boundingBox(),p=await popup.boundingBox();assert.ok(Math.abs(a.x-p.x)<=1);assert.ok(Math.abs(a.width-p.width)<=1);
 };
 await page.locator('#top').focus();await page.keyboard.press('ArrowDown');await checkGap('.bs-dropdown-trigger','.bs-dropdown-menu--anchored');await page.keyboard.press('Escape');
 await page.locator('#currency').focus();await page.keyboard.press('ArrowDown');await checkGap('#anchor .bs-combobox','.bs-combobox-popup');
 await page.evaluate(()=>window.grow());await checkGap('#anchor .bs-combobox','.bs-combobox-popup');
 await page.locator('#scroll').evaluate(e=>e.scrollTop=180);await checkGap('#anchor .bs-combobox','.bs-combobox-popup');
 await page.evaluate(()=>window.hideAnchor());await page.locator('.bs-combobox-popup').waitFor({state:'hidden'});
 console.log('PASS actual React dropdown/combobox short/long popup placement, scroll and hidden anchor');
} finally {await browser.close();}
