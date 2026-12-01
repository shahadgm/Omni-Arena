import React from 'react';
import Card from './Card';

export const SkeletonBlock = ({ width = '100%', height = '16px', style = {} }) => (
  <div className="skeleton" style={{ width, height, ...style }} aria-hidden="true" />
);

export const SkeletonCardGrid = ({ count = 3, minWidth = '280px' }) => (
  <div
    style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${minWidth}, 1fr))`, gap: '1.15rem', width: '100%' }}
    aria-busy="true"
    aria-label="Loading content"
  >
    {Array.from({ length: count }).map((_, idx) => (
      <Card key={idx} padding="1.35rem" style={{ gap: '0.85rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <SkeletonBlock width="84px" height="22px" />
          <SkeletonBlock width="64px" height="20px" />
        </div>
        <SkeletonBlock width="78%" height="22px" />
        <SkeletonBlock width="92%" height="14px" />
        <SkeletonBlock width="60%" height="14px" />
        <SkeletonBlock width="100%" height="38px" style={{ marginTop: '0.35rem' }} />
      </Card>
    ))}
  </div>
);

export const SkeletonRows = ({ count = 5 }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', padding: '1.25rem' }} aria-busy="true">
    {Array.from({ length: count }).map((_, idx) => (
      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <SkeletonBlock width="38px" height="38px" style={{ borderRadius: '10px', flexShrink: 0 }} />
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
          <SkeletonBlock width={`${45 + ((idx * 17) % 35)}%`} height="15px" />
          <SkeletonBlock width="30%" height="12px" />
        </div>
        <SkeletonBlock width="76px" height="28px" />
      </div>
    ))}
  </div>
);
