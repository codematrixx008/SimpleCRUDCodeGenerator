import { BS_INTERNAL_AUTO_COMPLETE } from '../BsCommon/BsAutoComplete';
import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BsRichTextEditorPopup } from './BsRichTextEditorPopup';
import { RichTextColorPalette } from './RichTextColorPalette';
import type { Editor } from '@tiptap/core';
import { useEditorState } from '@tiptap/react';
import { Bold, Italic, Underline, Strikethrough, List, ListOrdered, Undo2, Redo2, Ellipsis, Code, SquareCode, Quote, Minus, Eraser, ListTodo, Link2, IndentIncrease, IndentDecrease, Subscript, Superscript, ChevronDown, ChevronLeft, ChevronRight, Check, Search, FileCode2, Eye, Maximize2, Smile, Omega, LayoutTemplate, Files, MousePointer2, Trash2, Image as ImageIcon, Table2, Pilcrow, Type, CaseSensitive, Baseline, Highlighter, AlignLeft, Rows3, Languages, Plus, Wrench, Command as CommandIcon, type LucideIcon } from 'lucide-react';
import { utilityLabels, type Utility } from './RichTextUtilities';
import { RichTextImagePanel } from './RichTextImagePanel';
import type { useRichTextUpload } from './useRichTextUpload';
import { RichTextTablePanel } from './RichTextTablePanel';
import { RichTextLinkPanel } from './RichTextLinkPanel';
import { changeIndent } from './richTextLists';
import { styleRules, validSize } from './richTextTypography';
import type { BsRichTextEditorProps } from './BsRichTextEditor.types';

interface Command {
  label: string;
  icon: LucideIcon;
  mark?: string;
  canRun?: (editor: Editor) => boolean;
  run: (editor: Editor) => void;
}

const commands = {
  bold: { label: 'Bold', icon: Bold, mark: 'bold', run: editor => { editor.chain().focus().toggleBold().run(); } },
  italic: { label: 'Italic', icon: Italic, mark: 'italic', run: editor => { editor.chain().focus().toggleItalic().run(); } },
  underline: { label: 'Underline', icon: Underline, mark: 'underline', run: editor => { editor.chain().focus().toggleUnderline().run(); } },
  strike: { label: 'Strikethrough', icon: Strikethrough, mark: 'strike', run: editor => { editor.chain().focus().toggleStrike().run(); } },
  bulletList: { label: 'Bulleted list', icon: List, mark: 'bulletList', run: editor => { editor.chain().focus().toggleBulletList().run(); } },
  orderedList: { label: 'Numbered list', icon: ListOrdered, mark: 'orderedList', run: editor => { editor.chain().focus().toggleOrderedList().run(); } },
  taskList: { label: 'Task list', icon: ListTodo, mark: 'taskList', run: editor => { editor.chain().focus().toggleTaskList().run(); } },
  indent: { label: 'Indent', icon: IndentIncrease, run: editor => changeIndent(editor, 1) },
  outdent: { label: 'Outdent', icon: IndentDecrease, run: editor => changeIndent(editor, -1) },
  code: { label: 'Inline code', icon: Code, mark: 'code', run: editor => { editor.chain().focus().toggleCode().run(); } },
  codeBlock: { label: 'Code block', icon: SquareCode, mark: 'codeBlock', run: editor => { editor.chain().focus().toggleCodeBlock().run(); } },
  quote: { label: 'Blockquote', icon: Quote, mark: 'blockquote', run: editor => { editor.chain().focus().toggleBlockquote().run(); } },
  divider: { label: 'Divider', icon: Minus, run: editor => { editor.chain().focus().setHorizontalRule().run(); } },
  subscript: { label: 'Subscript', icon: Subscript, mark: 'subscript', run: editor => { editor.chain().focus().unsetSuperscript().toggleSubscript().run(); } },
  superscript: { label: 'Superscript', icon: Superscript, mark: 'superscript', run: editor => { editor.chain().focus().unsetSubscript().toggleSuperscript().run(); } },
  clearFormatting: { label: 'Clear inline formatting', icon: Eraser, run: editor => { editor.chain().focus().unsetAllMarks().run(); } },
  resetBlock: { label: 'Reset block style', icon: Eraser, run: editor => {
    const { state, view } = editor;
    const transaction = state.tr;
    state.doc.nodesBetween(state.selection.from, state.selection.to, (node, position) => {
      if (!node.isTextblock) return;
      if (node.type.name === 'heading' || node.type.name === 'codeBlock') {
        transaction.setNodeMarkup(position, state.schema.nodes.paragraph);
      } else if (node.type.name === 'paragraph') {
        transaction.setNodeMarkup(position, undefined, { ...node.attrs, textAlign: null, lineHeight: null });
      }
    });
    if (transaction.docChanged) view.dispatch(transaction);
    editor.commands.focus();
  } },
  undo: { label: 'Undo', icon: Undo2, canRun: editor => editor.can().undo(), run: editor => { editor.chain().focus().undo().run(); } },
  redo: { label: 'Redo', icon: Redo2, canRun: editor => editor.can().redo(), run: editor => { editor.chain().focus().redo().run(); } },
} satisfies Record<string, Command>;

