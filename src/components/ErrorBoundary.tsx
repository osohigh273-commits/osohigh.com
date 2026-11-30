import React from 'react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    let message = 'Something went wrong loading this view.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        message = parsed.error.includes('permission')
          ? 'You do not have permission to access this content.'
          : parsed.error;
      }
    } catch {
      if (error?.message) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#07060B] text-[#F7F4FB] flex items-center justify-center p-6">
          <div className="max-w-md w-full border border-[#2A223B] bg-[#110E19] rounded-2xl p-8 space-y-4">
            <h1 className="font-display text-xl font-semibold tracking-tight">osohigh</h1>
            <p className="text-sm text-[#B8AECB] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 text-sm font-semibold bg-[#FF38B8] text-[#07060B] rounded-lg hover:bg-[#FF57C4] transition-colors"
            >
              Reload Page
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
