import React, { useEffect, useId, useRef } from 'react';
import Card from './Card';
import Button from './Button';
import { X, AlertCircle } from 'lucide-react';

export const Modal = ({
  isOpen,
  onClose,
  title,
  description,
  children,
  maxWidth = '500px',
  showCloseButton = true,
  icon = null,
  className = '',
  ariaLabelledBy
}) => {
  const generatedTitleId = useId();
  const titleId = ariaLabelledBy || (title ? `modal-title-${generatedTitleId}` : undefined);
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;

    const previousFocused = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    // Move initial focus inside dialog if focus isn't already inside it
    const focusTimer = setTimeout(() => {
      const root = dialogRef.current;
      if (!root) return;
      if (!root.contains(document.activeElement)) {
        const focusable = root.querySelectorAll(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length > 0) {
          focusable[0].focus();
        } else {
          root.focus();
        }
      }
    }, 10);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocused && typeof previousFocused.focus === 'function') {
        previousFocused.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'var(--overlay-bg)',
        backdropFilter: 'blur(8px)',
        zIndex: 9999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
        animation: 'fadeIn 0.15s ease-out'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <Card
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        className={`glass-panel ${className}`.trim()}
        style={{
          maxWidth,
          width: '100%',
          maxHeight: '90vh',
          overflowY: 'auto',
          padding: '2rem 1.75rem',
          borderRadius: '16px',
          border: '1px solid var(--border)',
          boxShadow: 'var(--shadow-lg)',
          background: 'var(--surface)',
          position: 'relative'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {showCloseButton && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="modal-close-btn"
          >
            <X size={18} />
          </button>
        )}

        {(title || icon) && (
          <div style={{ marginBottom: description ? '0.5rem' : '1.25rem', textAlign: 'center' }}>
            {icon && (
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '52px',
                  height: '52px',
                  borderRadius: '14px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  color: 'var(--primary)',
                  marginBottom: '1rem',
                  boxShadow: '0 4px 12px var(--primary-glow)'
                }}
              >
                {icon}
              </div>
            )}
            {title && (
              <h2
                id={titleId}
                style={{
                  fontSize: '1.35rem',
                  fontWeight: '700',
                  color: 'var(--text-primary)',
                  margin: 0,
                  fontFamily: 'var(--font-display)'
                }}
              >
                {title}
              </h2>
            )}
          </div>
        )}

        {description && (
          <p
            style={{
              fontSize: '0.925rem',
              color: 'var(--text-secondary)',
              textAlign: 'center',
              marginBottom: '1.5rem',
              lineHeight: 1.55
            }}
          >
            {description}
          </p>
        )}

        {children}
      </Card>
    </div>
  );
};

export const ConfirmModal = ({
  isOpen,
  onClose,
  onConfirm,
  title = "Are you sure?",
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "primary", // 'primary' | 'danger' | 'warning'
  icon = null,
  loading = false,
  maxWidth = '460px'
}) => {
  const confirmTitleId = useId();

  const getVariantStyles = () => {
    if (variant === 'danger') {
      return {
        iconBg: 'var(--danger-bg)',
        iconBorder: 'var(--danger-border)',
        iconColor: 'var(--danger)',
        buttonVariant: 'danger'
      };
    }
    if (variant === 'warning') {
      return {
        iconBg: 'var(--warning-bg)',
        iconBorder: 'var(--warning-border)',
        iconColor: 'var(--warning)',
        buttonVariant: 'primary'
      };
    }
    return {
      iconBg: 'var(--primary-glow)',
      iconBorder: 'var(--primary)',
      iconColor: 'var(--primary)',
      buttonVariant: 'primary'
    };
  };

  const vStyles = getVariantStyles();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth={maxWidth}
      showCloseButton={!loading}
      ariaLabelledBy={confirmTitleId}
    >
      <div style={{ textAlign: 'center' }}>
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '54px',
            height: '54px',
            borderRadius: '14px',
            background: vStyles.iconBg,
            border: `1px solid ${vStyles.iconBorder}`,
            color: vStyles.iconColor,
            marginBottom: '1.25rem'
          }}
        >
          {icon || <AlertCircle size={28} />}
        </div>

        <h2
          id={confirmTitleId}
          style={{
            fontSize: '1.35rem',
            fontWeight: '700',
            color: 'var(--text-primary)',
            marginBottom: '0.65rem',
            fontFamily: 'var(--font-display)'
          }}
        >
          {title}
        </h2>

        {message && (
          <p
            style={{
              fontSize: '0.925rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.55,
              marginBottom: '1.75rem'
            }}
          >
            {message}
          </p>
        )}

        <div style={{ display: 'flex', gap: '0.75rem', justifyContent: cancelText ? 'stretch' : 'center', flexWrap: 'wrap' }}>
          {cancelText && (
            <Button
              type="button"
              variant="secondary"
              onClick={onClose}
              disabled={loading}
              style={{ flex: 1, padding: '0.75rem 1rem' }}
            >
              {cancelText}
            </Button>
          )}
          <Button
            type="button"
            variant={vStyles.buttonVariant}
            onClick={onConfirm}
            disabled={loading}
            style={{ flex: cancelText ? 1 : '0 1 200px', padding: '0.75rem 1rem', fontWeight: '700' }}
          >
            {loading ? 'Processing...' : confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

export const AlertModal = ({
  isOpen,
  onClose,
  title = "Notice",
  message,
  buttonText = "Understood",
  variant = "primary",
  icon = null
}) => (
  <ConfirmModal
    isOpen={isOpen}
    onClose={onClose}
    onConfirm={onClose}
    title={title}
    message={message}
    confirmText={buttonText}
    cancelText={null}
    variant={variant}
    icon={icon}
  />
);

export default Modal;
