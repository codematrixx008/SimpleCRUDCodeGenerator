import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useEffect, useRef, useState } from 'react';
import type { Editor } from '@tiptap/core';
import type { Mark } from '@tiptap/pm/model';
import { readRichDocument, sanitizeRichHtml } from './richTextContent';
import type { BsRichTextEditorProps, RichTextInsertable } from './BsRichTextEditor.types';

export type Utility = 'find' | 'slash' | 'context' | 'emoji' | 'symbols' | 'templates' | 'snippets' | 'source' | 'preview' | 'fullscreen' | 'clear';
export const utilityLabels: Record<Utility, string> = {
  find: 'Find and replace', slash: 'Quick commands', context: 'Selection tools',
  emoji: 'Emoji', symbols: 'Special characters', templates: 'Templates', snippets: 'Snippets',
  source: 'HTML source', preview: 'Preview', fullscreen: 'Fullscreen', clear: 'Clear document',
};
const emoji = [
  ['😀', 'Grinning face', 'Faces'], ['😊', 'Smile', 'Faces'], ['👍', 'Thumbs up', 'Gestures'],
  ['❤️', 'Heart', 'Symbols'], ['🎉', 'Celebration', 'Objects'], ['✅', 'Check', 'Symbols'],
  ['🚀', 'Rocket', 'Objects'], ['💡', 'Idea', 'Objects'], ['📌', 'Pin', 'Objects'], ['👋', 'Wave', 'Gestures'],
] as const;
const symbols = [
  ['©', 'Copyright', 'Legal'], ['®', 'Registered', 'Legal'], ['™', 'Trademark', 'Legal'],
  ['→', 'Arrow', 'Punctuation'], ['—', 'Em dash', 'Punctuation'], ['…', 'Ellipsis', 'Punctuation'],
  ['€', 'Euro', 'Currency'], ['₹', 'Rupee', 'Currency'], ['×', 'Multiply', 'Math'],
  ['÷', 'Divide', 'Math'], ['§', 'Section', 'Legal'], ['°', 'Degree', 'Math'],
] as const;

export function insertRichItem(editor: Editor, item: RichTextInsertable, props: BsRichTextEditorProps, replace = false) {
  const input = props.onBeforeImport ? props.onBeforeImport(item.content) : item.content;
  if (input == null) return;
  const document = readRichDocument(editor, input, typeof input === 'string' ? 'html' : 'json',
    props.sanitizePolicy?.maxInputLength, props.sanitizePolicy?.allowRelativeLinks);
  const chain = editor.chain().focus();
  (replace ? chain.setContent(document) : chain.insertContent(document.content)).run();
}

