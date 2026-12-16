'use client';
import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
  resetKey?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  traceId: string;
}

/** DSN-038: Ranh giới lỗi bao quanh vùng nội dung, tránh một component lỗi làm trắng cả trang. */
export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, traceId: '' };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return {
      hasError: true,
      traceId: `UI-${Date.now().toString(36).toUpperCase()}`,
    };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Không lộ vết ngăn xếp ra giao diện; lỗi vẫn hiển thị trong console khi phát triển.
  }

  override componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, traceId: '' });
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, traceId: '' });
  };

  override render(): ReactNode {
    if (this.state.hasError) {
      return (
        <section className="panel" role="alert">
          <h2 className="h-panel">Không hiển thị được vùng nội dung này</h2>
          <p className="muted">
            Một thành phần trên trang gặp sự cố. Thanh điều hướng vẫn hoạt động bình thường; bạn có
            thể thử tải lại vùng này.
          </p>
          <p className="small muted">
            Mã theo dõi: <code className="mono">{this.state.traceId}</code>
          </p>
          <button type="button" className="btn btn-primary" onClick={this.handleReset}>
            Thử lại
          </button>
        </section>
      );
    }
    return this.props.children;
  }
}
