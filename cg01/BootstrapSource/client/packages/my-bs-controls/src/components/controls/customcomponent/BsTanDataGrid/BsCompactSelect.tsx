import { useEffect,useRef,useState } from "react";
type Option = {
    label: string;
    value: string;
};
type CompactSelectProps = {
    value: string;
    onChange: (v: string) => void;
    options: Option[];
    placeholder?: string;
    width?: number;
};
export default function BsCompactSelect({ value,
    onChange, options, placeholder = "Select",
    width = 140, }: CompactSelectProps) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement | null>(null);
    // close dropdown on outside click
    useEffect(() => {
        function handleClick(e: MouseEvent) {
            if (ref.current && !ref.current.contains(e.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener("mousedown", handleClick);
        return () => document.removeEventListener("mousedown", handleClick);
    }, []);
    return (<div ref={ref} style={{
            position: "relative",
            width,
            fontSize: "11px"
        }}>
      {/* SELECT BOX */}
      <div onClick={() => setOpen((o) => !o)} style={{
            border: "1px solid #bbb",
            padding: "2px 22px 2px 4px", // space for arrow
            borderRadius: "3px",
            background: "var(--u-surface, #fff)",
            cursor: "pointer",
            position: "relative",
            userSelect: "none"
        }}>
        {value ? options.find((o) => o.value === value)?.label : placeholder}

        {/* ▼ ARROW ICON */}
        <span style={{
            position: "absolute",
            right: "6px",
            top: "50%",
            transform: "translateY(-50%)",
            fontSize: "10px",
            color: "#444",
            pointerEvents: "none"
        }}>
          ▼
        </span>
      </div>

      {/* DROPDOWN LIST */}
      {open && (<div style={{
                position: "absolute",
                top: "100%",
                left: 0,
                width: "100%",
                background: "var(--u-surface, #fff)",
                border: "1px solid #ccc",
                borderRadius: 3,
                marginTop: 2,
                zIndex: 9999,
                boxShadow: "0 2px 6px rgba(0,0,0,0.12)"
            }}>
          {options.map((opt) => {
                const active = value === opt.value;
                return (<div key={opt.value} onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                    }} style={{
                        padding: "2px 6px",
                        height: 20,
                        display: "flex",
                        alignItems: "center",
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                        background: active ? "rgba(79,70,229,0.10)" : "transparent",
                        fontWeight: active ? 600 : 400,
                        fontSize: "11px"
                    }} onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(0,0,0,0.06)")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = active
                        ? "rgba(79,70,229,0.10)"
                        : "transparent")}>
                {opt.label}
              </div>);
            })}
        </div>)}
    </div>);
}
