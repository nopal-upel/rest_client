
import { useState, useEffect, Component } from "react";
import { motion } from "motion/react";
import { ArrowClockwise, Warning, Info } from "@phosphor-icons/react";

class ErrorBoundarySection extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    this.logError(error, errorInfo);
  }

  logError = async (error, errorInfo) => {
    try {
      await fetch("/api/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "error_boundary",
          message: error?.message || "Unknown error",
          stack: error?.stack || "",
          componentStack: errorInfo?.componentStack || "",
          section: this.props.sectionName || "unknown",
          timestamp: Date.now(),
        }),
        keepalive: true,
      }).catch(() => {});
    } catch { }
  };

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
    this.props.onRetry?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback(this.state.error, this.handleRetry);
      }
      return (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "3rem 2rem",
            background: "rgba(10,10,15,0.6)",
            border: "1px solid rgba(232,184,75,0.2)",
            borderRadius: "var(--radius-card)",
            backdropFilter: "blur(12px)",
            WebkitBackdropFilter: "blur(12px)",
            textAlign: "center",
            minHeight: this.props.minHeight || "200px",
          }}
        >
          <div
            style={{
              width: "64px",
              height: "64px",
              borderRadius: "50%",
              background: "rgba(248,113,113,0.15)",
              border: "1px solid rgba(248,113,113,0.3)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              marginBottom: "1rem",
            }}
          >
            <Warning weight="bold" size={28} color="#f87171" />
          </div>

          <h3 style={{ margin: "0 0 0.5rem", color: "#FAF7F0", fontSize: "1.1rem", fontWeight: 600 }}>
            {this.props.errorTitle || "Terjadi Kesalahan"}
          </h3>

          <p style={{ margin: "0 0 1.5rem", color: "#8f8b84", fontSize: "0.9rem", maxWidth: "360px" }}>
            {this.props.errorMessage || "Gagal memuat konten. Silakan coba lagi."}
          </p>

          <button
            onClick={this.handleRetry}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "8px",
              padding: "10px 20px",
              borderRadius: "var(--radius-btn)",
              border: "1px solid rgba(232,184,75,0.4)",
              background: "rgba(232,184,75,0.12)",
              color: "#f2d38a",
              fontSize: "0.85rem",
              fontWeight: 600,
              cursor: "pointer",
              transition: "all 0.2s ease",
            }}
            onMouseEnter={(e) => {
              e.target.style.background = "rgba(232,184,75,0.2)";
              e.target.style.borderColor = "#e8b84b";
            }}
            onMouseLeave={(e) => {
              e.target.style.background = "rgba(232,184,75,0.12)";
              e.target.style.borderColor = "rgba(232,184,75,0.4)";
            }}
          >
            <ArrowClockwise weight="bold" size={16} />
            Coba Lagi
          </button>

          {process.env.NODE_ENV === "development" && this.state.error && (
            <details style={{ marginTop: "1.5rem", textAlign: "left", maxWidth: "500px", width: "100%" }}>
              <summary style={{ color: "#6b7280", fontSize: "0.75rem", cursor: "pointer" }}>
                Detail Error (Development)
              </summary>
              <pre style={{ marginTop: "0.5rem", padding: "0.75rem", background: "rgba(0,0,0,0.3)", borderRadius: "8px", overflow: "auto", fontSize: "0.7rem", color: "#9ca3af" }}>
                {this.state.error.toString()}
                {this.state.errorInfo?.componentStack && `\n\n${this.state.errorInfo.componentStack}`}
              </pre>
            </details>
          )}
        </motion.div>
      );
    }

    return this.props.children;
  }
}

export default function withErrorBoundary(Component, sectionName, fallbackProps = {}) {
  return function WrappedComponent(props) {
    return (
      <ErrorBoundarySection sectionName={sectionName} {...fallbackProps}>
        <Component {...props} />
      </ErrorBoundarySection>
    );
  };
}

export { ErrorBoundarySection };