import type { BsEnterpriseColumnConfig, BsEnterpriseExportFormat, BsEnterpriseGridRow } from '../../core/types';
function csvSafe(value: unknown): string { const s=String(value??''); const safe=/^[\s\r\n]*[=+@\-\t\r]/.test(s) ? `'${s}` : s; return `"${safe.replaceAll('"','""')}"`; }
export function download(name: string, content: string, type: string) {
  const url=URL.createObjectURL(new Blob([content],{type})); const a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
export function exportRows<T extends BsEnterpriseGridRow>(rows: T[], cols: BsEnterpriseColumnConfig[], format: BsEnterpriseExportFormat, name='enterprise-grid') {
  const columns=cols.filter(c=>c.exportable!==false);
  const data=rows.map(r=>Object.fromEntries(columns.map(c=>[c.headerName,r[c.field]??''])));
  if(format==='json') return download(`${name}.json`,JSON.stringify(data,null,2),'application/json');
  if(format==='csv') {const str=[columns.map(c=>csvSafe(c.headerName)).join(','),...rows.map(r=>columns.map(c=>csvSafe(r[c.field])).join(','))].join('\r\n');return download(`${name}.csv`,'\ufeff'+str,'text/csv;charset=utf-8');}
  // XML Spreadsheet 2003 is supported by Excel as .xls; do not label it .xlsx.
  const escape=(v:unknown)=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const xml=`<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Grid"><Table>${[columns.map(c=>c.headerName),...rows.map(r=>columns.map(c=>r[c.field]))].map(values=>`<Row>${values.map(v=>`<Cell><Data ss:Type="String">${escape(v)}</Data></Cell>`).join('')}</Row>`).join('')}</Table></Worksheet></Workbook>`;
  download(`${name}.xls`,xml,'application/vnd.ms-excel');
}
export function parseCSV(text: string): Record<string,string>[] {
  const all:string[][]=[];let row:string[]=[],cell='',quoted=false;
  text=text.replace(/^\ufeff/,'');
  for(let i=0;i<text.length;i++){const ch=text[i];if(ch==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(ch===','&&!quoted){row.push(cell);cell='';}else if((ch==='\n'||ch==='\r')&&!quoted){if(ch==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(v=>v!==''))all.push(row);row=[];cell='';}else cell+=ch;}
  if(quoted)throw new Error('CSV contains an unclosed quoted field.');if(row.length||cell){row.push(cell);all.push(row);}
  const header=all.shift()??[];return all.map(values=>Object.fromEntries(header.map((key,i)=>[key,values[i]??''])));
}
export async function parseImport(file:File):Promise<Record<string,string>[]> {
  const text=await file.text();if(file.name.toLowerCase().endsWith('.json')){const data:unknown=JSON.parse(text);if(!Array.isArray(data))throw new Error('JSON import must contain an array.');return data.map(v=>Object.fromEntries(Object.entries((v??{}) as Record<string,unknown>).map(([k,val])=>[k,String(val??'')])));}
  if(!file.name.toLowerCase().endsWith('.csv'))throw new Error('Only .csv and .json import are available in this build.');return parseCSV(text);
}
