import React, { useState, useEffect, useRef } from 'react';
import soundEngine from '../../utils/soundEffects';

const MatchCountdown = ({ title = "Get Ready", subtitle = "Position your hands", onReady }) => {
  const [step, setStep] = useState(3); // 3, 2, 1, 0 (START)
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    onReadyRef.current = onReady;
  }, [onReady]);

  useEffect(() => {
    soundEngine.playCountdownTick();

    const timer1 = setTimeout(() => {
      setStep(2);
      soundEngine.playCountdownTick();
    }, 800);

    const timer2 = setTimeout(() => {
      setStep(1);
      soundEngine.playCountdownTick();
    }, 1600);

    const timer3 = setTimeout(() => {
      setStep(0);
      soundEngine.playCountdownGo();
    }, 2400);

    const timer4 = setTimeout(() => {
      if (onReadyRef.current) onReadyRef.current();
    }, 3000);

    const triggerSkip = () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
      soundEngine.playCountdownGo();
      if (onReadyRef.current) onReadyRef.current();
    };

    const handleKey = (e) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        triggerSkip();
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
      clearTimeout(timer4);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  const handleSkipClick = () => {
    soundEngine.playCountdownGo();
    if (onReadyRef.current) onReadyRef.current();
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={`${title}: ${step === 0 ? 'Start' : step}`}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(9, 9, 18, 0.9)',
        backdropFilter: 'blur(12px)',
        zIndex: 99999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#F8FAFC',
        padding: '1.5rem',
        textAlign: 'center',
        userSelect: 'none',
        animation: 'fadeIn 0.2s ease-out'
      }}
    >
      <style>{`
        @keyframes omniCountPulse {
          0% { transform: scale(0.4); opacity: 0; }
          40% { transform: scale(1.15); opacity: 1; }
          60% { transform: scale(1.0); opacity: 1; }
          100% { transform: scale(0.95); opacity: 0.9; }
        }
      `}</style>

      <div style={{ fontSize: '1rem', letterSpacing: '0.2em', textTransform: 'uppercase', color: '#CBD5E1', marginBottom: '0.75rem', fontWeight: '700' }}>
        {title}
      </div>

      <div
        key={`count-${step}`}
        style={{
          fontSize: step === 0 ? 'clamp(3rem, 9vw, 5.5rem)' : 'clamp(5rem, 15vw, 9rem)',
          fontWeight: '800',
          fontFamily: 'var(--font-display)',
          lineHeight: 1,
          background: step === 0 ? 'linear-gradient(135deg, #34D399, #22D3EE)' : 'linear-gradient(135deg, #A5B4FC, #6366F1)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          filter: 'drop-shadow(0 0 28px rgba(99, 102, 241, 0.35))',
          animation: 'omniCountPulse 0.75s cubic-bezier(0.2, 0.9, 0.3, 1) forwards'
        }}
      >
        {step === 0 ? 'START!' : step}
      </div>

      <div style={{ fontSize: '0.95rem', color: '#CBD5E1', marginTop: '2rem', display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'center' }}>
        <span>{subtitle}</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={handleSkipClick}
          style={{
            background: 'rgba(99, 102, 241, 0.2)',
            border: '1px solid rgba(165, 180, 252, 0.4)',
            borderRadius: '6px',
            color: '#E0E7FF',
            fontSize: '0.85rem',
            fontWeight: '600',
            padding: '0.25rem 0.65rem',
            cursor: 'pointer'
          }}
        >
          Skip Countdown (Space)
        </button>
      </div>
    </div>
  );
};

export default MatchCountdown;
