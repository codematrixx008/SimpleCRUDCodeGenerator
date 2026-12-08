export interface ComboboxEntry {value:string;label:string;disabled?:boolean}

/** Case-insensitive substring matching; options keep their supplied ordering. */
export function filterComboboxOptions<T extends ComboboxEntry>(options:T[], query:string, showAll:boolean, matches: (option:T, term:string)=>boolean = (option, term)=>option.label.toLocaleLowerCase().includes(term)):T[] {
  if (showAll || !query.trim()) return options;
  const term=query.trim().toLocaleLowerCase();
  return options.filter(option=>matches(option, term));
}

/** Moves only through enabled options; -1 means no active suggestion. */
export function nextComboboxIndex(options:readonly Pick<ComboboxEntry, 'disabled'>[], current:number, direction:1|-1):number {
  if (!options.some(option=>!option.disabled)) return -1;
  const valid = Number.isInteger(current) && current >= 0 && current < options.length;
  let index = valid ? current : direction < 0 ? 0 : -1;
  for(let i=0;i<options.length;i++) {
    index=(index+direction+options.length)%options.length;
    if(!options[index].disabled) return index;
  }
  return -1;
}

/** Never commits an arbitrary text draft. Selection is by the option identity. */
export function exactComboboxOption<T extends ComboboxEntry>(options:T[], typed:string):T|undefined {
  const term=typed.trim().toLocaleLowerCase();
  return term ? options.find(option=>!option.disabled && option.label.toLocaleLowerCase()===term) : undefined;
}
