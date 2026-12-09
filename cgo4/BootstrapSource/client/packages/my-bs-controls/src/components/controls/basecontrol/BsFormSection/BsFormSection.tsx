import React from "react";
import clsx from "clsx";
export type BsFormSectionProps = {
    title?: React.ReactNode;
    subtitle?: React.ReactNode;
    right?: React.ReactNode;
    className?: string;
    bodyClassName?: string;
    containerFluid?: boolean;
    children?: React.ReactNode;
};
export function BsFormSection({ title, subtitle,
    right, className, bodyClassName, containerFluid = true,
    children, }: BsFormSectionProps) {
    return (<div className={clsx("card", className)}>
      {(title || right || subtitle) ? (<div className="card-header bg-transparent">
          <div className="d-flex justify-content-between align-items-start gap-3">
            <div>
              {title ? <div className="h6 mb-0">{title}</div> : null}
              {subtitle ? <div className="text-body-secondary small mt-1">{subtitle}</div> : null}
            </div>
            {right ? <div className="d-flex align-items-center">{right}</div> : null}
          </div>
        </div>) : null}

      <div className={clsx("card-body", bodyClassName)}>
        {containerFluid ? <div className="container-fluid p-0">{children}</div> : children}
      </div>
    </div>);
}
export default BsFormSection;
