import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bold, Italic, Underline, Link2, Ellipsis } from 'lucide-react';
import { EditorContent, useEditor, useEditorState } from '@tiptap/react';
import type { Mark } from '@tiptap/pm/model';
import { FindAndReplace } from '@tiptap/extension-find-and-replace';
import { insertRichItem, RichTextUtilities, utilityLabels, type Utility } from './RichTextUtilities';
import { flattenExtensions, type Editor, type Extensions } from '@tiptap/core';
import { closeHistory } from '@tiptap/pm/history';
import StarterKit from '@tiptap/starter-kit';
import { Placeholder } from '@tiptap/extensions';
import { TextStyleKit } from '@tiptap/extension-text-style';
import { Highlight } from '@tiptap/extension-highlight';
import { TextAlign } from '@tiptap/extension-text-align';
import { Subscript } from '@tiptap/extension-subscript';
import { Superscript } from '@tiptap/extension-superscript';
import { TaskList } from '@tiptap/extension-list';
import { KeyboardTaskItem, ParagraphLayout } from './richTextLists';
import { ParagraphSpacing } from './richTextTypography';
import { BsFieldChrome, containerStyle } from '../BsCommon/BsCommon';
import { useBsControlBinding } from '../BsCommon/BsFormBinding';
import { useSchemaFieldHidden } from '../../../../forms/SchemaFormContext';
import { richTextMetrics } from '../../../../validation/core/richTextMetrics';
import { readRichDocument, sanitizeRichHtml, snapshot } from './richTextContent';
import type { BsRichTextEditorHandle, BsRichTextEditorProps, RichTextChange, RichTextOrigin, RichTextValue } from './BsRichTextEditor.types';
import { safeRichLink } from './safeRichLink';
import { BsRichTextEditorPopup } from './BsRichTextEditorPopup';
import { RichTextToolbar } from './RichTextToolbar';
import { RichTextTables } from './richTextTables';
import { RichTextImage } from './richTextImages';
import { useRichTextUpload } from './useRichTextUpload';
import FileHandler from '@tiptap/extension-file-handler';
import './BsRichTextEditor.css';

