import React from "react";
import clsx from "clsx";
import "./BsCardGrid.css";

export type BsCardGridColumns = 1 | 2 | 3 | 4;

export type BsCardGridItemProps = {
  /**
   * Override the Bootstrap column wrapper for this one item.
   * Example: "col-12" for full row, or "col-12 col-md-6 col-xl-3" for a quarter-width card on XL.
   */
  colClassName?: string;
  /** Extra class for this item's generated column wrapper. */
  className?: string;
  /** Extra class for this item's card wrapper when wrapCard is enabled. */
  cardClassName?: string;
  /** Per-item override for the parent wrapCard setting. */
  wrapCard?: boolean;
  children?: React.ReactNode;
};

export type BsCardGridProps = {
  /** Number of cards per row on XL breakpoint */
  columns?: BsCardGridColumns;
  /** Content of each card (one child = one card) */
  children: React.ReactNode;
  /** Use container or container-fluid */
  fluid?: boolean;
  /** Extra class for outer container */
  className?: string;
  /** Extra class for row */
  rowClassName?: string;
  /** Extra class for every generated column wrapper */
  itemClassName?: string;
  /** Extra class for each card */
  cardClassName?: string;
  /** If false, do NOT wrap children in .card (assume child already is a card) */
  wrapCard?: boolean;
};

type BsCardGridComponent = React.FC<BsCardGridProps> & {
  Item: React.FC<BsCardGridItemProps>;
};

const defaultColClass = (columns: BsCardGridColumns): string => {
  switch (columns) {
    case 1:
      return "col-12";
    case 2:
      return "col-12 col-md-6";
    case 3:
      return "col-12 col-md-6 col-xl-4";
    case 4:
    default:
      return "col-12 col-md-6 col-xl-3";
  }
};

const BsCardGridItem: React.FC<BsCardGridItemProps> = ({ children }) => <>{children}</>;
BsCardGridItem.displayName = "BsCardGrid.Item";

const isBsCardGridItem = (
  child: React.ReactNode
): child is React.ReactElement<BsCardGridItemProps> =>
  React.isValidElement(child) && child.type === BsCardGridItem;

/**
 * Responsive card grid based on Bootstrap grid system.
 * - xs: always 1 per row by default
 * - md: up to 2 per row by default
 * - xl: 1..4 per row based on `columns`
 *
 * Use `<BsCardGrid.Item colClassName="...">` when one item should not follow
 * the parent `columns` setting.
 */
export const BsCardGrid: BsCardGridComponent = ({
  columns = 3,
  children,
  fluid = true,
  className,
  rowClassName,
  itemClassName,
  cardClassName,
  wrapCard = true,
}) => {
  const containerClass = fluid ? "container-fluid" : "container";
  const colClass = React.useMemo(() => defaultColClass(columns), [columns]);
  const items = React.Children.toArray(children).filter(Boolean);

  return (
    <div className={clsx(containerClass, "bs-card-grid", className)}>
      <div className={clsx("row", "bsCardGrid-row-container", rowClassName)}>
        {items.map((child, index) => {
          const itemProps = isBsCardGridItem(child) ? child.props : undefined;
          const effectiveWrapCard = itemProps?.wrapCard ?? wrapCard;
          const effectiveCardClassName = clsx(cardClassName, itemProps?.cardClassName);
          const content = itemProps ? itemProps.children : child;

          return (
            <div
              className={clsx(
                "bsCardGrid-col-container",
                itemProps?.colClassName ?? colClass,
                itemClassName,
                itemProps?.className
              )}
              key={(React.isValidElement(child) && child.key) || index}
            >
              {effectiveWrapCard ? (
                <div className={clsx("card", effectiveCardClassName)}>{content}</div>
              ) : (
                content
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

BsCardGrid.Item = BsCardGridItem;
BsCardGrid.displayName = "BsCardGrid";

export default BsCardGrid;
