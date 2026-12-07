import React from 'react';
import { ErrorScreen } from './ErrorScreen';
import { reportAppError } from '../../utils/apiError';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
  screenName?: string;
  onReset?: () => void;
  onReturnDashboard?: () => void;
}

interface AppErrorBoundaryState {
  hasError: boolean;
}

export class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): AppErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    reportAppError({ screen: this.props.screenName || 'AppRoot', category: 'CRASH' }, error);
  }

  handleRetry = () => {
    this.setState({ hasError: false });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorScreen
          status="CRASH"
          onRetry={this.handleRetry}
          onReturnDashboard={this.props.onReturnDashboard}
        />
      );
    }
    return this.props.children;
  }
}

export default AppErrorBoundary;
