import { useEffect, useRef, useState } from 'react';

/** The generation endpoint returns one result, not per-stage progress events. */
export default function GenerationBusyOverlay() {
  const [seconds, setSeconds] = useState(0);
  const status = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const start = Date.now();
    status.current?.focus({ preventScroll: true });
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - start) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const elapsed = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return <div className="output-busy-overlay">
    <div ref={status} className="output-busy-card" tabIndex={-1} role="status" aria-live="polite">
      <div className="output-busy-heading"><span className="output-spinner" aria-hidden="true"/><strong>Generating project…</strong></div>
      <p>Processing saved designs and preparing generated source.</p>
      <div className="output-progress" role="progressbar" aria-label="Generation in progress"><span/></div>
      <div className="output-busy-foot"><span>Waiting for generation to finish</span><span aria-live="off" aria-label={`Elapsed ${elapsed}`}>{elapsed}</span></div>
    </div>
  </div>;
}
