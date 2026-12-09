import React from "react";
import clsx from "clsx";
import { BsAccordionSingle } from "../BsAccordionSingle";
import "./BsDetailSection.css";
export type BsDetailSectionProps = {
    sectionId: string;
    title: React.ReactNode;
    children: React.ReactNode;
    defaultOpen?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    hidden?: boolean;
    titleActions?: React.ReactNode;
    className?: string;
    contentClassName?: string;
};
export function BsDetailSection({ sectionId, title,
    children, defaultOpen = true, disabled = false,
    readOnly = false, hidden = false, titleActions,
    className, contentClassName, }
    : BsDetailSectionProps) {
    if (hidden)
        return null;
    const titleNode = (<div className="bs-detail-section-title-row">
      <span className="bs-detail-section-title-text">{title}</span>
      {titleActions ? (<span className="bs-detail-section-title-actions" onClick={
          (event) => event.stopPropagation()} onKeyDown={
          (event) => event.stopPropagation()}>
          {titleActions}
        </span>) : null}
    </div>);
    return (<section id={sectionId} data-section-id={
        sectionId} data-read-only={readOnly || undefined}
        className={clsx("bs-detail-section", className)}
        >
      <BsAccordionSingle title={titleNode} defaultOpen={defaultOpen} disabled={disabled}>
        <div className={clsx("bs-detail-section-content", contentClassName)}>
          {children}
        </div>
      </BsAccordionSingle>
    </section>);
}
export default BsDetailSection;
