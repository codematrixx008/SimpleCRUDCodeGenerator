import React, { forwardRef, useState, ButtonHTMLAttributes,
    MouseEvent, KeyboardEvent, FocusEvent, ReactNode,
    } from "react";
import clsx from "clsx";
import "./BsButtonControl.css";
type Variant = "theme" | "primary" | "secondary" | "success" | "danger";
type Size = "sm" | "md" | "lg";
type TooltipPosition = "top" | "bottom" | "left" | "right";
export interface BsButtonControlProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> {
    /**
     * Prefer `children` for complex content.
     * Use `text` for common/simple usage.
     */
    text?: string;
    /**
     * Legacy/simple label support (optional).
     * If both label and text exist, `text` wins.
     */
    label?: string;
    iconLeft?: ReactNode;
    iconRight?: ReactNode;
    variant?: Variant;
    size?: Size;
    fullWidth?: boolean;
    loading?: boolean;
    tooltip?: string;
    tooltipPosition?: TooltipPosition;
    ripple?: boolean;
    rounded?: boolean;
    useSubmitBehavior?: boolean;
    onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
    onFocus?: (e: FocusEvent<HTMLButtonElement>) => void;
    onBlur?: (e: FocusEvent<HTMLButtonElement>) => void;
    onKeyDown?: (e: KeyboardEvent<HTMLButtonElement>) => void;
}
// Reusable button component with customizable styles and interactive features.
export const BsButtonControl = forwardRef<HTMLButtonElement,
    BsButtonControlProps>(({ text, label, iconLeft,
    iconRight, variant = "theme", size = "md",
    fullWidth = false, disabled = false, loading = false,
    tooltip, tooltipPosition = "top", ripple = false,
    rounded = false, useSubmitBehavior = false,
    type, onClick, onFocus, onBlur, onKeyDown,
    className, children, ...rest }, ref) => {
    const [ripples, setRipples] = useState<{
        x: number;
        y: number;
    }[]>([]);
    const resolvedType: ButtonHTMLAttributes<HTMLButtonElement>["type"] = type ?? (useSubmitBehavior ? "submit" : "button");
    const isDisabled = disabled || loading;
    const handleClick = (e: MouseEvent<HTMLButtonElement>) => {
        if (isDisabled) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        if (ripple) {
            const rect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            setRipples((prev) => [
                ...prev,
                {
                    x, y
                }
            ]);
            setTimeout(() => setRipples((prev) => prev.slice(1)), 600);
        }
        onClick?.(e);
    };
    const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
        if (isDisabled && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            e.stopPropagation();
            return;
        }
        onKeyDown?.(e);
    };
    const classes = clsx("bs-btn", `bs-btn-${variant}`,
        `bs-btn-${size}`, fullWidth && "bs-btn-full",
        rounded && "bs-btn-rounded", loading && "bs-btn-loading",
        isDisabled && "bs-btn-disabled", className);
    // Render priority:
    // 1) children (your existing preferred usage)
    // 2) text
    // 3) label (legacy)
    const contentText = text ?? label ?? "";
    const hasChildren = React.Children.count(children) > 0;
    const hasText = !!contentText;
    return (<span className={clsx("bs-btn-wrapper", fullWidth && "bs-btn-wrapper-full")}>
        <button ref={ref} type={resolvedType} className={
            classes} disabled={isDisabled} onClick={
            handleClick} onFocus={onFocus} onBlur={
            onBlur} onKeyDown={handleKeyDown} aria-label={
            tooltip || contentText || (typeof children === "string" ? children : undefined)}
            aria-busy={loading} {...rest}>
          {ripple &&
            ripples.map((r, i) => (<span key={i} className="bs-ripple" style={{
                left: r.x, top: r.y, animationDelay: `${i * 0.1}s`
            }}/>))}

          {loading && <span className="bs-btn-spinner" aria-hidden="true"/>}

          <span className={clsx("bs-btn-content", loading && "bs-btn-content-hidden")}>
            {iconLeft && <span className="bs-icon bs-icon-left">{iconLeft}</span>}

            {/* Your preferred: children first */}
            {hasChildren ? (children) : hasText ? (<span className="bs-label">{contentText}</span>) : null}

            {iconRight && <span className="bs-icon bs-icon-right">{iconRight}</span>}
          </span>
        </button>

        {tooltip && !isDisabled && (<span className={
            clsx("bs-tooltip", `bs-tooltip-${tooltipPosition}`)}
            role="tooltip">
            {tooltip}
          </span>)}
      </span>);
});
BsButtonControl.displayName = "BsButtonControl";
