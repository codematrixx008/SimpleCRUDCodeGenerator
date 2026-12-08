import { createBsChannelLinkRenderers } from 'my-bs-controls';
import type { BsEnterpriseGridRow } from 'my-bs-controls/enterprise-grid';
/** Business field mapping only; safe link presentation is library-owned. */
export const gridLinkRenderers = createBsChannelLinkRenderers<BsEnterpriseGridRow>({
  dialValue: row => row.fullPhone, emailIsWebsite: row => String(row.type) === 'Web Site', mapQuery: row => row.completeAddress,
});
