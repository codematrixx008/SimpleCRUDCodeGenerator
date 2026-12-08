import { Component, type ErrorInfo, type ReactNode } from 'react';
import './BsErrorBoundary.css';

export interface BsErrorBoundaryProps {
  children: ReactNode;
  /** Changing scopeKey resets a failed boundary (e.g. moving to a different record). */
  scopeKey: string;
  title?: string;
  fallback?: (retry: () => void) => ReactNode;
  onError?: (error: Error, info: ErrorInfo) => void;
  className?: string;
  onRetry?: () => void;
}
interface State { error: Error | null }
/** One failing hosted page/section must not crash the surrounding workspace. */
export class BsErrorBoundary extends Component<BsErrorBoundaryProps, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error): State { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { this.props.onError?.(error, info); }
  componentDidUpdate(previous: BsErrorBoundaryProps) {
    if (previous.scopeKey !== this.props.scopeKey && this.state.error) this.setState({ error: null });
  }
  retry = () => { this.props.onRetry?.(); this.setState({ error: null }); };
  render() {
    if (!this.state.error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(this.retry);
    return <div className={`bs-error-boundary${this.props.className ? ` ${this.props.className}` : ''}`} role="alert">
      <strong>{this.props.title ?? 'This section could not be displayed.'}</strong>
      <p>Other parts of the page remain available.</p>
      <button type="button" onClick={this.retry}>Retry</button>
    </div>;
  }
}
