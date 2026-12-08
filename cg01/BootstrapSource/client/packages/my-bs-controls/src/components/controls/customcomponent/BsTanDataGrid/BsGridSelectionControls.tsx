import * as React from "react";
export type IndeterminateCheckboxProps = React.InputHTMLAttributes<HTMLInputElement> & {
    indeterminate?: boolean;
};
/**
 * Simple reusable checkbox that supports the "indeterminate" visual state.
 */
export const IndeterminateCheckbox: React.FC<IndeterminateCheckboxProps> = ({ indeterminate, className, ...rest }) => {
    const ref = React.useRef<HTMLInputElement>(null);
    React.useEffect(() => {
        if (ref.current && typeof indeterminate === "boolean") {
            ref.current.indeterminate = indeterminate && !rest.checked;
        }
    }, [
        indeterminate, rest.checked
    ]);
    return (<input type="checkbox" ref={ref} className={(className ?? "") + " cursor-pointer"} {...rest}/>);
};