type CommandId = keyof typeof commands;
type PickerId = 'block' | 'font' | 'size' | 'color' | 'highlight' | 'alignment' | 'spacing' | 'direction';
type ActionId = CommandId | PickerId | 'link' | 'table' | 'image' | Utility;
type Picker = { label: string; options: readonly (readonly [string, string])[]; apply: (editor: Editor, value: string) => void };
const choices = (values: readonly string[]) => values.map(value => [value, value] as const);
function pressed(editor: Editor, name: string): boolean | 'mixed' {
  if (editor.isActive(name)) return true;
  const { from, to, empty } = editor.state.selection;
  const mark = editor.schema.marks[name];
  return !empty && mark && editor.state.doc.rangeHasMark(from, to, mark) ? 'mixed' : false;
}

const pickerIds: PickerId[] = ['block', 'font', 'size', 'color', 'highlight', 'alignment', 'spacing', 'direction'];
const ids = Object.keys(commands) as CommandId[];

type Props = Pick<BsRichTextEditorProps, 'toolbar' | 'features' | 'mode' | 'fonts' | 'fontSizes' | 'colors' | 'customCommands'> & {
  editor: Editor;
  utility?: Utility;
  onPopupOpen: () => boolean;
  openUtility: (panel: Utility, anchor?: HTMLElement) => void;
  fullscreen: boolean;
  fieldHidden: boolean;
  editorProps: BsRichTextEditorProps;
  upload: ReturnType<typeof useRichTextUpload>;
  uploadEnabled: boolean;
  imageUrls: boolean;
  locked: boolean;
  linkRequest: number;
  allowRelativeLinks: boolean;
  position?: 'top' | 'bottom';
  run: (command: (editor: Editor) => void) => void;
};

type Popover = { name: string; anchor: HTMLElement } | null;

const quickRow: ActionId[] = ['link', 'image', 'table', 'emoji', 'codeBlock', 'quote', 'divider', 'symbols'];
const menuCategories: Record<'insert' | 'format' | 'tools', readonly ActionId[]> = {
  insert: ['link', 'image', 'table', 'divider', 'codeBlock', 'quote', 'emoji', 'symbols', 'templates', 'snippets'],
  format: ['block', 'font', 'size', 'color', 'highlight', 'alignment', 'spacing', 'direction', 'bold', 'italic', 'underline', 'strike', 'bulletList', 'orderedList', 'indent', 'outdent', 'taskList', 'subscript', 'superscript', 'code', 'clearFormatting', 'resetBlock'],
  tools: ['find', 'source', 'preview', 'fullscreen', 'slash', 'context', 'clear'],
};
const utilityIcons: Partial<Record<Utility, LucideIcon>> = {
  find: Search, source: FileCode2, preview: Eye, fullscreen: Maximize2, emoji: Smile, symbols: Omega,
  templates: LayoutTemplate, snippets: Files, slash: CommandIcon, context: MousePointer2, clear: Trash2,
};
const extraIcons: Partial<Record<string, LucideIcon>> = {
  link: Link2, image: ImageIcon, table: Table2, block: Pilcrow, font: Type, size: CaseSensitive,
  color: Baseline, highlight: Highlighter, alignment: AlignLeft, spacing: Rows3, direction: Languages,
};

