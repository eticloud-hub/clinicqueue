import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
  componentStack: string | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      error: null,
      componentStack: null,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Uncaught application error:', error, errorInfo);
    this.setState({
      componentStack: errorInfo.componentStack ?? null,
    });
  }

  override render(): ReactNode {
    const { error, componentStack } = this.state;

    if (!error) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-surface text-ink p-4 sm:p-8 flex items-center justify-center">
        <div
          role="alert"
          className="w-full max-w-2xl rounded-3xl bg-white p-6 shadow-card border border-rose-200 space-y-4"
        >
          <div className="space-y-1">
            <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
              Runtime Error
            </p>
            <h1 className="text-xl font-bold text-ink">
              Something went wrong while rendering ClinicQueue
            </h1>
            <p className="text-sm font-semibold text-rose-700 break-words">
              {error.message || 'Unknown error'}
            </p>
          </div>

          {(error.stack || componentStack) && (
            <div className="space-y-2">
              {error.stack && (
                <div>
                  <p className="text-xs font-semibold text-muted mb-1">
                    Stack Trace
                  </p>
                  <pre className="overflow-x-auto rounded-2xl bg-slate-950 text-slate-100 p-3.5 text-xs leading-relaxed">
                    {error.stack}
                  </pre>
                </div>
              )}

              {componentStack && (
                <div>
                  <p className="text-xs font-semibold text-muted mb-1">
                    Component Stack
                  </p>
                  <pre className="overflow-x-auto rounded-2xl bg-slate-900 text-slate-200 p-3.5 text-xs leading-relaxed">
                    {componentStack}
                  </pre>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] rounded-xl bg-primary hover:bg-primary-hover px-5 text-sm font-semibold text-white transition-colors cursor-pointer"
          >
            Reload Application
          </button>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
