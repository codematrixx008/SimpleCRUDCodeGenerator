import { useEffect, useState } from 'react';
import { designerApi } from '../../../api/designerApi';
import { addGridRelation, removeGridRelation } from '../../../model/designerGridSettings';
import type { DesignerGridRelation, DesignerGridSettings } from '../../../models/designer/DesignerDocument';
import type { TableSchema } from '../../../types/model';
import { getApiFailure } from '../../../util/httpClient';
import { Panel, Row } from '../shared';

interface GridSourcesEditorProps {
  value: DesignerGridSettings;
  tables: TableSchema;
  onChange: (value: DesignerGridSettings) => void;
}

/** Manages only explicitly registered source relationships. */
export default function GridSourcesEditor({ value, tables, onChange }: GridSourcesEditorProps) {
  const [relations, setRelations] = useState<DesignerGridRelation[]>([]);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    designerApi.gridRelations().then((rows) => {
      if (active) setRelations(rows);
    }).catch((failure: unknown) => {
      if (active) setError(getApiFailure(failure).message);
    });
    return () => { active = false; };
  }, []);
  const name = (id: number) => tables.tables.find((table) => table.id === id)?.name ?? String(id);
  const candidates = value.sources.flatMap((parent) => relations.filter((relation) =>
    relation.ParentTableID === parent.TableID && tables.tables.some((table) => table.id === relation.TableID) &&
    !value.sources.some((source) => source.TableID === relation.TableID))
    .map((relation) => ({ parent, relation })));
  return (
    <Panel title="Registered sources">
      {value.sources.map((source) => (
        <Row key={source.SourceID} label={source.ParentSourceId == null ? 'Root' : 'Joined'}>
          <span>{name(source.TableID)}</span>
          {!value.referenceOnly && source.ParentSourceId != null && (
            <button type="button" className="btn sm" onClick={() => {
              try {
                onChange(removeGridRelation(value, source.SourceID,
                  tables.tables.find((table) => table.id === source.TableID)?.columns.map((column) => column.id) ?? []));
                setError('');
              } catch (failure) { setError(getApiFailure(failure).message); }
            }}>Remove</button>
          )}
        </Row>
      ))}
      {!value.sources.length && <Row label="Root"><span>{name(value.tableId)}</span></Row>}
      {!value.referenceOnly && (
        <select className="select" aria-label="Add registered relationship" value="" disabled={!candidates.length}
          onChange={(event) => {
            if (event.target.value === '') return;
            const selected = candidates[Number(event.target.value)];
            if (!selected) return;
            try { onChange(addGridRelation(value, selected.parent.SourceID, selected.relation)); setError(''); }
            catch (failure) { setError(getApiFailure(failure).message); }
          }}>
          <option value="">{candidates.length ? 'Add registered relationship…' : 'No registered relationships available'}</option>
          {candidates.map(({ parent, relation }, index) => (
            <option key={`${parent.SourceID}-${relation.RelationId}-${relation.TableID}`} value={index}>
              {name(parent.TableID)} → {name(relation.TableID)}
            </option>
          ))}
        </select>
      )}
      {error && <div role="alert" className="small">{error}</div>}
    </Panel>
  );
}
