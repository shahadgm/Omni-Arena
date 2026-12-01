import React, { useState, useEffect, useId } from 'react';
import Card from './Card';
import Button from './Button';
import { Trophy, Check, Share2, Clock, Target, Sparkles, X } from 'lucide-react';
import soundEngine from '../../utils/soundEffects';

const ShareCardModal = ({
  isOpen,
  onClose,
  gameTitle = "OmniArena Challenge",
  timeElapsed = 0,
  accuracy = 100,
  score = 100,
  extraStats = [],
  onContinue
}) => {
  const [copied, setCopied] = useState(false);
  const titleId = useId();

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKey = (e) => {
      if (e.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const minutes = Math.floor(timeElapsed / 60);
  const seconds = timeElapsed % 60;
  const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  let rank = 'Contender';
  let rankColor = 'var(--text-secondary)';
  if (accuracy >= 98 && timeElapsed < 300) {
    rank = 'Grandmaster';
    rankColor = 'var(--gold)';
  } else if (accuracy >= 90) {
    rank = 'Expert';
    rankColor = 'var(--disc-quiz)';
  } else if (accuracy >= 75) {
    rank = 'Challenger';
    rankColor = 'var(--disc-typing)';
  }

  const shareText = `🏆 Omni Arena Result\n🎮 ${gameTitle}\n⏱️ Time: ${timeFormatted} · 🎯 Accuracy: ${accuracy}% · ⭐ Score: ${score}\n🏅 Rank: ${rank}\nPlay live on https://omni-arena.vercel.app`;

  const handleCopy = async () => {
    soundEngine.playClick();
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareText);
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'var(--overlay-bg)',
        backdropFilter: 'blur(10px)',
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1.25rem',
        animation: 'fadeIn 0.2s ease-out'
      }}
    >
      <Card
        onClick={(e) => e.stopPropagation()}
        style={{
          maxWidth: '480px',
          width: '100%',
          padding: '2.25rem 1.75rem',
          borderRadius: '20px',
          border: '1px solid var(--border)',
          background: 'var(--surface)',
          boxShadow: 'var(--shadow-lg)',
          textAlign: 'center',
          position: 'relative',
          maxHeight: '92vh',
          overflowY: 'auto'
        }}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close victory summary"
          className="modal-close-btn"
        >
          <X size={18} />
        </button>

        {/* Victory Icon Badge */}
        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '64px',
            height: '64px',
            borderRadius: '18px',
            background: 'var(--primary-glow)',
            border: '1.5px solid var(--primary)',
            color: 'var(--primary)',
            margin: '0 auto 0.25rem',
            boxShadow: '0 8px 24px var(--primary-glow)'
          }}
        >
          <Trophy size={32} />
        </div>

        <div>
          <h2 id={titleId} style={{ fontSize: '1.6rem', fontWeight: '800', margin: '0 0 0.25rem 0', color: 'var(--text-primary)', fontFamily: 'var(--font-display)' }}>
            Victory Achieved!
          </h2>
          <div style={{ fontSize: '0.95rem', color: 'var(--text-secondary)' }}>
            {gameTitle}
          </div>
        </div>

        {/* Rank Badge */}
        <div>
          <span
            style={{
              display: 'inline-block',
              padding: '0.35rem 1rem',
              borderRadius: '20px',
              background: 'var(--surface-2)',
              border: `1px solid ${rankColor}`,
              color: rankColor,
              fontWeight: '700',
              fontSize: '0.85rem',
              letterSpacing: '0.06em',
              textTransform: 'uppercase'
            }}
          >
            ★ {rank} Rank
          </span>
        </div>

        {/* Stats Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '0.75rem'
          }}
        >
          <div style={{ background: 'var(--surface-2)', padding: '0.85rem 0.5rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem', marginBottom: '0.25rem' }}>
              <Clock size={12} /> Time
            </div>
            <div className="font-mono-numbers" style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--text-primary)' }}>
              {timeFormatted}
            </div>
          </div>

          <div style={{ background: 'var(--surface-2)', padding: '0.85rem 0.5rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem', marginBottom: '0.25rem' }}>
              <Target size={12} /> Accuracy
            </div>
            <div className="font-mono-numbers" style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--success)' }}>
              {accuracy}%
            </div>
          </div>

          <div style={{ background: 'var(--surface-2)', padding: '0.85rem 0.5rem', borderRadius: '12px', border: '1px solid var(--border)' }}>
            <div style={{ fontSize: '0.75rem', color: 'var(--text-tertiary)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.25rem', marginBottom: '0.25rem' }}>
              <Sparkles size={12} /> Points
            </div>
            <div className="font-mono-numbers" style={{ fontSize: '1.2rem', fontWeight: '800', color: 'var(--primary-text)' }}>
              {score}
            </div>
          </div>
        </div>

        {extraStats && extraStats.length > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'center' }}>
            {extraStats.map((item, idx) => (
              <div key={idx} style={{ background: 'var(--surface-2)', padding: '0.4rem 0.75rem', borderRadius: '8px', border: '1px solid var(--border)', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                <strong style={{ color: 'var(--text-primary)' }}>{item.label}:</strong> {item.value}
              </div>
            ))}
          </div>
        )}

        {/* Buttons */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <Button
            type="button"
            variant="primary"
            onClick={handleCopy}
            style={{
              padding: '0.85rem 1rem',
              fontWeight: '700',
              background: copied ? 'var(--success)' : undefined
            }}
          >
            {copied ? <Check size={18} /> : <Share2 size={18} />}
            {copied ? 'Share Card Copied!' : 'Copy Results Share Card'}
          </Button>

          <Button
            type="button"
            variant="secondary"
            onClick={onContinue || onClose}
            style={{ padding: '0.75rem 1rem' }}
          >
            Continue to Leaderboard
          </Button>
        </div>
      </Card>
    </div>
  );
};

export default ShareCardModal;
