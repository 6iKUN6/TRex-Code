import React from "react";
import { Text, Box } from "ink";

interface ErrorBoundaryProps {
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  error: Error | null;
}

export class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  render(): React.ReactNode {
    if (this.state.error) {
      return (
        <Box flexDirection="column" padding={1}>
          <Text color="red" bold>
            An unexpected error occurred:
          </Text>
          <Text color="red">{this.state.error.message}</Text>
          <Text dimColor>{this.state.error.stack}</Text>
        </Box>
      );
    }

    return this.props.children;
  }
}
