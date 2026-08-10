// src/components/ErrorBoundary.jsx — tangkap error render, cegah white screen
import { Component } from "react";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("ErrorBoundary:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "1rem",
            background: "var(--bg-deep)",
            color: "#F7F6EF",
            padding: "2rem",
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: "1.6rem", fontWeight: 800, margin: 0 }}>Terjadi kesalahan</h1>
          <p style={{ color: "#8A8F80", margin: 0 }}>Maaf, halaman ini gagal dimuat.</p>
          <button
            onClick={() => {
              this.setState({ hasError: false });
              window.location.href = "/";
            }}
            style={{
              marginTop: "0.5rem",
              padding: "0.6rem 1.6rem",
              borderRadius: "999px",
              border: "1px solid rgba(124,139,111,0.5)",
              background: "rgba(124,139,111,0.2)",
              color: "#F7F6EF",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Kembali ke Beranda
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}