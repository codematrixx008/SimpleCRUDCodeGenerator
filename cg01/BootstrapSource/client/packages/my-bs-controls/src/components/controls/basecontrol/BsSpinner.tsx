import type { CSSProperties } from 'react';
import './BsSpinner.css';

interface BsSpinnerProps {
  size?: number; // Diameter, in pixels.
  strokeWidth?: number;
  color?: string;
  label?: string;
  style?: CSSProperties;
  className?: string;
}

/** Reusable SVG spinner. Keep its existing public props and visual defaults. */
export default function BsSpinner({
  size = 32,
  strokeWidth = 3,
  color = 'var(--main-theme)',
  label,
  style,
  className,
}: BsSpinnerProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <div
      className={className}
      style={{
        display: 'inline-flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 8,
        ...style,
      }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        role="progressbar"
        aria-busy="true"
        aria-label={label ?? 'Loading'}
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#e5e7eb"
          strokeWidth={strokeWidth}
        />
        <circle
          className="bs-spinner__indicator"
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${circumference * 0.25} ${circumference}`}
          strokeLinecap="round"
        />
      </svg>
      {label ? <span style={{fontSize: 12, color: '#6b7280'}}>{label}</span> : null}
    </div>
  );
}
