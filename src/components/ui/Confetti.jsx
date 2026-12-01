import React, { useMemo, useEffect } from 'react';

/**
 * Lightweight, zero-dependency confetti explosion component using CSS particles
 */
const Confetti = ({ count = 65, duration = 3500, onComplete }) => {
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const particles = useMemo(() => {
    if (prefersReducedMotion) return [];
    const colors = ['#6366f1', '#a855f7', '#ec4899', '#10b981', '#f59e0b', '#3b82f6', '#14b8a6'];
    const pseudo = (seed) => {
      const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
      return x - Math.floor(x);
    };
    return Array.from({ length: count }, (_, i) => {
      const angle = (pseudo(i * 7 + 1) * 360) * (Math.PI / 180);
      const velocity = 180 + pseudo(i * 7 + 2) * 380;
      return {
        id: i,
        x: Math.cos(angle) * velocity,
        y: Math.sin(angle) * velocity + 120,
        rotate: pseudo(i * 7 + 3) * 720 - 360,
        scale: 0.6 + pseudo(i * 7 + 4) * 0.8,
        color: colors[Math.floor(pseudo(i * 7 + 5) * colors.length)],
        shape: pseudo(i * 7 + 6) > 0.4 ? 'rect' : 'circle',
        duration: 1.8 + pseudo(i * 7 + 7) * 1.4,
        delay: pseudo(i * 7 + 8) * 0.2
      };
    });
  }, [count, prefersReducedMotion]);

  useEffect(() => {
    if (!onComplete) return undefined;
    const timer = setTimeout(() => {
      onComplete();
    }, prefersReducedMotion ? 100 : duration);
    return () => clearTimeout(timer);
  }, [duration, onComplete, prefersReducedMotion]);

  if (prefersReducedMotion || particles.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: 'fixed',
        top: '40%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: 0,
        height: 0,
        pointerEvents: 'none',
        zIndex: 999999
      }}
    >
      <style>{`
        @keyframes omniConfettiFly {
          0% {
            opacity: 1;
            transform: translate(0, 0) rotate(0deg) scale(0);
          }
          15% {
            opacity: 1;
            transform: translate(calc(var(--tx) * 0.35), calc(var(--ty) * 0.35)) rotate(calc(var(--rot) * 0.2)) scale(var(--s));
          }
          100% {
            opacity: 0;
            transform: translate(var(--tx), calc(var(--ty) + 400px)) rotate(var(--rot)) scale(calc(var(--s) * 0.7));
          }
        }
      `}</style>
      {particles.map(p => (
        <div
          key={p.id}
          style={{
            position: 'absolute',
            width: p.shape === 'rect' ? '12px' : '9px',
            height: p.shape === 'rect' ? '7px' : '9px',
            borderRadius: p.shape === 'circle' ? '50%' : '2px',
            backgroundColor: p.color,
            boxShadow: `0 0 6px ${p.color}`,
            '--tx': `${p.x}px`,
            '--ty': `${p.y}px`,
            '--rot': `${p.rotate}deg`,
            '--s': p.scale,
            animation: `omniConfettiFly ${p.duration}s cubic-bezier(0.25, 1, 0.5, 1) ${p.delay}s forwards`
          }}
        />
      ))}
    </div>
  );
};

export default Confetti;
