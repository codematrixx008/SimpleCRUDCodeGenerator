import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useState } from 'react';
import { RichTextColorPalette } from './RichTextColorPalette';
import type { Editor } from '@tiptap/core';

export function RichTextTablePanel({ editor, run, close, colors, recentColors, rememberColor }: {
  editor: Editor; run: (action: (editor: Editor) => void) => void; close: () => void;
  colors?: readonly string[]; recentColors: readonly string[]; rememberColor: (value: string) => void;
}) {
  const uiText = useBsMessages();
  const [colorOpen, setColorOpen] = useState(false);
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const [headers, setHeaders] = useState(true);
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= 30;
  const operations = [
    ['Row above', 'addRowBefore'], ['Row below', 'addRowAfter'], ['Delete row', 'deleteRow'],
    ['Column left', 'addColumnBefore'], ['Column right', 'addColumnAfter'], ['Delete column', 'deleteColumn'],
    ['Header row', 'toggleHeaderRow'], ['Header column', 'toggleHeaderColumn'], ['Header cell', 'toggleHeaderCell'],
    ['Merge cells', 'mergeCells'], ['Split cell', 'splitCell'], ['Delete table', 'deleteTable'],
  ] as const;
  return <div className="bs-rte-link-panel" role="group" aria-label="Table tools">
    <div className="bs-rte-tool-group">
      <label>Rows <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" min={1} max={30} value={rows || ''} onChange={e => setRows(Number(e.target.value))} /></label>
      <label>{uiText("Columns", "Columns")} <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" min={1} max={30} value={cols || ''} onChange={e => setCols(Number(e.target.value))} /></label>
      <label><input type="checkbox" checked={headers} onChange={e => setHeaders(e.target.checked)} /> Header row</label>
      <button type="button" disabled={!valid(rows) || !valid(cols) || editor.isActive('table')}
        onClick={() => run(e => { if (e.chain().focus().insertTable({ rows, cols, withHeaderRow: headers }).run()) close(); })}>Insert table</button>
    </div>
    {editor.isActive('table') && <div className="bs-rte-tool-group">
      {operations.map(([label, command]) => <button key={command} type="button" disabled={!editor.can()[command]()}
        onMouseDown={e => e.preventDefault()} onClick={() => run(e => { if (e.chain().focus()[command]().run()) close(); })}>{label}</button>)}
      <button type="button" aria-expanded={colorOpen} onClick={() => setColorOpen(open => !open)}>Cell background</button>
      {colorOpen && <RichTextColorPalette label="Cell background" selected={editor.getAttributes('tableCell').background ?? editor.getAttributes('tableHeader').background ?? ''}
        colors={colors} recent={recentColors} remember={rememberColor} onApply={value => run(e => {
          if (e.chain().focus().setCellAttribute('background', value === 'default' ? null : value).run()) close();
        })} />}
      <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} aria-label="Cell alignment" value="" onChange={event => {
        const value = event.target.value;
        run(e => { if (e.chain().focus().setCellAttribute('textAlign', value === 'reset' ? null : value).run()) close(); });
      }}><option value="" disabled>Cell alignment</option><option value="left">{uiText("Left", "Left")}</option><option value="center">{uiText("Center", "Center")}</option><option value="right">{uiText("Right", "Right")}</option><option value="reset">{uiText("Reset", "Reset")}</option></select>
    </div>}
  </div>;
}
