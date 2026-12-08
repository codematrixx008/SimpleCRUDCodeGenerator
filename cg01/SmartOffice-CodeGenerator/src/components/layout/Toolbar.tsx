import type { ThemeName } from '../../types/ui';
import { IconButton } from '../ui/icons';

interface ToolbarProps {
  showLeft: boolean;
  showRight: boolean;
  showHidden: boolean;
  theme: ThemeName;
  canUndo: boolean;
  canRedo: boolean;
  canDelete: boolean;
  canReorder: boolean;
  onToggleLeft: () => void;
  onNewPage: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onDelete: () => void;
  onMoveEarlier: () => void;
  onMoveLater: () => void;
  onAutoLayout: () => void;
  onOpenSchemas: () => void;
  onToggleHidden: () => void;
  onToggleTheme: () => void;
  onToggleRight: () => void;
}

/** Second row: quick actions, document counters and panel toggles. */
export default function Toolbar(props: ToolbarProps) {
  const {
    showLeft,
    showRight,
    showHidden,
    theme,
    canUndo,
    canRedo,
    canDelete,
    canReorder,
    onToggleLeft,
    onNewPage,
    onUndo,
    onRedo,
    onDelete,
    onMoveEarlier,
    onMoveLater,
    onAutoLayout,
    onOpenSchemas,
    onToggleHidden,
    onToggleTheme,
    onToggleRight,
  } = props;

  return (
    <div className="toolbar">
      <IconButton
        icon="left"
        title="Toggle tools panel"
        active={showLeft}
        onClick={onToggleLeft}
      />
      <IconButton icon="plus" title="New page (Ctrl+Shift+N)" onClick={onNewPage} />
      <span className="sep" />
      <IconButton icon="undo" title="Undo (Ctrl+Z)" disabled={!canUndo} onClick={onUndo} />
      <IconButton
        icon="redo"
        title="Redo (Ctrl+Shift+Z)"
        disabled={!canRedo}
        onClick={onRedo}
      />
      <span className="sep" />
      <IconButton
        icon="trash"
        title="Delete selected (Del)"
        disabled={!canDelete}
        onClick={onDelete}
      />
      <IconButton
        icon="up"
        title="Move selected earlier"
        disabled={!canReorder}
        onClick={onMoveEarlier}
      />
      <IconButton
        icon="down"
        title="Move selected later"
        disabled={!canReorder}
        onClick={onMoveLater}
      />
      <IconButton icon="layout" title="Auto layout grid" onClick={onAutoLayout} />
      <span className="sep" />
      <IconButton icon="schema" title="Import / edit schemas" onClick={onOpenSchemas} />
      <IconButton
        icon={showHidden ? 'eye' : 'eyeOff'}
        title={showHidden ? 'Hide hidden tabs again' : 'Show hidden tabs'}
        active={showHidden}
        onClick={onToggleHidden}
      />
      <IconButton
        icon={theme === 'light' ? 'moon' : 'sun'}
        title={theme === 'light' ? 'Switch to dark theme' : 'Switch to light theme'}
        onClick={onToggleTheme}
      />
      <span className="grow" />
      <IconButton
        icon="right"
        title="Toggle inspector panel"
        active={showRight}
        onClick={onToggleRight}
      />
    </div>
  );
}
