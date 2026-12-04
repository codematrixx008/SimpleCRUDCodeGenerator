import type { CSSProperties } from 'react';
import logo from '../../assets/logo.svg';

/** Inline stroke icons (24×24 viewBox) used by the toolbar and menus. */
export const ICONS = {
  undo: ['M3 7v6h6', 'M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13'],
  redo: ['M21 7v6h-6', 'M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3L21 13'],
  trash: [
    'M3 6h18',
    'M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
    'M10 11v6M14 11v6',
    'M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2',
  ],
  copy: [
    'M11 9h9a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z',
    'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
  ],
  front: ['M8 8h12v12H8z', 'M4 16V4h12'],
  back: ['M4 4h12v12H4z', 'M8 20h12V8'],
  zoomIn: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.3-4.3', 'M11 8v6M8 11h6'],
  zoomOut: ['M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', 'M21 21l-4.3-4.3', 'M8 11h6'],
  fit: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5'],
  collapse: ['M4 9h5V4', 'M20 9h-5V4', 'M4 15h5v5', 'M20 15h-5v5'],
  left: ['M3 5h18v14H3z', 'M9 5v14'],
  right: ['M3 5h18v14H3z', 'M15 5v14'],
  plus: ['M12 5v14', 'M5 12h14'],
  schema: ['M4 4h16v16H4z', 'M4 9h16', 'M9 9v11'],
  tabLayout: ['M4 7h6l2 3h8v10H4z', 'M4 13h16'],
  listLayout: ['M4 5h16v14H4z', 'M8 9h8m-8 3h8m-8 3h5'],
  detailLayout: ['M4 5h16v14H4z', 'M4 9h16', 'M8 13h3m2 0h3m-8 3h3m2 0h3'],
  fieldLayout: ['M4 9h16v7H4z', 'M7 12.5h4'],
  chevron: ['m9 6 6 6-6 6'],
  grip: ['M10 7h.01m4 0h.01M10 12h.01m4 0h.01M10 17h.01m4 0h.01'],
  layout: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z'],
  eyeOff: [
    'M3 3l18 18',
    'M10.6 6.2A11 11 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3 3.6',
    'M6.1 8.2A17 17 0 0 0 2 12s3.5 6 10 6c1.4 0 2.6-.3 3.7-.8',
  ],
  up: ['M12 19V5', 'M5 12l7-7 7 7'],
  down: ['M12 5v14', 'M19 12l-7 7-7-7'],
  sun: [
    'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
    'M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  ],
  moon: ['M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z'],
  pencil: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z'],
  // Lucide Search: circle (cx=11, cy=11, r=8) and diagonal handle.
  search: ['M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0z', 'm21 21-4.35-4.35'],
  save: ['M5 3h11l3 3v15H5z', 'M8 3v6h7V3', 'M8 21v-6h8v6'],
  x: ['M18 6 6 18', 'M6 6l12 12'],
  arrowLeft: ['M19 12H5', 'M12 19l-7-7 7-7'],
  arrowRight: ['M5 12h14', 'M12 5l7 7-7 7'],
  filter: ['M3 5h18l-7 8v6l-4 2v-8z'],
  sort: ['M11 5h10', 'M11 12h7', 'M11 19h4', 'M4 5v14', 'M2 17l2 2 2-2'],
  download: ['M12 3v12', 'M7 10l5 5 5-5', 'M5 21h14'],
  fileSpreadsheet: ['M6 2h9l5 5v15H6z', 'M14 2v6h6', 'M9 12h6', 'M9 16h6'],
  columns: ['M4 4h16v16H4z', 'M12 4v16'],
  settings: [
    'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
    'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  ],
  printer: ['M6 9V3h12v6', 'M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2', 'M6 14h12v7H6z'],
  refresh: ['M21 12a9 9 0 1 1-3-6.7', 'M21 3v6h-6'],
  sliders: ['M4 6h16', 'M4 12h16', 'M4 18h16', 'M8 4v4', 'M16 10v4', 'M11 16v4'],
  fileJson: ['M6 2h9l5 5v15H6z', 'M14 2v6h6', 'M9 13h1', 'M14 13h1', 'M9 17h1', 'M14 17h1'],
  chevronDown: ['m6 9 6 6 6-6'],
  folder: ['M3 6h7l2 2h9v11H3z', 'M3 10h18'],
  file: ['M6 2h9l5 5v15H6z', 'M15 2v5h5'],
  pin: ['M8 3h8', 'M9 3v6l-3 3v2h12v-2l-3-3V3', 'M12 14v7'],
} as const;

export type IconName = keyof typeof ICONS;

interface IconProps {
  name: IconName;
  className?: string;
  style?: CSSProperties;
}

export function Icon({ name, className, style }: IconProps) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={style}
    >
      {ICONS[name].map((d, i) => (
        <path key={i} d={d} />
      ))}
    </svg>
  );
}

interface IconButtonProps {
  icon: IconName;
  title?: string;
  onClick?: () => void;
  disabled?: boolean;
  active?: boolean;
}

export function IconButton({ icon, title, onClick, disabled, active }: IconButtonProps) {
  return (
    <button
      className={'icon-btn' + (active ? ' active' : '')}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon name={icon} />
    </button>
  );
}

export function Logo() {
  return <img src={logo} width="30" height="30" alt="" />;
}
