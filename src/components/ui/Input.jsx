import React, { forwardRef, useId } from 'react';

const Input = forwardRef(
  ({ label, hint, error, id, className = '', style: externalStyle = {}, required, ...props }, ref) => {
    const generatedId = useId();
    const inputId = id || `input-${generatedId}`;
    const errorId = error ? `error-${inputId}` : undefined;
    const hintId = hint && !error ? `hint-${inputId}` : undefined;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', width: '100%' }} className={className}>
        {label && (
          <label
            htmlFor={inputId}
            style={{ fontSize: '0.875rem', fontWeight: '600', color: 'var(--text-secondary)' }}
          >
            {label}
            {required && <span style={{ color: 'var(--danger)', marginLeft: '0.2rem' }} aria-hidden="true">*</span>}
          </label>
        )}
        <input
          id={inputId}
          ref={ref}
          className={`input-ui ${error ? 'has-error' : ''}`.trim()}
          style={externalStyle}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId || hintId}
          {...props}
        />
        {error && (
          <span id={errorId} role="alert" style={{ fontSize: '0.78rem', color: 'var(--danger)', marginTop: '0.1rem' }}>
            {error}
          </span>
        )}
        {!error && hint && (
          <span id={hintId} style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            {hint}
          </span>
        )}
      </div>
    );
  }
);

Input.displayName = 'Input';

export default Input;
