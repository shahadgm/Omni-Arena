import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const PageHeader = ({ backTo, backLabel = 'Back', eyebrow, title, subtitle, actions }) => (
  <header style={{ marginBottom: '2rem', width: '100%' }}>
    {backTo && (
      <Link
        to={backTo}
        style={{
          color: 'var(--text-secondary)',
          textDecoration: 'none',
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.4rem',
          fontSize: '0.875rem',
          fontWeight: '600',
          marginBottom: '0.85rem'
        }}
      >
        <ArrowLeft size={16} /> {backLabel}
      </Link>
    )}
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1.25rem' }}>
      <div style={{ flex: '1 1 320px' }}>
        {eyebrow && <div className="eyebrow-pill" style={{ marginBottom: '0.6rem' }}>{eyebrow}</div>}
        <h1 className="page-title">{title}</h1>
        {subtitle && (
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginTop: '0.45rem', marginBottom: 0, lineHeight: 1.55, maxWidth: '680px' }}>
            {subtitle}
          </p>
        )}
      </div>
      {actions && <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', alignItems: 'center' }}>{actions}</div>}
    </div>
  </header>
);

export default PageHeader;
