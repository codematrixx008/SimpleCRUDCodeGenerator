import React from "react";
import { createPortal } from "react-dom";
type FilterPopupPortalProps = {
    anchorRect: DOMRect;
    children: React.ReactNode;
    width?: number;
};
export const FilterPopupPortal: React.FC<FilterPopupPortalProps> = ({
    anchorRect, children, width = 160, // replaced 260 → 160 (old styling)
 }) => {
    const [style, setStyle] = React.useState<React.CSSProperties>({});
    React.useEffect(() => {
        const margin = 6; // old styling
        const vw = window.innerWidth;
        let left = anchorRect.left;
        let top = anchorRect.bottom + 3;
        // Clamp horizontally
        if (left + width + margin > vw) {
            left = vw - width - margin;
        }
        if (left < margin) {
            left = margin;
        }
        setStyle({
            position: "fixed",
            top,
            left,
            width,
            zIndex: 2000
        });
    }, [
        anchorRect, width
    ]);
    return createPortal(<div style={{
            background: "#fff",
            border: "1px solid #d0d0d0", // old styling
            borderRadius: 4, // old styling
            padding: 4, // old styling
            boxShadow: "0 2px 8px rgba(0,0,0,0.12)", // old styling
            fontSize: 11, // old styling
            ...style
        }}>
      {children}
    </div>, document.body);
};
