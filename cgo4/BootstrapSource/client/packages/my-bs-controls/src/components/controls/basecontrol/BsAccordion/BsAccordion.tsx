import React, { useState } from "react";
import clsx from "clsx";
import type { BsControlType } from "../../shared/BsControlType";
import "./BsAccordion.css";
export type AccordionSize = "sm" | "md" | "lg";
export type AccordionVariant = "default" | "bordered" | "filled" | "shadow";
export type AccordionIconPosition = "left" | "right";
export interface BsAccordionItem {
    key: string;
    title: React.ReactNode;
    content: React.ReactNode;
    disabled?: boolean;
    icon?: React.ReactNode;
    badge?: React.ReactNode;
}
export interface BsAccordionProps {
    controlType?: Extract<BsControlType, 'ACC'>;
    items: BsAccordionItem[];
    multiple?: boolean;
    defaultOpenKeys?: string[];
    size?: AccordionSize;
    variant?: AccordionVariant;
    iconPosition?: AccordionIconPosition;
    showDividers?: boolean;
    animated?: boolean;
    className?: string;
    style?: React.CSSProperties;
    onItemToggle?: (key: string, isOpen: boolean) => void;
}
export const BsAccordion: React.FC<BsAccordionProps> = ({
    controlType, items, multiple = false, defaultOpenKeys = [],
    size = "md", variant = "default", iconPosition = "right",
    showDividers = true, animated = true, className,
    style, onItemToggle, }) => {
    const [openKeys, setOpenKeys] = useState<string[]>(defaultOpenKeys);
    const toggle = (key: string) => {
        const item = items.find(item => item.key === key);
        if (item?.disabled)
            return;
        setOpenKeys((prev) => {
            const alreadyOpen = prev.includes(key);
            let newOpenKeys: string[];
            if (multiple) {
                newOpenKeys = alreadyOpen ? prev.filter((k) => k !== key) : [
                    ...prev, key
                ];
            }
            else {
                newOpenKeys = alreadyOpen ? [] : [
                    key
                ];
            }
            // Call callback
            onItemToggle?.(key, !alreadyOpen);
            return newOpenKeys;
        });
    };
    const containerClasses = clsx("bs-accordion",
        `bs-accordion-${size}`, `bs-accordion-${variant}`,
        `bs-accordion-icon-${iconPosition}`, showDividers && "bs-accordion-dividers",
        animated && "bs-accordion-animated", className);
    return (<div className={containerClasses} style={style} data-control-type={controlType}>
      {items.map((item, index) => {
            const isOpen = openKeys.includes(item.key);
            const isFirst = index === 0;
            const isLast = index === items.length - 1;
            const itemClasses = clsx("bs-accordion-item",
                isOpen && "bs-accordion-item-open",
                item.disabled && "bs-accordion-item-disabled",
                isFirst && "bs-accordion-item-first",
                isLast && "bs-accordion-item-last");
            return (<div key={item.key} className={itemClasses}>
            {/* Header */}
            <div role="button" tabIndex={item.disabled ? -1 : 0}
                className="bs-accordion-header" aria-expanded={
                isOpen} aria-disabled={item.disabled}
                onClick={() => toggle(item.key)}
                onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggle(item.key);
                    }
                }}>
              {/* Left Icon */}
              {item.icon && iconPosition === "left" && (<div className="bs-accordion-icon bs-accordion-icon-left">
                  {item.icon}
                </div>)}

              {/* Title */}
              <div className="bs-accordion-title">
                {item.title}
              </div>

              {/* Badge */}
              {item.badge && (<div className="bs-accordion-badge">
                  {item.badge}
                </div>)}

              {/* Right Icon */}
              <div className="bs-accordion-chevron">
                {isOpen ? (<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M12 8l-6 6 1.41 1.41L12 10.83l4.59 4.58L18 14z"/>
                  </svg>) : (<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z"/>
                  </svg>)}
              </div>

              {/* Custom Icon */}
              {item.icon && iconPosition === "right" && (<div className="bs-accordion-icon bs-accordion-icon-right">
                  {item.icon}
                </div>)}
            </div>

            {/* Body */}
            <div className="bs-accordion-panel">
              <div className="bs-accordion-content" style={{
                marginTop: 20, padding: "10px"
            }}>
                {item.content}
              </div>
            </div>
          </div>);
        })}
    </div>);
};
