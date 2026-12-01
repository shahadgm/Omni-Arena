import React, { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, X } from 'lucide-react';

const TOAST_EVENT = 'omni-toast-push';

function emitToast(type, message, duration = 3400) {
  if (typeof window === 'undefined' || !message) return;
  window.dispatchEvent(
    new CustomEvent(TOAST_EVENT, {
      detail: {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type,
        message: String(message),
        duration
      }
    })
  );
}

export const toast = {
  success: (msg, duration) => emitToast('success', msg, duration),
  error: (msg, duration = 4500) => emitToast('error', msg, duration),
  warning: (msg, duration = 4000) => emitToast('warning', msg, duration),
  info: (msg, duration) => emitToast('info', msg, duration)
};

const ICON_MAP = {
  success: <CheckCircle2 size={18} color="var(--success)" />,
  error: <AlertCircle size={18} color="var(--danger)" />,
  warning: <AlertTriangle size={18} color="var(--warning)" />,
  info: <Info size={18} color="var(--primary-text)" />
};

export const ToastContainer = () => {
  const [items, setItems] = useState([]);

  useEffect(() => {
    const onPush = (e) => {
      const next = e.detail;
      if (!next) return;
      setItems((prev) => [...prev.slice(-3), next]);
      setTimeout(() => {
        setItems((prev) => prev.filter((item) => item.id !== next.id));
      }, next.duration || 3400);
    };
    window.addEventListener(TOAST_EVENT, onPush);
    return () => window.removeEventListener(TOAST_EVENT, onPush);
  }, []);

  if (items.length === 0) return null;

  return (
    <div className="toast-container" role="status" aria-live="polite" aria-atomic="false">
      {items.map((item) => (
        <div key={item.id} className={`toast-item toast-${item.type}`}>
          <span style={{ display: 'inline-flex', flexShrink: 0 }}>{ICON_MAP[item.type] || ICON_MAP.info}</span>
          <span style={{ flex: 1, lineHeight: 1.4 }}>{item.message}</span>
          <button
            type="button"
            onClick={() => setItems((prev) => prev.filter((t) => t.id !== item.id))}
            aria-label="Dismiss notification"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-tertiary)',
              cursor: 'pointer',
              padding: '0.15rem',
              display: 'inline-flex'
            }}
          >
            <X size={15} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;
