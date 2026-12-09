import { TableKit, TableCell, TableHeader } from '@tiptap/extension-table';
import { styleRules } from './richTextTypography';

function background() {
  return {
    default: null,
    parseHTML: (element: HTMLElement) => {
      const color = element.style.backgroundColor;
      return styleRules['background-color'](color) ? color : null;
    },
    renderHTML: (attributes: Record<string, unknown>) => typeof attributes.background === 'string'
      && styleRules['background-color'](attributes.background) ? { style: 'background-color: ' + attributes.background } : {},
  };
}

const textAlign = {
  default: null,
  parseHTML: (element: HTMLElement) => {
    const value = element.style.textAlign;
    return styleRules['text-align'](value) ? value : null;
  },
  renderHTML: (attributes: Record<string, unknown>) => typeof attributes.textAlign === 'string'
    && styleRules['text-align'](attributes.textAlign) ? { style: 'text-align: ' + attributes.textAlign } : {},
};

export const RichTextTables = [
  TableKit.configure({ table: { resizable: true, cellMinWidth: 48, renderWrapper: true }, tableCell: false, tableHeader: false }),
  TableCell.extend({ addAttributes() { return { ...this.parent?.(), background: background(), textAlign }; } }),
  TableHeader.extend({ addAttributes() { return { ...this.parent?.(), background: background(), textAlign }; } }),
];
