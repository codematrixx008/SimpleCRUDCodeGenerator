import React, { useState, useCallback } from "react";
import { CommonProps } from "../type/types";
import "../css/bsAccordion.css";
import * as IoIcons from "react-icons/io";

const { IoIosArrowDown, IoIosArrowUp } = IoIcons as unknown as {
    [key: string]: React.FC<any>;
};

export type BsAccordionSingleProps = CommonProps & {
    title: React.ReactNode;
    children: React.ReactNode;
    defaultOpen?: boolean;
    disabled?: boolean;
    /**
     * Renders only the body content and keeps it always open/mounted.
     * Useful when a parent section already provides the accordion header.
     */
    hideHeader?: boolean;
};

export const BsAccordionSingle: React.FC<BsAccordionSingleProps> = ({
    title,
    children,
    defaultOpen = true,
    disabled = false,
    hideHeader = false,
    className,
    style,
    "data-testid": dataTestId,
}) => {
    const [isOpen, setIsOpen] = useState<boolean>(defaultOpen || hideHeader);
    // Lazy-mount the body on first open, then keep it mounted so collapsing
    // an accordion never destroys unsaved child component state.
    const [hasOpened, setHasOpened] = useState<boolean>(defaultOpen || hideHeader);

    const toggle = useCallback(() => {
        if (disabled || hideHeader) return;
        setIsOpen((prev) => {
            const next = !prev;
            if (next) setHasOpened(true);
            return next;
        });
    }, [disabled, hideHeader]);

    const effectiveOpen = hideHeader ? true : isOpen;
    const effectiveMounted = hideHeader ? true : hasOpened;
    const rootClassName = [
        "sg-accordion",
        hideHeader ? "sg-accordion--headerless" : "",
        className ?? "",
    ].filter(Boolean).join(" ");

    return (
        <div className={rootClassName} style={style} data-testid={dataTestId}>
            <div className="sg-accordion__item">
                {!hideHeader && (
                    <div
                        role="button"
                        className={`sg-accordion__header ${disabled ? "is-disabled" : ""}`}
                        aria-expanded={effectiveOpen}
                        aria-disabled={disabled || undefined}
                        tabIndex={disabled ? -1 : 0}
                        onClick={toggle}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                toggle();
                            }
                        }}
                    >
                        <div className="sg-accordion__title">{title}</div>

                        <span className="sg-accordion__chevron">
                            {effectiveOpen ? <IoIosArrowUp /> : <IoIosArrowDown />}
                        </span>
                    </div>
                )}

                {/* Body: mount on first open, then hide instead of unmounting. */}
                {effectiveMounted && (
                    <div
                        className={`sg-accordion__panel ${effectiveOpen ? "" : "closed"}`}
                        aria-hidden={!effectiveOpen}
                    >
                        <div className="sg-accordion__content">{children}</div>
                    </div>
                )}
            </div>
        </div>
    );
};