export const BsRichTextEditor = forwardRef<BsRichTextEditorHandle, BsRichTextEditorProps>(function BsRichTextEditor(source, ref) {
  const props = useBsControlBinding(source, 'richtext');
  const fieldHidden = useSchemaFieldHidden(props.fieldName ?? props.profileField?.name);
  const initialValue = useRef(props.value ?? props.defaultValue ?? null);
  const latest = useRef(props);
  latest.current = props;
  const origin = useRef<RichTextOrigin>('user');
  const lastEditor = useRef<Editor | null>(null);
  const lastEmission = useRef<{ editor: Editor; value: RichTextValue } | undefined>(undefined);
  const shell = useRef<HTMLDivElement>(null);
  const utilityAnchor = useRef<HTMLElement | null>(null);
  const closeGuard = useRef<(() => boolean) | undefined>(undefined);
  function canCloseUtility() { return closeGuard.current?.() ?? true; }
  function onPopupOpen() {
    if (fieldHidden || !canCloseUtility()) return false;
    setUtility(undefined);
    return true;
  }
  const [utility, setUtility] = useState<Utility>();
  const [fullscreen, setFullscreen] = useState(false);
  const focusBeforeFullscreen = useRef<HTMLElement | null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const painted = useRef<readonly Mark[]>([]);
  const [counts, setCounts] = useState({ wordCount: 0, characterCount: 0 });
  const limitError = props.maxCharacters !== undefined && counts.characterCount > props.maxCharacters
    ? 'Maximum ' + props.maxCharacters + ' characters.'
    : props.maxWords !== undefined && counts.wordCount > props.maxWords ? 'Maximum ' + props.maxWords + ' words.' : '';
  function openUtility(panel: Utility, anchor?: HTMLElement) {
    if (fieldHidden || !canCloseUtility()) return;
    const active = document.activeElement;
    utilityAnchor.current = anchor?.isConnected ? anchor : active instanceof HTMLElement && shell.current?.contains(active)
      ? active : shell.current?.querySelector<HTMLElement>('[role="toolbar"]') ?? null;
    if (panel === 'fullscreen') setFullscreen(value => !value);
    else setUtility(current => current === panel ? undefined : panel);
  }
  const [linkRequest, setLinkRequest] = useState(0);
  const [contentError, setContentError] = useState('');

  function report(error: unknown) {
    const issue = error instanceof Error ? error : new Error(String(error));
    setContentError(issue.message);
    latest.current.onContentError?.(issue);
  }

  function attributes(current: BsRichTextEditorProps) {
    return {
      id: current.id ?? '',
      role: 'textbox',
      'aria-multiline': 'true',
      'aria-label': current['aria-label'] ?? (current['aria-labelledby'] ? '' : 'Rich text editor'),
      'aria-labelledby': current['aria-labelledby'] ?? '',
      'aria-describedby': current['aria-describedby'] ?? '',
      'aria-errormessage': current['aria-errormessage'] ?? '',
      'aria-invalid': String(Boolean(current.invalid || current.errorText || contentError || limitError)),
      'aria-required': String(Boolean(current.required)),
      'aria-readonly': String(Boolean(current.readOnly || current.disabled)),
      'aria-disabled': String(Boolean(current.disabled)),
      tabindex: current.disabled ? '-1' : '0',
      dir: current.direction ?? (current.rtlEnabled ? 'rtl' : 'auto'),
      lang: current.locale ?? '',
      spellcheck: String(current.spellCheck ?? true),
      class: 'bs-rte-content',
    };
  }

  const uploadRef = useRef<ReturnType<typeof useRichTextUpload> | undefined>(undefined);
  const [{ extensions, extensionConflicts }] = useState(() => {
    const builtins: Extensions = [
      StarterKit.configure({ link: {
        openOnClick: false, defaultProtocol: 'https', autolink: true, linkOnPaste: true,
        isAllowedUri: value => Boolean(safeRichLink(value, latest.current.sanitizePolicy?.allowRelativeLinks)),
      } }),
      TextStyleKit.configure({ lineHeight: false, backgroundColor: false }),
      Highlight.configure({ multicolor: true }),
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      Subscript,
      Superscript,
      ...RichTextTables,
      FindAndReplace,
      RichTextImage,
      FileHandler.configure({
        allowedMimeTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
        onDrop: (_editor, files, position) => { if (latest.current.uploadImage && latest.current.features?.image !== false && files[0]) void uploadRef.current?.start(files[0], position); },
      }),
      ParagraphSpacing,
      ParagraphLayout,
      TaskList,
      KeyboardTaskItem,
      Placeholder.configure({ placeholder: () => latest.current.placeholder ?? 'Enter text' }),
    ];
    const extensions = [...builtins];
    const names = new Set(flattenExtensions(builtins).map(extension => extension.name));
    const extensionConflicts: string[] = [];
    for (const extension of props.customExtensions ?? []) {
      const additions = flattenExtensions([extension]).map(item => item.name);
      if (new Set(additions).size !== additions.length || additions.some(name => names.has(name))) {
        extensionConflicts.push(extension.name);
        continue;
      }
      additions.forEach(name => names.add(name));
      extensions.push(extension);
    }
    return { extensions, extensionConflicts };
  });
  useEffect(() => {
    if (extensionConflicts.length) report(new Error('Duplicate editor extensions ignored: ' + extensionConflicts.join(', ')));
  }, [extensionConflicts]);
  const editor = useEditor({
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    extensions,
    editable: !props.disabled && !props.readOnly,
    editorProps: {
      attributes: attributes(props),
      handleKeyDown: (view, event) => {
        const current = latest.current;
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f'
          && current.shortcuts?.find !== false && current.features?.find !== false) {
          setUtility('find');
          return true;
        }
        if (event.key === '/' && current.shortcuts?.slash !== false && current.features?.slash !== false
          && !current.readOnly && !current.disabled && view.state.selection.empty
          && view.state.selection.$from.parent.type.name === 'paragraph' && !view.state.selection.$from.parent.textContent) {
          setUtility('slash');
          return true;
        }
        if (event.key === 'Escape' && fullscreen) { setFullscreen(false); return true; }
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
          && !current.readOnly && !current.disabled && current.features?.link !== false && current.shortcuts?.link !== false) {
          setLinkRequest(request => request + 1);
          return true;
        }
        return false;
      },
      handlePaste: (view, event, slice) => {
        const current = latest.current;
        const text = event.clipboardData?.getData('text/plain');
        const maximum = Math.min(current.sanitizePolicy?.maxInputLength ?? 1_000_000, 1_000_000);
        if (text && text.length > maximum) { report(new Error('Pasted text exceeds the input limit.')); return true; }
        const file = Array.from(event.clipboardData?.files ?? []).find(item => /^image\/(png|jpeg|gif|webp)$/.test(item.type));
        if (file && current.uploadImage && current.features?.image !== false && !current.disabled && !current.readOnly) {
          let hasImage = false;
          slice.content.descendants(node => { if (node.type.name === 'image') hasImage = true; });
          if (!hasImage) {
            if (slice.content.size) view.dispatch(view.state.tr.replaceSelection(slice).setMeta('uiEvent', 'paste'));
            else if (text) view.dispatch(view.state.tr.insertText(text).setMeta('uiEvent', 'paste'));
            void uploadRef.current?.start(file);
            return true;
          }
        }
        if (text && !slice.content.size && event.clipboardData?.getData('text/html')) {
          view.dispatch(view.state.tr.insertText(text).setMeta('uiEvent', 'paste'));
          return true;
        }
        return false;
      },
      handleDrop: (view, event) => {
        const file = Array.from(event.dataTransfer?.files ?? []).find(item => item.type.startsWith('image/'));
        if (!file) return false;
        event.preventDefault();
        if (latest.current.features?.image === false || latest.current.disabled || latest.current.readOnly) return true;
        event.preventDefault();
        const location = view.posAtCoords({ left: event.clientX, top: event.clientY });
        void uploadRef.current?.start(file, location?.pos);
        return true;
      },
      transformPastedHTML: html => {
        try {
          return sanitizeRichHtml(html, latest.current.sanitizePolicy?.maxInputLength ?? 1_000_000, latest.current.sanitizePolicy?.allowRelativeLinks);
        } catch (error) {
          report(error);
          return '';
        }
      },
    },
    onUpdate: ({ editor: active, transaction }) => {
      const current = latest.current;
      if (current.disabled || current.readOnly) return;
      const document = snapshot(active);
      const metrics = richTextMetrics(document, current.countMediaAsContent);
      setCounts({ wordCount: metrics.wordCount, characterCount: metrics.characterCount });
      const html = metrics.isEmpty && active.isEmpty ? '' : sanitizeRichHtml(active.getHTML(), undefined, current.sanitizePolicy?.allowRelativeLinks);
      const changeOrigin = transaction.getMeta('bsRichTextOrigin') ?? (transaction.getMeta('uiEvent') === 'paste' ? 'paste' : origin.current);
      lastEmission.current = { editor: active, value: current.valueFormat === 'json' ? document : html };
      if (contentError) setContentError('');
      if (current.valueFormat === 'json') {
        const detail: RichTextChange<'json'> = { ...metrics, document, html, origin: changeOrigin, value: document };
        current.onValueChange?.(detail.value, detail);
        current.onChange?.(detail);
      } else {
        const detail: RichTextChange<'html'> = { ...metrics, document, html, origin: changeOrigin, value: html };
        current.onValueChange?.(detail.value, detail);
        current.onChange?.(detail);
      }
    },
  });

  const upload = useRichTextUpload(editor, latest, Boolean(props.readOnly || props.disabled || props.visible === false));
  uploadRef.current = upload;

  useEffect(() => {
    if (!editor) return;
    const current = latest.current;
    const isInitial = lastEditor.current !== editor;
    lastEditor.current = editor;
    if (current.value === undefined && !isInitial) return;
    const next = current.value === undefined ? initialValue.current : current.value;
    if (!isInitial && lastEmission.current?.editor === editor && lastEmission.current.value === next) return;
    lastEmission.current = undefined;
    try {
      const input = next !== null && current.onBeforeImport ? current.onBeforeImport(next) : next;
      if (input === null && next !== null) return;
      const document = readRichDocument(editor, input, current.valueFormat ?? 'html', current.sanitizePolicy?.maxInputLength, current.sanitizePolicy?.allowRelativeLinks);
      if (!editor.state.doc.eq(document)) {
        editor.chain().setMeta('addToHistory', false).setContent(document, { emitUpdate: false }).run();
      }
      const { wordCount, characterCount } = richTextMetrics(snapshot(editor));
      setCounts({ wordCount, characterCount });
      setContentError('');
    } catch (error) {
      report(error);
    }
  }, [editor, props.value, props.valueFormat]);

  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!props.readOnly && !props.disabled, false);
    editor.setOptions({ editorProps: { ...editor.options.editorProps, attributes: attributes(props) } });
  }, [editor, props.id, props.readOnly, props.disabled, props.invalid, props.errorText, props.required,
    props['aria-label'], props['aria-labelledby'], props['aria-describedby'], props['aria-errormessage'],
    props.direction, props.rtlEnabled, props.locale, props.spellCheck, contentError, limitError]);

  function mutate(reason: RichTextOrigin, run: (active: Editor) => void) {
    if (!editor || editor.isDestroyed || latest.current.readOnly || latest.current.disabled) return;
    origin.current = reason;
    try { run(editor); } finally { origin.current = 'user'; }
  }

  useEffect(() => {
    if (!fullscreen) return;
    if (fieldHidden) {
      setFullscreen(false);
      return;
    }
    focusBeforeFullscreen.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    if (!latest.current.disabled) editor?.commands.focus();
    return () => {
      document.body.style.overflow = previous;
      const target = focusBeforeFullscreen.current;
      if (target?.isConnected && target !== editor?.view.dom && !target.closest('[hidden]')) target.focus();
      focusBeforeFullscreen.current = null;
    };
  }, [fullscreen, editor, fieldHidden]);

  useImperativeHandle(ref, () => {
    function insertConfigured(group: 'templates' | 'snippets', id: string) {
      const current = latest.current;
      const item = current[group]?.find(entry => entry.id === id);
      if (item) mutate('command', active => {
        try { insertRichItem(active, item, current); } catch (error) { report(error); }
      });
    }
    return {
      focus: position => { if (!latest.current.disabled) editor?.commands.focus(position); },
      blur: () => { editor?.commands.blur(); },
      clear: () => mutate('clear', active => { active.chain().command(({ tr }) => { closeHistory(tr); return true; }).clearContent().run(); }),
      selectAll: () => { if (!latest.current.disabled) editor?.commands.selectAll(); },
      getDocument: () => snapshot(editor),
      getHTML: () => {
        if (!editor || editor.isDestroyed || editor.isEmpty) return '';
        const current = latest.current;
        const document = snapshot(editor);
        const html = sanitizeRichHtml(editor.getHTML(), undefined, current.sanitizePolicy?.allowRelativeLinks);
        try {
          const result = current.onBeforeExport ? current.onBeforeExport({
            ...richTextMetrics(document, current.countMediaAsContent), document, html,
            value: current.valueFormat === 'json' ? document : html, origin: 'external',
          }) : html;
          if (result === null) return '';
          return typeof result === 'string'
            ? sanitizeRichHtml(result, current.sanitizePolicy?.maxInputLength ?? 1_000_000, current.sanitizePolicy?.allowRelativeLinks)
            : html;
        } catch (error) { report(error); return ''; }
      },
      exportContent: format => {
        const current = latest.current;
        const document = snapshot(editor);
        const metrics = richTextMetrics(document, current.countMediaAsContent);
        if (format === 'text') return metrics.text;
        const html = editor && !editor.isDestroyed && !editor.isEmpty
          ? sanitizeRichHtml(editor.getHTML(), undefined, current.sanitizePolicy?.allowRelativeLinks) : '';
        try {
          const detail: RichTextChange = { ...metrics, document, html,
            value: current.valueFormat === 'json' ? document : html, origin: 'external' };
          const exported = current.onBeforeExport?.(detail);
          if (exported === null) return format === 'json' ? snapshot(null) : '';
          if (format === 'html') return typeof exported === 'string'
            ? sanitizeRichHtml(exported, current.sanitizePolicy?.maxInputLength ?? 1_000_000, current.sanitizePolicy?.allowRelativeLinks) : html;
          if (exported && typeof exported === 'object' && editor && !editor.isDestroyed) {
            readRichDocument(editor, exported, 'json', current.sanitizePolicy?.maxInputLength, current.sanitizePolicy?.allowRelativeLinks);
            return exported;
          }
          return document;
        } catch (error) {
          report(error);
          return format === 'json' ? document : html;
        }
      },
      getText: () => richTextMetrics(snapshot(editor)).text,
      isEmpty: () => richTextMetrics(snapshot(editor), latest.current.countMediaAsContent).isEmpty,
      isFocused: () => Boolean(editor?.isFocused),
      insertText: text => mutate('command', active => {
        active.view.dispatch(active.state.tr.insertText(text));
      }),
      insertHTML: html => mutate('command', active => {
        try { active.commands.insertContent(sanitizeRichHtml(html, latest.current.sanitizePolicy?.maxInputLength ?? 1_000_000, latest.current.sanitizePolicy?.allowRelativeLinks)); }
        catch (error) { report(error); }
      }),
      undo: () => mutate('command', active => { active.commands.undo(); }),
      redo: () => mutate('command', active => { active.commands.redo(); }),
      insertTemplate: id => insertConfigured('templates', id),
      insertSnippet: id => insertConfigured('snippets', id),
      openFind: () => { if (editor && !editor.isDestroyed && !latest.current.disabled) setUtility('find'); },
      openSource: () => { if (editor && !editor.isDestroyed && !latest.current.disabled) setUtility('source'); },
    };
  }, [editor]);

  if (props.visible === false) return null;
  const mode = props.mode ?? 'standard';
  const position = props.toolbarPosition ?? 'bottom';
  const toolbar = editor && <RichTextToolbar key="toolbar" editor={editor} mode={mode} toolbar={props.toolbar} fieldHidden={fieldHidden}
    onPopupOpen={onPopupOpen} utility={utility} openUtility={openUtility} fullscreen={fullscreen} editorProps={props} upload={upload} uploadEnabled={Boolean(props.uploadImage)} imageUrls={props.allowImageUrls !== false} features={props.features} linkRequest={linkRequest} allowRelativeLinks={props.sanitizePolicy?.allowRelativeLinks ?? false} fonts={props.fonts} fontSizes={props.fontSizes} colors={props.colors} locked={Boolean(props.readOnly || props.disabled)} position={position} customCommands={props.customCommands}
    run={command => mutate('command', command)} />;
  return (
    <BsFieldChrome {...props} floatingLabel={false} errorText={props.errorText ?? (contentError || limitError || undefined)}
      style={{ ...containerStyle(props), ...props.style }}>
      <div ref={shell} className={fullscreen ? "bs-rte bs-rte-fullscreen" : "bs-rte"} data-mode={mode} data-toolbar-position={position} data-testid={props.testId}
        onKeyDown={event => { if (event.key === 'Escape' && fullscreen && !event.defaultPrevented) setFullscreen(false); }}
        onContextMenu={event => {
          if (props.showContextMenu && props.features?.context !== false && event.altKey) { event.preventDefault(); setUtility('context'); }
        }}
        onFocus={event => { if (!event.currentTarget.contains(event.relatedTarget)) props.onFocus?.(event); }}
        onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) props.onBlur?.(event); }}>
        {position === 'top' && toolbar}
        <EditorContent key="surface" editor={editor} className="bs-rte-surface" style={{ minHeight: props.minHeight, maxHeight: props.maxHeight }} />
        {position === 'bottom' && toolbar}
        {editor && utility && utility !== 'fullscreen' && !props.disabled && shell.current && <BsRichTextEditorPopup
          anchor={utilityAnchor.current?.isConnected ? utilityAnchor.current : shell.current.querySelector<HTMLElement>('[role="toolbar"]') ?? shell.current}
          close={() => setUtility(undefined)} beforeClose={canCloseUtility} bottom={position === 'bottom'} wide
          label={utilityLabels[utility]} hidden={fieldHidden}>
          <RichTextUtilities key={utility} editor={editor} panel={utility} close={() => setUtility(undefined)}
            requestClose={() => { if (canCloseUtility()) { setUtility(undefined); editor.commands.focus(); } }}
            registerCloseGuard={guard => { closeGuard.current = guard; }}
            props={props} mutate={action => mutate('command', action)}
            painted={painted} recent={recent} remember={value => setRecent(previous => [value, ...previous.filter(item => item !== value)].slice(0, 12))} />
        </BsRichTextEditorPopup>}
        {editor && !fieldHidden && props.showBubbleToolbar && !props.readOnly && !props.disabled && <SelectionTools editor={editor} onRun={action => mutate('command', action)}
          onLink={() => setLinkRequest(count => count + 1)} onOpen={() => setUtility('context')} />}
        {upload.message && <div className="bs-rte-upload-status" role="status">
          {upload.message}{upload.busy && <button type="button" onClick={upload.cancel}>Cancel upload</button>}
          {!upload.busy && upload.retry && <button type="button" onClick={upload.retry}>Retry upload</button>}
        </div>}
        {props.showStatusBar !== false && <div className="bs-rte-status">{counts.wordCount} words · {counts.characterCount} characters</div>}
      </div>
    </BsFieldChrome>
  );
});

