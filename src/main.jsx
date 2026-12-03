import React, { Component } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './styles.css'

class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error) {
    console.error('SIPAKAT render error:', error)
  }

  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24, boxSizing: 'border-box', background: '#f5f7f6', fontFamily: 'Arial, sans-serif' }}>
          <section style={{ width: 'min(100%, 520px)', background: '#fff', border: '1px solid #e3ebe5', borderRadius: 16, padding: 28, boxSizing: 'border-box' }}>
            <div style={{ color: '#1b7055', fontWeight: 800, letterSpacing: 2 }}>SIPAKAT</div>
            <h2 style={{ color: '#263b32' }}>Aplikasi mengalami kendala</h2>
            <p style={{ color: '#718078', lineHeight: 1.6 }}>Aplikasi berhasil dibuka, tetapi salah satu bagian mengalami kesalahan. Rincian teknis sudah ditampilkan agar dapat diperbaiki.</p>
            <pre style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', background: '#fff4f2', color: '#9d4037', padding: 12, borderRadius: 8, fontSize: 12 }}>{String(this.state.error?.stack || this.state.error?.message || this.state.error)}</pre>
            <button onClick={() => window.location.reload()} style={{ border: 0, borderRadius: 8, padding: '11px 16px', background: '#1b7055', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Muat ulang aplikasi</button>
          </section>
        </main>
      )
    }
    return this.props.children
  }
}

const rootElement = document.getElementById('root')
if (!rootElement) {
  document.body.textContent = 'SIPAKAT: elemen aplikasi tidak ditemukan.'
} else {
  createRoot(rootElement).render(
    <AppErrorBoundary>
      <React.StrictMode>
        <App />
      </React.StrictMode>
    </AppErrorBoundary>
  )
}
