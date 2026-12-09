import { Component, type ErrorInfo, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  title?: string;
  description?: string;
  actionLabel?: string;
  resetKey?: string;
  onRetry?: () => void;
  global?: boolean;
}

interface State { hasError: boolean; }

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[Vorelio] Erro de renderização capturado", {
      message: error.message,
      stack: error.stack,
      componentStack: info.componentStack,
    });
  }

  componentDidUpdate(previous: Props) {
    if (this.state.hasError && previous.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  private retry = () => {
    if (this.props.onRetry) this.props.onRetry();
    else if (this.props.global) window.location.reload();
    else this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <section className={`render-error ${this.props.global ? "render-error--global" : ""}`} role="alert">
        <h2>{this.props.title ?? "Algo deu errado ao exibir esta conversa"}</h2>
        <p>{this.props.description ?? "Tente recarregar esta conversa. O restante do Vorelio continua disponível."}</p>
        <button type="button" onClick={this.retry}>{this.props.actionLabel ?? "Recarregar conversa"}</button>
      </section>
    );
  }
}