export function RichTextUtilities({ editor, panel, close, requestClose, registerCloseGuard, props, mutate, painted, recent, remember }: {
  editor: Editor; panel: Utility; close: () => void; requestClose: () => void;
  registerCloseGuard: (guard: (() => boolean) | undefined) => void; props: BsRichTextEditorProps;
  mutate: (action: (editor: Editor) => void) => void;
  painted: React.MutableRefObject<readonly Mark[]>; recent: readonly string[]; remember: (value: string) => void;
}) {
  const uiText = useBsMessages();
  const locked = Boolean(props.disabled || props.readOnly);
  const [query, setQuery] = useState('');
  const [replace, setReplace] = useState('');
  const [error, setError] = useState('');
  const [index, setIndex] = useState(0);
  const [category, setCategory] = useState('All');
  const [replaceDocument, setReplaceDocument] = useState(false);
  const [draft, setDraft] = useState(() => panel === 'source' ? editor.getHTML() : '');
  const initialDraft = useRef(draft);
  const [preview, setPreview] = useState('');
  const first = useRef<HTMLDivElement>(null);
  useEffect(() => {
    registerCloseGuard(panel === 'source' && draft !== initialDraft.current
      ? () => window.confirm('Discard the changes to this HTML draft?') : undefined);
    return () => registerCloseGuard(undefined);
  }, [draft, panel]);
  const relative = props.sanitizePolicy?.allowRelativeLinks;
  useEffect(() => {
    first.current?.querySelector<HTMLElement>('input:not([disabled]), textarea:not([disabled]), button:not([disabled])')?.focus();
    if (panel === 'find') return () => { if (!editor.isDestroyed) editor.commands.setSearchTerm(''); };
  }, [editor, panel]);

  function edit(action: (editor: Editor) => void, stay = false) {
    try { mutate(action); if (!stay) close(); }
    catch (cause) {
      const issue = cause instanceof Error ? cause : new Error(String(cause));
      setError(issue.message);
      props.onContentError?.(issue);
    }
  }
  function insert(value: string) {
    edit(active => { active.view.dispatch(active.state.tr.insertText(value)); active.commands.focus(); });
    if (panel === 'emoji') remember(value);
  }
  const matchingCharacters = (panel === 'emoji'
    ? [...emoji].sort(([a], [b]) => Number(recent.includes(b)) - Number(recent.includes(a)))
    : symbols).filter(([value, label, group]) => (category === 'All' || category === group) && (label + value).toLowerCase().includes(query.toLowerCase()));
  const categories = Array.from(new Set((panel === 'emoji' ? emoji : symbols).map(item => item[2])));
  const quick = [
    { name: 'Paragraph', run: (e: Editor) => { e.chain().focus().setParagraph().run(); } },
    { name: 'Heading', run: (e: Editor) => { e.chain().focus().setHeading({ level: 2 }).run(); } },
    { name: 'Bullet list', run: (e: Editor) => { e.chain().focus().toggleBulletList().run(); } },
    { name: 'Task list', run: (e: Editor) => { e.chain().focus().toggleTaskList().run(); } },
    { name: 'Divider', run: (e: Editor) => { e.chain().focus().setHorizontalRule().run(); } },
  ].filter(item => item.name.toLowerCase().includes(query.toLowerCase()));
  const items = panel === 'templates' ? props.templates : props.snippets;
  const button = (name: string, action: () => void, disabled = false) => <button type="button" disabled={disabled} onClick={action}>{name}</button>;
  return <div ref={first} className="bs-rte-link-panel bs-rte-utility" role="group" aria-label={utilityLabels[panel]}
    onKeyDown={event => {
      if (event.key === 'Escape') { event.stopPropagation(); requestClose(); }
      if ((panel === 'emoji' || panel === 'symbols') && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)
        && (event.target as HTMLElement).closest('.bs-rte-character-grid')) {
        const buttons = Array.from(first.current?.querySelectorAll<HTMLButtonElement>('.bs-rte-character-grid button:not(:disabled)') ?? []);
        const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
        const change = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowDown' ? 5 : -5;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 : (at + change + buttons.length * 2) % buttons.length;
        if (buttons[next]) { event.preventDefault(); buttons[next].focus(); }
      }
      if (panel === 'slash' && ['ArrowDown', 'ArrowUp'].includes(event.key) && quick.length) {
        event.preventDefault();
        setIndex(value => (value + (event.key === 'ArrowDown' ? 1 : -1) + quick.length) % quick.length);
      }
      if (panel === 'slash' && event.key === 'Enter' && quick[index] && event.target instanceof HTMLInputElement) {
        event.preventDefault(); edit(quick[index].run);
      }
    }}>
    {panel === 'find' && <>
      <label>Search text <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={query} onChange={event => { setQuery(event.target.value); editor.commands.setSearchTerm(event.target.value); }} /></label>
      <label>Replacement <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={replace} disabled={locked} onChange={event => { setReplace(event.target.value); editor.commands.setReplaceTerm(event.target.value); }} /></label>
      <label><input type="checkbox" onChange={event => editor.commands.setCaseSensitive(event.target.checked)} /> Match case</label>
      <label><input type="checkbox" onChange={event => editor.commands.setWholeWord(event.target.checked)} /> Whole words</label>
      <div className="bs-rte-tool-group">
        {button('Previous match', () => { editor.commands.goToPreviousResult(); })}
        {button('Next match', () => { editor.commands.goToNextResult(); })}
        {button('Replace match', () => edit(e => { e.commands.replace(); }, true), locked || !query)}
        {button('Replace all', () => edit(e => { e.commands.replaceAll(); }, true), locked || !query)}
      </div>
    </>}
    {(panel === 'emoji' || panel === 'symbols' || panel === 'slash') && <>
      <label>{uiText("Filter", "Filter")} <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={query} onChange={event => { setQuery(event.target.value); setIndex(0); }} /></label>
      {panel !== 'slash' && <label>Category <select autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={category} onChange={event => setCategory(event.target.value)}>
        <option value="All">{uiText("All", "All")}</option>{categories.map(item => <option value={item} key={item}>{item}</option>)}
      </select></label>}
      <div className={panel === 'slash' ? 'bs-rte-tool-group' : 'bs-rte-character-grid'}>
        {panel === 'slash' ? quick.map((item, i) => <button key={item.name} type="button" aria-pressed={i === index} onClick={() => edit(item.run)}>{item.name}</button>)
          : matchingCharacters.map(([value, label]) => <button key={value} type="button" title={label} aria-label={label} onClick={() => insert(value)}>{value}</button>)}
      </div>
    </>}
    {panel === 'context' && <div className="bs-rte-tool-group">
      {button('Bold selection', () => edit(e => { e.chain().focus().toggleBold().run(); }), locked)}
      {button('Copy formatting', () => {
        const { $from } = editor.state.selection;
        painted.current = ($from.nodeAfter?.marks ?? editor.state.storedMarks ?? $from.marks()).filter(mark => mark.type.name !== 'link');
        close(); editor.commands.focus();
      })}
      {button('Apply copied formatting', () => edit(e => {
        const { from, to } = e.state.selection;
        const tr = e.state.tr;
        for (const mark of painted.current) tr.addMark(from, to, mark);
        e.view.dispatch(tr);
        painted.current = [];
        e.commands.focus();
      }), locked || !painted.current.length || editor.state.selection.empty)}
    </div>}
    {(panel === 'templates' || panel === 'snippets') && <>
      {panel === 'templates' && <label><input type="checkbox" checked={replaceDocument} onChange={e => setReplaceDocument(e.target.checked)} /> Replace entire document</label>}
      <div className="bs-rte-tool-group">{items?.map(item => <button type="button" key={item.id} disabled={locked} onClick={() => {
        if (replaceDocument && !editor.isEmpty && !window.confirm('Replace the entire document?')) return;
        edit(e => insertRichItem(e, item, props, replaceDocument));
      }}>{item.label}</button>)}</div>
    </>}
    {panel === 'source' && <>
      <label>HTML draft <textarea autoComplete={BS_INTERNAL_AUTO_COMPLETE} rows={8} value={draft} readOnly={locked} onChange={event => { setDraft(event.target.value); setPreview(''); }} /></label>
      <div className="bs-rte-tool-group">
        {button('Validate HTML', () => {
          try {
            const clean = sanitizeRichHtml(draft, props.sanitizePolicy?.maxInputLength ?? 1_000_000, relative);
            readRichDocument(editor, clean, 'html', props.sanitizePolicy?.maxInputLength, relative);
            setError('');
            setPreview(clean === draft ? 'HTML is valid.' : 'Unsupported or unsafe markup will be normalized.');
          } catch (cause) { setError(String(cause)); }
        })}
        {button('Apply HTML', () => edit(e => insertRichItem(e, { id: '', label: '', content: draft }, props, true)), locked)}
      </div>
      {preview && <div role="status">{preview}</div>}
    </>}
    {panel === 'preview' && <div className="bs-rte-content bs-rte-preview"
      dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(editor.getHTML(), undefined, relative) }} />}
    {panel === 'clear' && <>{button('Confirm clear', () => edit(e => { e.chain().focus().clearContent().run(); }), locked)}</>}
    {error && <div role="alert">{error}</div>}
  </div>;
}
