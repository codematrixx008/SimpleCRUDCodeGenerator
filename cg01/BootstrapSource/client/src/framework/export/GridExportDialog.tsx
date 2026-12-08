import { useOperationFeedback } from '../feedback/useOperationFeedback';
import { BS_INTERNAL_AUTO_COMPLETE } from 'my-bs-controls';
import { useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { BsButtonControl, BsCheckboxControl, BsDateRangeControl, BsDialogBox, BsDropdownControl, getBsDateRangeError, useBsMessages } from 'my-bs-controls';
import type { BsGridDownloadFormat, BsGridExportContext } from 'my-bs-controls/enterprise-grid';
import { downloadExport } from './downloadExport';
import { defaultExportFormats } from './exportPolicy';
import { exportRequest, initialExportDates } from './exportRequest';
import './GridExportDialog.css';

export function GridExportDialog({ grid, format, timeZone, headerLanguage, onClose }: {
  grid: BsGridExportContext;
  format?: BsGridDownloadFormat;
  timeZone: string;
  headerLanguage?: string;
  onClose: () => void;
}) {
  const text = useBsMessages();
  const feedback = useOperationFeedback();
  const running = useRef<AbortController | null>(null);
  const count = grid.selectedIds.length;
  const formats = grid.formats ?? defaultExportFormats;
  const selectedAllowed = grid.allowSelected !== false && count > 0;
  const allAllowed = grid.allowAllMatching !== false;
  const [checkedOnly, setCheckedOnly] = useState(selectedAllowed);
  const [chosenFormat, setFormat] = useState<BsGridDownloadFormat>(format ?? formats[0] ?? 'csv');
  const canSubmit = formats.includes(chosenFormat) && (checkedOnly ? selectedAllowed : allAllowed);
  const [dateMode, setDateMode] = useState<'last7' | 'custom' | 'all'>(grid.dateRangeLabel ? 'last7' : 'all');
  const allDates = dateMode === 'all';
  const [dates, setDates] = useState(() => initialExportDates(timeZone));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useLayoutEffect(() => () => { running.current?.abort(); }, []);

  function close() {
    running.current?.abort();
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current || !canSubmit) return;
    const range = allDates ? undefined : dates;
    if (range && getBsDateRangeError({ from: range.FromDate, to: range.ToDate }, true)) {
      const message = text('InvalidExportDateRange', 'Enter valid From and To dates in order.');
      setError(message);
      feedback.notify.error(message);
      return;
    }

    const controller = new AbortController();
    running.current = controller;
    setBusy(true);
    setError('');
    try {
      await downloadExport(exportRequest(grid, timeZone, chosenFormat, checkedOnly, range, headerLanguage), controller.signal);
      if (!controller.signal.aborted) { feedback.notify.success(text('ExportDownloadPrepared', 'Export download prepared.')); onClose(); }
    } catch (issue) {
      if (!controller.signal.aborted) { setError(issue instanceof Error ? issue.message : String(issue)); feedback.failed(issue); }
    } finally {
      running.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  const formatLabels = {
    csv: 'CSV', xlsx: text('ExcelWorkbook', 'Excel (.xlsx)'), pdf: 'PDF',
  };
  return (
    <BsDialogBox isOpen manageFocus panelClassName="grid-export-dialog" title={text('ExportRecords','Export records')} message="" buttonConfig={[]} onClose={close} onCancel={close} onConfirm={()=>undefined} footerContent={null}>
      <form autoComplete={BS_INTERNAL_AUTO_COMPLETE} onSubmit={submit} aria-busy={busy}>
        {format ? (
          <p>{text('Format', 'Format')} <strong>{formatLabels[format]}</strong></p>
        ) : (
          <BsDropdownControl autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={chosenFormat} disabled={busy} onChange={value => setFormat(String(value) as BsGridDownloadFormat)} label={String(text('Format', 'Format'))} clearable={false} options={formats.map(value => ({ value, label: String(formatLabels[value]) }))} />
        )}
        <label className="grid-export-check">
          <BsCheckboxControl  checked={checkedOnly} disabled={busy || !selectedAllowed || !allAllowed}
            onChange={event => setCheckedOnly(event.target.checked)} />
          {text('ExportCheckedRecordsOnly', 'Export checked records only')} ({count})
        </label>
        {grid.dateRangeLabel && (
          <fieldset disabled={busy}>
            <legend>{text('text.' + grid.dateRangeLabel, grid.dateRangeLabel)}</legend>
            <BsDropdownControl autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={dateMode} onChange={value => {
                const mode = String(value) as typeof dateMode;
                if (mode === 'last7') setDates(initialExportDates(timeZone));
                setDateMode(mode);
              }} label={String(text('DateRange', 'Date range'))} clearable={false} options={[({ value: "last7", label: String(text('Last7Days', 'Last 7 days')) }),({ value: "custom", label: String(text('CustomRange', 'Custom range')) }),({ value: "all", label: String(text('AllDates', 'All dates')) })]} />
            <BsDateRangeControl autoComplete={BS_INTERNAL_AUTO_COMPLETE}
              controlType="DRG"
              className="grid-export-dates"
              reserveMessageSpace={false}
              value={{ from: dates.FromDate, to: dates.ToDate }}
              required={!allDates}
              disabled={allDates || busy}
              onValueChange={range => {
                setError('');
                setDateMode('custom');
                setDates({ FromDate: range?.from ?? '', ToDate: range?.to ?? '' });
              }}
            />
          </fieldset>
        )}
        {error && <p className="grid-export-error" role="alert">{error}</p>}
        <footer>
          <BsButtonControl type="button" variant="secondary" size="sm" onClick={close}>
            {text('Cancel', 'Cancel')}
          </BsButtonControl>
          <BsButtonControl type="submit" variant="primary" size="sm" disabled={busy || !canSubmit}>
            {busy ? text('Exporting', 'Exporting…') : text('Export', 'Export')}
          </BsButtonControl>
        </footer>
      </form>
    </BsDialogBox>
  );
}
