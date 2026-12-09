import React from 'react';
import { AlertCircle, RefreshCw, Trash2 } from 'lucide-react';

export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('OmniArena ErrorBoundary caught an unhandled error:', error, errorInfo);
    // Clear active arena lockouts on unhandled render crash so a broken screen does not auto-submit an abandoned 0 score
    try {
      if (typeof window !== 'undefined' && window.location?.pathname?.startsWith('/arena/')) {
        Object.keys(localStorage).forEach((k) => {
          if (k.startsWith('started_')) localStorage.removeItem(k);
        });
      }
    } catch (_e) {
      // Storage unavailable
    }
    this.setState({ errorInfo });
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    try {
      const savedTheme = localStorage.getItem('omni-theme');
      localStorage.clear();
      if (savedTheme) localStorage.setItem('omni-theme', savedTheme);
      sessionStorage.clear();
    } catch (_e) {
      // Storage unavailable
    }
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || String(this.state.error || 'Unknown application error');

      return (
        <div style={{
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '2rem 1.5rem',
          background: 'var(--bg, #090912)',
          color: 'var(--text, #F8FAFC)',
          fontFamily: 'var(--font-main, system-ui, sans-serif)',
          boxSizing: 'border-box'
        }}>
          <div style={{
            maxWidth: '540px',
            width: '100%',
            background: 'var(--surface, #12121E)',
            border: '1px solid var(--border, #28283D)',
            borderRadius: '16px',
            padding: '2.5rem 2rem',
            textAlign: 'center',
            boxShadow: 'var(--shadow-md, 0 12px 36px rgba(0, 0, 0, 0.45))'
          }}>
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '50%',
              background: 'var(--danger-bg, rgba(244, 63, 94, 0.14))',
              border: '1px solid var(--danger-border, rgba(244, 63, 94, 0.35))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 1.25rem',
              color: 'var(--danger, #F43F5E)'
            }}>
              <AlertCircle size={28} />
            </div>

            <h1 style={{ fontSize: '1.4rem', fontWeight: '700', marginBottom: '0.6rem', color: 'var(--text, #F8FAFC)' }}>
              Application Render Error
            </h1>

            <p style={{ color: 'var(--text-2, #94A3B8)', fontSize: '0.9rem', lineHeight: '1.5', marginBottom: '1.25rem' }}>
              Omni Arena encountered an unexpected issue while loading this view. You can reload the page or reset stored session state to recover.
            </p>

            <div
              tabIndex={0}
              aria-label="Error details"
              style={{
                background: 'var(--surface-2, #1A1A2B)',
                border: '1px solid var(--border, #28283D)',
                borderRadius: '8px',
                padding: '0.85rem 1rem',
                fontSize: '0.8rem',
                color: 'var(--danger, #F43F5E)',
                textAlign: 'left',
                fontFamily: 'var(--font-mono, monospace)',
                marginBottom: '1.5rem',
                wordBreak: 'break-word',
                maxHeight: '140px',
                overflowY: 'auto'
              }}
            >
              {errorMsg}
            </div>

            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={this.handleReload}
                className="btn-ui btn-ui-primary"
              >
                <RefreshCw size={15} /> Reload Page
              </button>

              <button
                type="button"
                onClick={this.handleReset}
                className="btn-ui btn-ui-secondary"
              >
                <Trash2 size={15} /> Clear Session &amp; Reset
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
