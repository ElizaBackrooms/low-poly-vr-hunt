import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Unexpected rendering failure in 3D hunting viewport.',
    };
  }

  componentDidCatch(_error: Error): void {
    // Handled cleanly via fallback UI without crashing host frame
  }

  private handleReset = (): void => {
    this.setState({ hasError: false, message: '' });
  };

  render(): React.ReactNode {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#0F1412] p-6 text-[#F4EFE6]">
          <div className="max-w-md rounded-xl border border-[#F4EFE6]/16 bg-[#151D1A] p-6 text-center shadow-2xl">
            <h1 className="font-display text-2xl font-bold tracking-wide">Timberline VR Interrupted</h1>
            <p className="mt-2 text-sm text-[#9CA8A1]">{this.state.message}</p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={this.handleReset}
                className="rounded-lg bg-[#D97706] px-4 py-2 text-sm font-semibold text-[#0F1412] transition-opacity hover:opacity-90 cursor-pointer"
              >
                Recover Session
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="rounded-lg border border-[#F4EFE6]/16 px-4 py-2 text-sm font-medium text-[#F4EFE6] transition-colors hover:bg-[#F4EFE6]/10 cursor-pointer"
              >
                Reload App
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
