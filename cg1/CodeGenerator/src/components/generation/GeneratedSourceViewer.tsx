import { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from '../ui/icons';
import type { GeneratedFileContent } from '../../models/generation/GeneratedOutput';
import { findSourceLines, sourceLanguage, tokenizeLine } from '../../model/generatedSourceExplorer';

// Adapted from V1 SourceViewer: text-only React rendering, line numbers and clipboard.
// Large files remain readable without creating an unbounded number of highlighted DOM nodes.
export default function GeneratedSourceViewer({ file }: {file: GeneratedFileContent}) {
  const [query, setQuery] = useState('');
  const [match, setMatch] = useState(0);
  const [message, setMessage] = useState('');
  const [wrap, setWrap] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const largeText = file.content.length > 500000;
  const lines = useMemo(() => file.content.replace(/\r\n/g, '\n').split('\n'), [file.content]);
  const highlighted = !largeText && lines.length <= 10000;
  const matches = useMemo(() => findSourceLines(lines, query), [lines, query]);
  const activeLine = matches.length ? matches[match % matches.length] : -1;
  useEffect(() => { if (activeLine >= 0) scroll.current?.querySelector(`[data-line="${activeLine}"]`)?.scrollIntoView({block:'nearest'}); }, [activeLine]);
  const step = (delta: number) => { if (matches.length) setMatch(old => (old + delta + matches.length) % matches.length); };
  const copy = () => {void Promise.resolve().then(() => navigator.clipboard.writeText(file.content)).then(() => setMessage('Copied')).catch(() => setMessage('Copy unavailable; select the text manually.'));};
  return <div className="output-source">
    <div className="output-source-tools"><span className="output-source-path" title={`${file.relativePath} · ${sourceLanguage(file.relativePath)} · ${file.bytes.toLocaleString()} bytes`}>{file.relativePath}</span>
      <input aria-label="Find in file" placeholder="Find in file…" value={query} onChange={e => {setQuery(e.target.value);setMatch(0);}} onKeyDown={e => {if (e.key === 'Enter') {e.preventDefault();step(e.shiftKey ? -1 : 1);}}}/>
      <span className="muted" role="status">{query ? matches.length ? `${match % matches.length + 1}/${matches.length} lines` : 'No matches' : ''}</span>
      <button className="icon-mini" type="button" aria-label="Previous match" disabled={!matches.length} onClick={() => step(-1)}><Icon name="up"/></button><button className="icon-mini" type="button" aria-label="Next match" disabled={!matches.length} onClick={() => step(1)}><Icon name="down"/></button>
      <button className="icon-mini" type="button" title="Copy source" aria-label="Copy source" onClick={copy}><Icon name="copy"/></button><button className={"btn sm" + (wrap ? " on" : "")} type="button" aria-pressed={wrap} title="Toggle word wrap" onClick={() => setWrap(v => !v)}>Wrap</button><span role="status" className="muted">{message}</span>
    </div>
    <div className={"output-source-scroll" + (wrap ? " wrap" : "")} ref={scroll} tabIndex={0} aria-label="Read-only generated source">
      {highlighted ? lines.map((line, i) => <div key={i} data-line={i} className={'output-line' + (activeLine === i ? ' match' : '')}><span className="output-line-number" aria-hidden="true">{i + 1}</span><code>{line ? tokenizeLine(line, file.language).map((token, j) => <span key={j} className={'source-' + token.kind}>{token.text}</span>) : ' '}</code></div>) :
        <><p className="output-placeholder">Large file — plain text preview. Find reports matching line numbers; browser Find can navigate the text.</p>{activeLine >= 0 && <p className="output-placeholder">Match at line {activeLine + 1}: {lines[activeLine].slice(0, 300)}</p>}<pre className="output-full-source">{file.content}</pre></>}
    </div>
  </div>;
}
