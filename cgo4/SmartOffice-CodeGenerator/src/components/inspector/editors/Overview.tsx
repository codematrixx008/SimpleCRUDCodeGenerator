import type { Doc, PageNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import OrderList from '../OrderList';
import { Panel, ValidationList } from '../shared';

interface OverviewProps {
  doc: Doc;
  page: PageNode | null;
  api: EditorApi;
  warnings: string[];
}

/** Inspector body used when nothing is selected. */
export default function Overview({ doc, page, api, warnings }: OverviewProps) {
  const pages = doc.pages || [];
  return (
    <>

      {!pages.length ? (
        <Panel title="No page yet">
          <div className="btn-group">
            <button className="btn sm primary" onClick={api.addPage}>
              + New Page
            </button>
          </div>
        </Panel>
      ) : (
        <OrderList
          title="Pages"
          items={pages}
          activeId={page?.id}
          onSelect={(id) => api.select('Page', id)}
          api={{ moveIndex: (id, dir) => api.movePage(id, dir) }}
          emptyText="No pages."
          addLabel="Add page"
          onAdd={api.addPage}
        />
      )}

      <Panel title="Schemas">
        <div className="summary-row">
          <span>Tab schema</span>
          <b>{doc.schemas?.tabs?.tabs?.length || 0} parents</b>
        </div>
        <div className="summary-row">
          <span>Section schema</span>
          <b>{doc.schemas?.sections?.sections?.length || 0} sections</b>
        </div>
        <div className="summary-row">
          <span>Table schema</span>
          <b>{doc.schemas?.tables?.tables?.map((t) => t.name).join(', ') || 'none'}</b>
        </div>
        <div className="btn-group">
          <button className="btn sm" onClick={() => api.openSchemas('tabs')}>
            Tabs JSON
          </button>
          <button className="btn sm" onClick={() => api.openSchemas('sections')}>
            Sections JSON
          </button>
          <button className="btn sm" onClick={() => api.openSchemas('table')}>
            Table JSON
          </button>
        </div>
      </Panel>

      {/*       <Panel title={`Validation ${warnings.length ? `(${warnings.length})` : '✓'}`}>
        <ValidationList warnings={warnings} />
      </Panel> */}
    </>
  );
}
