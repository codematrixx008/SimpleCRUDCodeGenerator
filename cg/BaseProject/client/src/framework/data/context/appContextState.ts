import type { StoreState } from '../appData.types';

let readLinks: (() => StoreState['contextLinks']) | undefined;

/** Navigation reducers may read the current link snapshot while Redux is dispatching. */
export function setAppContextLinksReader(reader: () => StoreState['contextLinks']) {
  readLinks = reader;
}

export function currentAppContextLinks() {
  return readLinks?.() ?? {};
}
