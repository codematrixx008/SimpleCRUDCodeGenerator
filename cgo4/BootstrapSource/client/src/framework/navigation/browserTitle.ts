export function composeBrowserTitle(moduleLabel:string,pageLabel:string,recordLabel:string|undefined,brand:string):string {
  const parts=[moduleLabel,recordLabel,pageLabel].map(value=>value?.replace(/[\x00-\x1f]/g,' ').trim()).filter(Boolean) as string[];
  return `${[...new Set(parts)].join(' · ')} — ${brand}`.slice(0,180);
}
