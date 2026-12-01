import React from 'react';
import Card from './Card';

const EmptyState = ({ icon, title, description, actions, padding = '2.75rem 1.5rem' }) => (
  <Card padding={padding} style={{ textAlign: 'center', alignItems: 'center', gap: '0.85rem' }}>
    {icon && (
      <div
        style={{
          width: '54px',
          height: '54px',
          borderRadius: '14px',
          background: 'var(--surface-2)',
          border: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-tertiary)'
        }}
      >
        {icon}
      </div>
    )}
    <h3 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0, color: 'var(--text-primary)' }}>{title}</h3>
    {description && (
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', maxWidth: '460px', margin: 0, lineHeight: 1.55 }}>
        {description}
      </p>
    )}
    {actions && (
      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap', marginTop: '0.5rem' }}>
        {actions}
      </div>
    )}
  </Card>
);

export default EmptyState;
