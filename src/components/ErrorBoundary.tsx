import { Component, type ReactNode } from "react";
import { Card } from "~/ui/Card";
import { Button } from "~/ui/Button";

interface ErrorBoundaryProps {
  readonly children: ReactNode;
  readonly fallbackMessage?: string;
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly error: Error | null;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 40,
            minHeight: 300,
          }}
        >
          <Card style={{ maxWidth: 480, textAlign: "center", padding: 32 }}>
            <div
              style={{
                fontSize: 11,
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.12em",
                color: "var(--muted)",
                marginBottom: 12,
              }}
            >
              Something went wrong
            </div>
            <h3
              style={{
                margin: "0 0 8px",
                fontSize: 20,
                fontWeight: 700,
              }}
            >
              {this.props.fallbackMessage ?? "This page encountered an error"}
            </h3>
            <p
              style={{
                color: "var(--muted)",
                fontSize: 13,
                lineHeight: 1.5,
                margin: "0 0 20px",
              }}
            >
              {this.state.error?.message ?? "An unexpected error occurred."}
            </p>
            <Button variant="primary" onClick={this.handleRetry}>
              Try again
            </Button>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
