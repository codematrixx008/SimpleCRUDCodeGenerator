// Test-only projection of the existing SQL seeds; never imported by application runtime.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const seedDir = path.join(__dirname, '../../../database/SeedData');
const result = { pages: [], tabs: [], sections: [], rows: [] };
const layouts = [];
const keys = { apppages: 'pages', apptabs: 'tabs', appsections: 'sections' };
function camel(k) { return k.trim().toLowerCase().replace(/^(page|tab|section|grid|layout|parentlayout|sortorder|positionindex|iscollapsible|defaultexpanded|sectionname|pagekey)(id)?$/, (v) => ({pageid:'pageId',tabid:'tabId',sectionid:'sectionId',gridid:'gridId',layoutid:'layoutId',parentlayoutid:'parentLayoutId',sortorder:'sortOrder',positionindex:'positionIndex',iscollapsible:'isCollapsible',defaultexpanded:'defaultExpanded',sectionname:'sectionName',pagekey:'pageKey'}[v] || v)); }
function value(s) { s=s.trim(); if (/^null$/i.test(s)) return null; if (/^-?\d+$/.test(s)) return Number(s); if (/^N?'(?:[^']|'')*'$/i.test(s)) return s.replace(/^N?'/i,'').slice(0,-1).replace(/''/g,"'"); throw Error('Unsupported identity seed token '+s); }
for (const name of fs.readdirSync(seedDir).filter(n=>/\.sql$/.test(n)).sort()) {
  const sql=fs.readFileSync(path.join(seedDir,name),'utf8');
  for (const m of sql.matchAll(/\bINSERT\s+(?:dbo\.|@)(AppPages|AppTabs|AppSections|AppLayoutMappings|Tabs|Sections)\b\s*(?:\(([^)]*)\))?\s*VALUES\s*([^;]+);/gi)) {
    const table=m[1].toLowerCase();
    const columns=m[2]?.split(',').map(camel) ?? (table==='tabs' ? ['tabId','tabname','tabtitle','tabtype','sortOrder','gridId',...(name.startsWith('030')?['parentLayoutId','layoutId']:[])] : ['sectionId','sectionName','sectiontitle','parentLayoutId','sortOrder','layoutId']);
    for (const row of m[3].matchAll(/\(([^()]*)\)/g)) {
      const cells=row[1].match(/N?'(?:[^']|'')*'|[^,]+/gi).map(value);
      assert.equal(cells.length,columns.length,name+': '+table);
      const obj=Object.fromEntries(columns.map((c,i)=>[c,cells[i]]));
      if(table==='applayoutmappings') layouts.push(obj);
      else if(table==='tabs') { result.tabs.push(obj); layouts.push({layouttype:'Tab',tabId:obj.tabId,parentLayoutId:obj.parentLayoutId??900100,layoutId:obj.layoutId??910099+obj.sortOrder}); }
      else if(table==='sections') {result.sections.push({...obj,isCollapsible:1,defaultExpanded:1}); layouts.push({layouttype:'Section',sectionId:obj.sectionId,parentLayoutId:obj.parentLayoutId,layoutId:obj.layoutId});}
      else result[keys[table]].push(obj);
    }
  }
  for (const m of sql.matchAll(/UPDATE\s+dbo\.AppSections\s+SET\s+SectionType=N'Grid',GridID=(\d+)\s+WHERE\s+SectionID=(\d+)/gi)) {const s=result.sections.find(x=>x.sectionId===+m[2]);assert.ok(s);s.gridId=+m[1];}
}
// Multiple idempotent seed scripts repeat existing definitions. Accept only compatible repeats.
function dedupe(items, field) {
  const map=new Map();
  for(const item of items){const prior=map.get(item[field]);if(prior){for(const key of Object.keys(item)) if(prior[key]!==undefined && item[key]!==undefined) assert.equal(item[key],prior[key],`Conflicting ${field} ${item[field]} ${key}`);} map.set(item[field],{...prior,...item});}
  return [...map.values()];
}
const uniqueLayouts=dedupe(layouts,'layoutId');
layouts.splice(0,layouts.length,...uniqueLayouts);
for(const [kind,field] of [['pages','pageId'],['tabs','tabId'],['sections','sectionId']]) {
  result[kind]=dedupe(result[kind],field);
  for(const obj of result[kind]) {const match=layouts.filter(l=>l[field]===obj[field]);assert.equal(match.length,1,kind+' '+obj[field]);Object.assign(obj,{layoutId:match[0].layoutId,parentLayoutId:match[0].parentLayoutId});}
  assert.equal(new Set(result[kind].map(x=>x[field])).size,result[kind].length);
}
result.rows=layouts.filter(l=>l.layouttype==='Row');
for(const [table,count] of [['AppPages',result.pages.length],['AppTabs',result.tabs.length],['AppSections',result.sections.length],['AppLayoutMappings',layouts.length]]) assert.ok(fs.readFileSync(path.join(seedDir,'../Verification/NavigationManifest.sql'),'utf8').includes(`FROM dbo.${table}) <> ${count}`),`${table} count ${count}`);
module.exports=result;
