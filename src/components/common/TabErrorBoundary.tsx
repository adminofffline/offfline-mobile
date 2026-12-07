import React from 'react';
import { ErrorState } from './DataStates';
import { reportAppError } from '../../utils/apiError';

interface TabErrorBoundaryProps {
  children: React.ReactNode;
  tabName?: string;
  onRetry?: () => void;
}

interface TabErrorBoundaryState {
  hasError: boolean;
}

export class TabErrorBoundary extends React.Component<TabErrorBoundaryProps, TabErrorBoundaryState> {
  constructor(props: TabErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): TabErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error) {
    reportAppError({ screen: this.props.tabName || 'DashboardTab', category: 'CRASH' }, error);
  }

  handleRetry = () => {
    this.setState({ hasError: false });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      return (
        <ErrorState
          title="Section Unavailable"
          message={`Unable to display ${this.props.tabName || 'this section'} right now. Other dashboard sections remain available.`}
          onRetry={this.handleRetry}
        />
      );
    }
    return this.props.children;
  }
}

export default TabErrorBoundary;
