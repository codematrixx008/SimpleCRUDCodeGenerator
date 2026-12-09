import { BsModuleDetailPage, BsSectionGrid, useBsPageContext } from 'my-bs-controls';
import { useAppData } from '../../../data/FrameworkDataProvider';
export interface RelatedPreviewRow { id: string; ownerId: string; [field: string]: string }
/** Owner-aware display-only preview. Real related CRUD/endpoints require their own business modules.
 * This is NOT the future Employee root filter; it filters within the selected master record only. */
export function CollectionRelatedPage({ collection, title, rows, fields }: {
  collection: string; title: string; rows: readonly RelatedPreviewRow[];
  fields: readonly { key: string; label: string }[];
}) {
  const page = useBsPageContext();
  const [store] = useAppData();
  const master = store.modules[collection]?.find(item => item.id === page.recordId);
  const visible = page.recordId ? rows.filter(row => row.ownerId === page.recordId) : [];
  if (!master) return <div className="detail-card">Select an available {collection} record in List.</div>;
  return <BsModuleDetailPage headings={[{tab:collection,value:String(master.householdName ?? master.policyNumber ?? page.recordId)},{tab:title,value:title}]}>
    <div className="detail-card bs-entity-related">
      <BsSectionGrid title={title} sectionId={`${collection.replaceAll(' ','-').toLowerCase()}-${title.replaceAll(/[^a-zA-Z0-9]+/g,'-').toLowerCase()}`}
        rows={visible} readOnly collapsible defaultOpen renderGrid={({rows:items}) => <div className="bs-related-table-scroll">
          {items.length === 0 ? <div className="bs-related-empty">No related {title.toLowerCase()} demo records for this {collection.toLowerCase()}.</div>
            : <table className="table table-sm bs-related-table"><thead><tr>{fields.map(field => <th key={field.key} scope="col">{field.label}</th>)}</tr></thead>
              <tbody>{items.map(item => <tr key={item.id}>{fields.map(field => <td key={field.key}>{item[field.key] || '—'}</td>)}</tr>)}</tbody>
            </table>}
        </div>} />
    </div>
  </BsModuleDetailPage>;
}
