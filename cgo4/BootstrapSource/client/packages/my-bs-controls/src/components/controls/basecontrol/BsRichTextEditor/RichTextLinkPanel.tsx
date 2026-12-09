import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getMarkRange, type Editor } from '@tiptap/core';
import { TextSelection, type SelectionBookmark, type Transaction } from '@tiptap/pm/state';
import { safeRichLink } from './safeRichLink';

interface Props {
  editor: Editor;
  allowRelative: boolean;
  close: () => void;
  run: (command: (editor: Editor) => void) => void;
}

export function RichTextLinkPanel({ editor, allowRelative, close, run }: Props) {
  const mark = editor.getAttributes('link');
  const [url, setUrl] = useState<string>(mark.href ?? '');
  const [initialSelection] = useState(() => {
    const { doc, schema, selection } = editor.state;
    const range = mark.href && selection.empty ? getMarkRange(selection.$from, schema.marks.link, { href: mark.href }) : undefined;
    return range ? TextSelection.create(doc, range.from, range.to) : selection;
  });
  const [text, setText] = useState(() => editor.state.doc.textBetween(initialSelection.from, initialSelection.to, ' '));
  const [newTab, setNewTab] = useState(mark.target === '_blank');
  const [error, setError] = useState('');
  const bookmark = useRef<SelectionBookmark>(initialSelection.getBookmark());
  const urlInput = useRef<HTMLInputElement>(null);
  const existing = useRef(Boolean(mark.href));

  useEffect(() => {
    urlInput.current?.focus();
    const track = ({ transaction }: { transaction: Transaction }) => {
      bookmark.current = bookmark.current.map(transaction.mapping);
    };
    editor.on('transaction', track);
    return () => { editor.off('transaction', track); };
  }, [editor]);

  function apply(event: FormEvent) {
    event.preventDefault();
    const href = safeRichLink(url, allowRelative);
    if (!href) {
      setError('Enter a valid HTTP, HTTPS, email, or telephone link.');
      urlInput.current?.focus();
      return;
    }
    run(active => {
      const selection = bookmark.current.resolve(active.state.doc);
      const chain = active.chain().command(({ tr }) => { tr.setSelection(selection); return true; }).focus();
      const attributes = { href, target: newTab ? '_blank' : null, rel: newTab ? 'noopener noreferrer' : null };
      if (existing.current && selection.empty) chain.extendMarkRange('link').setLink(attributes).run();
      else if (selection.empty || text !== active.state.doc.textBetween(selection.from, selection.to, ' ')) {
        chain.insertContent({ type: 'text', text: text || href, marks: [{ type: 'link', attrs: attributes }] }).run();
      } else chain.setLink(attributes).run();
    });
    close();
  }

  function unlink() {
    run(active => {
      const selection = bookmark.current.resolve(active.state.doc);
      active.chain().command(({ tr }) => { tr.setSelection(selection); return true; }).focus().extendMarkRange('link').unsetLink().run();
    });
    close();
  }

  return (
    <div role="group" aria-label="Edit link" className="bs-rte-link-panel"
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
          editor.commands.focus();
        } else if (event.key === 'Enter' && event.target instanceof HTMLInputElement && event.target.type !== 'checkbox') apply(event);
      }}>
      <label>Link URL<input autoComplete={BS_INTERNAL_AUTO_COMPLETE} ref={urlInput} value={url} onChange={event => setUrl(event.target.value)} /></label>
      <label>Display text<input autoComplete={BS_INTERNAL_AUTO_COMPLETE} value={text} onChange={event => setText(event.target.value)} /></label>
      <label><input type="checkbox" checked={newTab} onChange={event => setNewTab(event.target.checked)} /> Open in new tab</label>
      {error && <div role="alert">{error}</div>}
      <div className="bs-rte-tool-group">
        <button type="button" onClick={apply}>Apply link</button>
        {existing.current && <button type="button" onClick={unlink}>Remove link</button>}
      </div>
    </div>
  );
}