export function RichTextToolbar({ editor, locked, toolbar, features, fonts, fontSizes, colors, utility, openUtility,
  editorProps, upload, uploadEnabled, imageUrls, linkRequest, allowRelativeLinks, fieldHidden,
  onPopupOpen, mode = 'standard', position = 'bottom', customCommands, run }: Props) {
  const uiText = useBsMessages();
  const [recentColors, setRecentColors] = useState<string[]>([]);
  const rememberColor = (value: string) => setRecentColors(previous => [value, ...previous.filter(item => item !== value)].slice(0, 10));
  const [popover, setPopover] = useState<Popover>(null);
  const [submenu, setSubmenu] = useState<PickerId | null>(null);
  const [sizeDraft, setSizeDraft] = useState('');
  const seenLinkRequest = useRef(linkRequest);
  const linkTrigger = useRef<HTMLButtonElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seenLinkRequest.current !== linkRequest) {
      seenLinkRequest.current = linkRequest;
      const link = linkTrigger.current;
      const anchor = link && link.getBoundingClientRect().width > 0 ? link : toolbarRef.current;
      if (anchor) { if (!onPopupOpen()) return; setPopover({ name: 'panel:link', anchor }); }
    }
  }, [linkRequest]);
  const close = useCallback(() => { setPopover(null); setSubmenu(null); }, []);
  useEffect(() => { if (utility) { setPopover(null); setSubmenu(null); } }, [utility]);
  const colorOptions = choices((colors ?? ['#222222', '#b42318', '#175cd3', '#067647', '#fde68a']).filter(styleRules.color));
  const pickers: Record<PickerId, Picker> = {
    block: { label: 'Paragraph style', options: [['0', 'Paragraph'], ...[1, 2, 3, 4, 5, 6].map(level => [String(level), 'Heading ' + level] as const)],
      apply: (active, value) => { const level = Number(value) as 1 | 2 | 3 | 4 | 5 | 6; if (level) active.chain().focus().setHeading({ level }).run(); else active.chain().focus().setParagraph().run(); } },
    font: { label: 'Font family', options: [['default', 'Default font'], ...choices((fonts ?? ['Arial', 'Georgia', 'Verdana', 'monospace']).filter(styleRules['font-family']))],
      apply: (active, value) => { const chain = active.chain().focus(); (value === 'default' ? chain.unsetFontFamily() : chain.setFontFamily(value)).run(); } },
    size: { label: 'Font size', options: [['default', 'Default size'], ...choices((fontSizes ?? [12, 14, 16, 20, 24, 32]).filter(validSize).map(String)), ['custom', 'Custom…']],
      apply: (active, value) => { const chain = active.chain().focus(); if (value === 'default') chain.unsetFontSize().run(); else if (validSize(Number(value))) chain.setFontSize(Number(value) + 'px').run(); } },
    color: { label: 'Text color', options: [['default', 'Reset color'], ...colorOptions],
      apply: (active, value) => { const chain = active.chain().focus(); (value === 'default' ? chain.unsetColor() : chain.setColor(value)).run(); } },
    highlight: { label: 'Highlight color', options: [['default', 'Remove highlight'], ...colorOptions],
      apply: (active, value) => { const chain = active.chain().focus(); (value === 'default' ? chain.unsetHighlight() : chain.setHighlight({ color: value })).run(); } },
    alignment: { label: 'Text alignment', options: [['default', 'Default alignment'], ...choices(['left', 'center', 'right', 'justify'])],
      apply: (active, value) => { const chain = active.chain().focus(); (value === 'default' ? chain.unsetTextAlign() : chain.setTextAlign(value)).run(); } },
    direction: { label: 'Writing direction', options: [['auto', 'Automatic'], ['ltr', 'Left to right'], ['rtl', 'Right to left']],
      apply: (active, value) => { active.chain().focus().setTextDirection(value as 'auto' | 'ltr' | 'rtl').run(); } },
    spacing: { label: 'Line spacing', options: [['default', 'Default spacing'], ...choices(['1', '1.25', '1.5', '2', '2.5', '3'])],
      apply: (active, value) => { const { state, view } = active; const { from, to } = state.selection; const tr = state.tr;
        state.doc.nodesBetween(from, to, (node, pos) => { if (node.isTextblock && 'lineHeight' in node.attrs) tr.setNodeMarkup(pos, undefined, { ...node.attrs, lineHeight: value === 'default' ? null : value }); });
        if (tr.docChanged) view.dispatch(tr); active.commands.focus(); } },
  };
  // Read the live selection instead of letting all native picker values reset to a static placeholder.
  const state = useEditorState({ editor, selector: ({ editor: active }) => ({
    active: Object.fromEntries(ids.map(id => { const command: Command = commands[id]; return [id, command.mark ? pressed(active, command.mark) : false]; })),
    canUndo: active.can().undo(), canRedo: active.can().redo(),
    block: active.isActive('heading') ? String(active.getAttributes('heading').level) : '0',
    font: String(active.getAttributes('textStyle').fontFamily ?? 'default'),
    size: String(active.getAttributes('textStyle').fontSize ?? 'default').replace(/px$/, ''),
    color: String(active.getAttributes('textStyle').color ?? 'default'),
    highlight: String(active.getAttributes('highlight').color ?? 'default'),
    alignment: String(active.getAttributes('paragraph').textAlign ?? active.getAttributes('heading').textAlign ?? 'default'),
    spacing: String(active.getAttributes('paragraph').lineHeight ?? active.getAttributes('heading').lineHeight ?? 'default'),
    direction: String(active.getAttributes('paragraph').dir ?? 'auto'),
  }) });
  const reserved = new Set<string>([...ids, ...pickerIds, 'link', 'table', 'image', ...Object.keys(utilityLabels)]);
  const customMap = new Map<string, NonNullable<typeof customCommands>[number]>();
  for (const item of customCommands ?? []) {
    if (item.id && !reserved.has(item.id) && !customMap.has(item.id)) customMap.set(item.id, item);
  }
  const utilities = (Object.keys(utilityLabels) as Utility[]).filter(id =>
    id === 'templates' ? Boolean(editorProps.templates?.length) : id === 'snippets' ? Boolean(editorProps.snippets?.length)
      : id === 'clear' ? editorProps.clearable !== false : true);
  const available = new Set<string>([...ids, ...pickerIds, 'link', 'table', 'image', ...utilities, ...customMap.keys()].filter(id => features?.[id] !== false));
  const isAvailable = (id: string) => available.has(id) && (id !== 'image' || imageUrls || uploadEnabled);
  const selected = (id: PickerId) => state?.[id] ?? 'default';
  function labelFor(id: string): string {
    if (id in commands) return commands[id as CommandId].label;
    if (id in pickers) return pickers[id as PickerId].label;
    if (id in utilityLabels) return utilityLabels[id as Utility];
    return customMap.get(id)?.label ?? ({ link: 'Link', image: 'Image', table: 'Table' } as Record<string, string>)[id] ?? id;
  }
  function iconFor(id: string) { return (id in commands ? commands[id as CommandId].icon : utilityIcons[id as Utility] ?? extraIcons[id]) ?? Ellipsis; }
  function activate(id: string, anchor?: HTMLElement) {
    if (locked && !['preview', 'find', 'fullscreen', 'source'].includes(id)) return;
    if (id in pickers) { if (!onPopupOpen()) return; if (anchor) setPopover({ name: 'picker:' + id, anchor }); return; }
    if (['image', 'table', 'link'].includes(id)) { if (!onPopupOpen()) return; if (anchor) setPopover({ name: 'panel:' + id, anchor }); return; }
    if (id in commands) { run(commands[id as CommandId].run); close(); return; }
    if (id in utilityLabels) { openUtility(id as Utility, anchor ?? popover?.anchor ?? toolbarRef.current ?? undefined); close(); return; }
    const custom = customMap.get(id);
    if (custom && !locked && (custom.isEnabled?.(editor) ?? true)) { run(custom.run); close(); }
  }
  function toggle(name: string, anchor: HTMLElement) {
    if (!onPopupOpen()) return;
    setSubmenu(null);
    setPopover(value => value?.name === name ? null : { name, anchor });
  }
  function actionButton(id: string, withText = false) {
    if (!isAvailable(id)) return null;
    const Icon = iconFor(id);
    const command: Command = commands[id as CommandId];
    const off = locked || (id === 'undo' && !state?.canUndo) || (id === 'redo' && !state?.canRedo)
      || Boolean(customMap.get(id)?.isEnabled && !customMap.get(id)?.isEnabled?.(editor));
    const isOpen = popover?.name === 'panel:' + id || popover?.name === 'picker:' + id;
    const buttonTitle = labelFor(id);
    return <button key={id} type="button" className={'bs-rte-tool' + (withText ? ' bs-rte-tool-text' : '')}
      ref={id === 'link' ? linkTrigger : undefined} title={buttonTitle} aria-label={buttonTitle}
      aria-pressed={command?.mark ? state?.active?.[id] ?? false : undefined}
      aria-expanded={['link', 'image', 'table'].includes(id) || id in pickers ? isOpen : undefined}
      disabled={off && !(['find', 'source', 'preview', 'fullscreen'].includes(id) && !editorProps.disabled)}
      onMouseDown={event => event.preventDefault()}
      onClick={event => { if (id in pickers) toggle('picker:' + id, event.currentTarget); else if (['link', 'image', 'table'].includes(id)) toggle('panel:' + id, event.currentTarget); else activate(id); }}>
      <Icon size={16} aria-hidden="true" />{withText && <span>{buttonTitle}</span>}{id in pickers && <ChevronDown size={12} aria-hidden="true" />}
    </button>;
  }
  function pickerButton(id: PickerId, width = false) {
    if (!isAvailable(id)) return null;
    const active = selected(id);
    const label = pickers[id].options.find(([key]) => key === active)?.[1] ?? (active !== 'default' ? active : id === 'font' ? 'Sans Serif' : id === 'size' ? '14' : pickers[id].label);
    const Icon = iconFor(id);
    return <button key={id} type="button" className={'bs-rte-tool bs-rte-picker-trigger' + (width ? ' bs-rte-picker-wide' : '')}
      aria-label={pickers[id].label + ': ' + label} title={pickers[id].label} aria-expanded={popover?.name === 'picker:' + id}
      disabled={locked} onMouseDown={e => e.preventDefault()}
      onClick={e => toggle('picker:' + id, e.currentTarget)}>
      {width ? <span className="bs-rte-selected-label">{label}</span> : <Icon size={16} aria-hidden="true" />}
      {(id === 'color' || id === 'highlight') && active !== 'default' && styleRules.color(active) && <span className="bs-rte-color-indicator" style={{ backgroundColor: active }} />}
      <ChevronDown size={12} aria-hidden="true" />
    </button>;
  }
  function menuButton(label: string, id: string, active = false) {
    return <button key={id} type="button" className="bs-rte-menu-item" disabled={locked && !['find', 'preview', 'source', 'fullscreen'].includes(id)}
      onMouseDown={event => event.preventDefault()}
      onClick={event => {
        if (id in pickers) setSubmenu(id as PickerId);
        else activate(id, popover?.anchor ?? event.currentTarget);
      }}>
      {(() => { const Icon = iconFor(id); return <Icon size={16} aria-hidden="true" />; })()}
      <span>{label}</span>{active && <Check size={14} aria-hidden="true" />}
      {id in pickers && <ChevronRight size={14} className="bs-rte-menu-chevron" aria-hidden="true" />}
    </button>;
  }
  const menuRoot = (kind: 'insert' | 'format' | 'tools') => <div className="bs-rte-menu-list" role="menu" aria-label={kind + ' commands'}>
    <div className="bs-rte-menu-heading">{kind === 'insert' ? 'Insert content' : kind === 'format' ? 'Text & paragraph formatting' : 'Editor utilities'}</div>
    {[...menuCategories[kind], ...(kind === 'tools' ? [...customMap.keys()] : [])].filter(id => isAvailable(id)).map(id => menuButton(labelFor(id), id))}
  </div>;
  function popupContent() {
    if (!popover) return null;
    const name = popover.name;
    if (name === 'panel:link') return <RichTextLinkPanel editor={editor} allowRelative={allowRelativeLinks} run={run} close={close} />;
    if (name === 'panel:image') return <RichTextImagePanel editor={editor} run={run} upload={upload} urls={imageUrls} uploadEnabled={uploadEnabled} close={close}/>;
    if (name === 'panel:table') return <RichTextTablePanel editor={editor} run={run} close={close} recentColors={recentColors} rememberColor={rememberColor} colors={colors}/>;
    if (name.startsWith('picker:') || submenu) {
      const id = submenu ?? (name.substring(7) as PickerId);
      const picker = pickers[id];
      if (id === 'color' || id === 'highlight') return <RichTextColorPalette
        label={picker.label} selected={selected(id)} colors={colors} recent={recentColors}
        remember={rememberColor} onApply={value => { run(active => picker.apply(active, value)); close(); }} />;
      return <div className="bs-rte-menu-list" role="menu" aria-label={picker.label}>
        {submenu && <button type="button" className="bs-rte-menu-back" onClick={() => setSubmenu(null)}><ChevronLeft size={15}/> {uiText("Back", "Back")}</button>}
        <div className="bs-rte-menu-heading">{picker.label}</div>
        {picker.options.filter(([value]) => value !== 'custom').map(([value, label]) => <button key={value} type="button" className="bs-rte-menu-item"
          role="menuitemradio" aria-checked={selected(id) === value} onMouseDown={e => e.preventDefault()}
          onClick={() => { run(active => picker.apply(active, value)); close(); }}>
          <span className="bs-rte-swatch-placeholder" />
          <span>{label}</span>{selected(id) === value && <Check size={14}/>}
        </button>)}
        {id === 'size' && <form autoComplete={BS_INTERNAL_AUTO_COMPLETE} className="bs-rte-picker-form" onSubmit={e => { e.preventDefault(); if (validSize(Number(sizeDraft))) { run(active => picker.apply(active, sizeDraft)); close(); } }}>
          <label>Custom size (8–96px) <input autoComplete={BS_INTERNAL_AUTO_COMPLETE} type="number" min="8" max="96" step="0.5" value={sizeDraft} onChange={e => setSizeDraft(e.target.value)} /></label><button type="submit" disabled={!validSize(Number(sizeDraft))}>{uiText("Apply", "Apply")}</button>
        </form>}
      </div>;
    }
    if (name === 'menu:advanced') return <div className="bs-rte-menu-list" role="menu" aria-label="Advanced options">
      <div className="bs-rte-menu-heading">Advanced commands</div>
      {['direction','spacing','taskList','subscript','superscript','code','clearFormatting','resetBlock'].filter(isAvailable).map(id => menuButton(labelFor(id), id))}
    </div>;
    if (name === 'menu:more') return <div className="bs-rte-menu-list" role="menu" aria-label="All editor commands">
      <div className="bs-rte-menu-heading">All editor commands</div>
      {[...menuCategories.insert, ...menuCategories.format, ...menuCategories.tools, ...customMap.keys()].filter((id, index, array) => isAvailable(id) && array.indexOf(id) === index).map(id => menuButton(labelFor(id), id))}
    </div>;
    if (name.startsWith('menu:')) return menuRoot(name.substring(5) as 'insert' | 'format' | 'tools');
    return null;
  }
  function categoryButton(kind: 'insert' | 'format' | 'tools' | 'more' | 'advanced') {
    const Icon = kind === 'insert' ? Plus : kind === 'format' ? Type : kind === 'tools' ? Wrench : Ellipsis;
    return <button type="button" className={'bs-rte-menu-trigger bs-rte-menu-' + kind}
      aria-label={kind === 'more' ? 'All editor commands' : kind + ' menu'} aria-expanded={popover?.name === 'menu:' + kind}
      onClick={event => toggle('menu:' + kind, event.currentTarget)}>
      <Icon size={16} aria-hidden="true"/><span>{kind === 'insert' ? 'Insert' : kind === 'format' ? 'Format' : kind === 'tools' ? 'Tools' : kind === 'advanced' ? 'Advanced' : 'More'}</span><ChevronDown size={12} aria-hidden="true"/>
    </button>;
  }
  function group(ids: readonly string[], key: string) { const children = ids.filter(isAvailable).map(id => id in pickers ? pickerButton(id as PickerId, id === 'font' || id === 'size') : actionButton(id));
    return children.some(Boolean) ? <div className="bs-rte-tool-group" key={key}>{children}</div> : null; }
  const customGroups = toolbar?.map((items, i) => group(items, 'custom-' + i));
  function toolbarKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && popover) { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || popover) return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (index + (event.key === 'ArrowRight' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }
  return <div className="bs-rte-toolbar" ref={toolbarRef} data-layout={mode} role="toolbar" aria-label="Rich text formatting" onKeyDown={toolbarKeys}>
    {mode !== 'compact' ? <>
      <div className="bs-rte-toolbar-row bs-rte-toolbar-format" role="group" aria-label="Formatting tools">
        {toolbar ? customGroups : <>
          {group(['font','size'], 'family')}
          {group(['bold','italic','underline','strike'], 'marks')}
          {group(['color','highlight'], 'colors')}
          {group(['alignment','bulletList','orderedList','indent','outdent'], 'paragraph')}
        </>}
        <span className="bs-rte-toolbar-spacer"/>{!toolbar && group(['undo','redo'], 'history')}
      </div>
      <div className="bs-rte-toolbar-row bs-rte-toolbar-actions" role="group" aria-label="Insert and editor tools">
        <div className="bs-rte-menu-set">{categoryButton('insert')}{categoryButton('format')}{categoryButton('tools')}</div>
        <div className="bs-rte-quick-group">{quickRow.filter(isAvailable).slice(0, 8).map(id => actionButton(id))}</div>
        <span className="bs-rte-toolbar-spacer"/>
        {mode === 'advanced' && categoryButton('advanced')}
      </div>
    </> : <div className="bs-rte-toolbar-row bs-rte-toolbar-compact" role="group" aria-label="Compact editing tools">
      {toolbar ? customGroups : group(['bold','italic','underline','bulletList','link'], 'basic')}
      <span className="bs-rte-toolbar-spacer"/>{categoryButton('insert')}{categoryButton('more')}{!toolbar && group(['undo','redo'], 'history')}
    </div>}
    {popover && <BsRichTextEditorPopup anchor={popover.anchor} close={close} hidden={fieldHidden} bottom={position === 'bottom'} wide={popover.name.startsWith('panel:')} label={popover.name.replace(':', ' ')} title={submenu ? pickers[submenu].label : labelFor(popover.name.split(':')[1])} navKey={popover.name + ':' + (submenu ?? '')}>
      {popupContent()}
    </BsRichTextEditorPopup>}
  </div>;
}
