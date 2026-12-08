import { Extension } from '@tiptap/core';

const fontFamilies = /^[a-zA-Z0-9 "'_,\-]{1,120}$/;
const color = /^(?:#[\da-f]{3,8}|rgba?\([\d.,%\s]+\))$/i;

export const styleRules: Record<string, (value: string) => boolean> = {
  'font-family': value => fontFamilies.test(value),
  'font-size': value => /^(\d+(?:\.\d+)?)px$/.test(value) && validSize(Number.parseFloat(value)),
  color: value => color.test(value),
  'background-color': value => color.test(value),
  'line-height': value => /^(?:1(?:\.\d{1,2})?|2(?:\.\d{1,2})?|3(?:\.0+)?)$/.test(value),
  'text-align': value => ['left', 'center', 'right', 'justify'].includes(value),
};

export function validSize(value: number) {
  return Number.isFinite(value) && value >= 8 && value <= 96;
}

export const ParagraphSpacing = Extension.create({
  name: 'bsParagraphSpacing',
  addGlobalAttributes() {
    return [{
      types: ['paragraph', 'heading', 'blockquote'],
      attributes: {
        lineHeight: {
          default: null,
          parseHTML: element => styleRules['line-height'](element.style.lineHeight) ? element.style.lineHeight : null,
          renderHTML: attrs => attrs.lineHeight ? { style: 'line-height: ' + attrs.lineHeight } : {},
        },
      },
    }];
  },
});