/** Optional floating selection controls; outside business applications and disabled by default. */
function SelectionTools({ editor, onRun, onLink, onOpen }: {
  editor: Editor;
  onRun: (action: (active: Editor) => void) => void;
  onLink: () => void;
  onOpen: () => void;
}) {
  const selection = useEditorState({ editor, selector: ({ editor: active }) => ({
    from: active.state.selection.from, to: active.state.selection.to,
    show: !active.state.selection.empty && active.isFocused,
  }) });
  const [coords, setCoords] = useState({ left: 0, top: 0 });
  useEffect(() => {
    if (!selection?.show || editor.isDestroyed) return;
    const position = () => {
      try {
        const start = editor.view.coordsAtPos(editor.state.selection.from);
        const end = editor.view.coordsAtPos(editor.state.selection.to);
        const width = 178;
        const x = Math.max(8, Math.min(window.innerWidth - width - 8, (start.left + end.right) / 2 - width / 2));
        const top = start.top > 56 ? start.top - 43 : Math.min(window.innerHeight - 48, end.bottom + 7);
        setCoords({ left: x, top });
      } catch { /* Detached view or a selection that is being replaced. */ }
    };
    position();
    window.addEventListener('scroll', position, true);
    window.addEventListener('resize', position);
    return () => { window.removeEventListener('scroll', position, true); window.removeEventListener('resize', position); };
  }, [editor, selection?.from, selection?.to, selection?.show]);
  if (!selection?.show || editor.isDestroyed) return null;
  const action = (label: string, Icon: typeof Bold, command: (active: Editor) => void) =>
    <button type="button" aria-label={label} title={label} onMouseDown={event => event.preventDefault()} onClick={() => onRun(command)}><Icon size={15} /></button>;
  return createPortal(<div className="bs-rte-bubble" role="toolbar" aria-label="Selected text formatting"
    style={{ left: coords.left, top: coords.top }}>
    {action('Bold selection', Bold, active => { active.chain().focus().toggleBold().run(); })}
    {action('Italic selection', Italic, active => { active.chain().focus().toggleItalic().run(); })}
    {action('Underline selection', Underline, active => { active.chain().focus().toggleUnderline().run(); })}
    <button type="button" title="Edit link" aria-label="Edit selected link" onMouseDown={event => event.preventDefault()} onClick={onLink}><Link2 size={15}/></button>
    <button type="button" title="More selection tools" aria-label="More selection tools" onMouseDown={event => event.preventDefault()} onClick={onOpen}><Ellipsis size={15}/></button>
  </div>, document.body);
}
