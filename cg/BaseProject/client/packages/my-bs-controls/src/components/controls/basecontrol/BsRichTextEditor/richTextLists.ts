import { Extension, type Editor } from '@tiptap/core';
import { TaskItem } from '@tiptap/extension-list';

export const KeyboardTaskItem = TaskItem.extend({
  addNodeView() {
    const render = this.parent?.();
    if (!render) throw new Error('Task item node view is unavailable.');
    return props => {
      const view = render(props);
      return {
        ...view,
        stopEvent: event => event.target instanceof HTMLInputElement || Boolean(view.stopEvent?.(event)),
      };
    };
  },
}).configure({ nested: true, HTMLAttributes: { 'data-type': 'taskItem' } });

export function isIndent(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 8;
}

export const ParagraphLayout = Extension.create({
  name: 'bsParagraphLayout',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading'],
      attributes: {
        dir: {
          default: null,
          parseHTML: element => {
            const dir = element.getAttribute('dir');
            return dir === 'ltr' || dir === 'rtl' || dir === 'auto' ? dir : null;
          },
          renderHTML: attrs => attrs.dir ? { dir: attrs.dir } : {},
        },
        indent: {
          default: 0,
          parseHTML: element => {
            const value = Number(element.getAttribute('data-indent'));
            return isIndent(value) ? value : 0;
          },
          renderHTML: attrs => attrs.indent && isIndent(attrs.indent) ? { 'data-indent': attrs.indent } : {},
        },
      },
    }];
  },
});

export function changeIndent(editor: Editor, delta: 1 | -1) {
  const { state, view } = editor;
  const { from, to, $from } = state.selection;
  for (let depth = $from.depth; depth > 0; depth--) {
    const name = $from.node(depth).type.name;
    if (name === 'listItem' || name === 'taskItem') {
      const chain = editor.chain().focus();
      (delta > 0 ? chain.sinkListItem(name) : chain.liftListItem(name)).run();
      return;
    }
  }
  const transaction = state.tr;
  state.doc.nodesBetween(from, to, (node, position) => {
    if (node.isTextblock && isIndent(node.attrs.indent)) {
      const indent = Math.min(8, Math.max(0, node.attrs.indent + delta));
      if (indent !== node.attrs.indent) transaction.setNodeMarkup(position, undefined, { ...node.attrs, indent });
    }
  });
  if (transaction.docChanged) view.dispatch(transaction);
  editor.commands.focus();
}
