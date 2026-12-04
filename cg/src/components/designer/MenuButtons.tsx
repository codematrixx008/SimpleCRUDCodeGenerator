import type { TopMenuButton } from '../../types/model';
import { quickMenuButtons } from '../../model';
import { ICONS, Icon } from '../ui/icons';
import type { IconName } from '../ui/icons';

interface MenuButtonsProps {
  buttons: TopMenuButton[];
}

function iconNameFor(button: TopMenuButton): IconName {
  return button.icon in ICONS ? (button.icon as IconName) : 'plus';
}

/** Top-right child-tab buttons: quick icons plus an “All Menu” overflow. */
export default function MenuButtons({ buttons }: MenuButtonsProps) {
  const quick = quickMenuButtons(buttons);

  return (
    <div className="top-menu-buttons" onClick={(event) => event.stopPropagation()}>
      {quick.map((button, index) => {
        const previous = quick[index - 1];
        const group = button.actionId && button.actionId <= 3 ? 'edit' : 'view';
        const previousGroup = previous?.actionId && previous.actionId <= 3 ? 'edit' : 'view';
        return (
          <span key={button.id} className="top-menu-slot">
            {index > 0 && group !== previousGroup && <span className="top-menu-divider" />}
            <button
              type="button"
              className="top-menu-btn"
              title={button.label}
              aria-label={button.label}
            >
              <Icon name={iconNameFor(button)} />
            </button>
          </span>
        );
      })}

      {quick.length > 0 && (
        <details className="top-menu-more">
          <summary className="top-menu-all" title="Show every visible menu button">
            All Menu
            <Icon name="chevronDown" className="top-menu-chevron" />
          </summary>
          <div className="top-menu-dropdown" role="menu">
            {quick.map((button) => (
              <button
                key={button.id}
                type="button"
                role="menuitem"
                className="top-menu-item"
                title={button.label}
              >
                <Icon name={iconNameFor(button)} />
                <span>{button.label}</span>
                {button.custom && <em>custom</em>}
              </button>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
