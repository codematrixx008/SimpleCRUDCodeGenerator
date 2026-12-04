import type { BsEnterpriseGridFilterModel } from 'my-bs-controls/enterprise-grid';
/** Neutral empty editable List filter state. Not owned by Top Navbar Search. */
export const noGridFilters = (): BsEnterpriseGridFilterModel => ({
  columns:{}, advanced:{id:'root',combinator:'and',rules:[]},
});
