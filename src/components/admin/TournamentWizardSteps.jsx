import React, { useState } from 'react';
import Button from '../ui/Button';
import Card from '../ui/Card';
import {
  Check, AlertCircle, Keyboard, HelpCircle, Globe, FileText, Puzzle,
  Calendar, Clock, Lock, Eye, EyeOff, Users, Edit2, Sparkles, ShieldCheck,
  Shield, Crown
} from 'lucide-react';

export const TOURNAMENT_STEPS = [
  { id: 'basic', shortTitle: 'Basic Info', title: 'Basic Information' },
  { id: 'config', shortTitle: 'Config', title: 'Competition Setup' },
  { id: 'schedule', shortTitle: 'Schedule', title: 'Schedule & Timing' },
  { id: 'access', shortTitle: 'Access', title: 'Access & Visibility' },
  { id: 'review', shortTitle: 'Review', title: 'Review & Publish' }
];

export const FORMAT_OPTIONS = [
  {
    id: 'typing',
    label: 'Speed Typing',
    desc: 'Timed accuracy & WPM race in English, Arabic, Urdu, or custom passages.',
    icon: Keyboard,
    color: 'var(--disc-typing)',
    badgeClass: 'badge-disc badge-disc-typing'
  },
  {
    id: 'quiz',
    label: 'Live Quiz',
    desc: 'Multi-section MCQ & text questions with per-question timers and points.',
    icon: HelpCircle,
    color: 'var(--disc-quiz)',
    badgeClass: 'badge-disc badge-disc-quiz'
  },
  {
    id: 'map',
    label: 'Geography Map',
    desc: 'Interactive pin-drop or place-naming rounds across calibrated coordinates.',
    icon: Globe,
    color: 'var(--disc-map)',
    badgeClass: 'badge-disc badge-disc-map'
  },
  {
    id: 'crossword',
    label: 'Crossword Puzzle',
    desc: 'Auto-generated intersecting word grid built from word-and-clue pairs.',
    icon: FileText,
    color: 'var(--disc-crossword)',
    badgeClass: 'badge-disc badge-disc-crossword'
  },
  {
    id: 'logic-puzzle',
    label: 'Logic & Multi-Puzzle',
    desc: 'Single or sequential Nonogram, Shikaku, and Sudoku deduction challenges.',
    icon: Puzzle,
    color: 'var(--disc-puzzle)',
    badgeClass: 'badge-disc badge-disc-puzzle'
  },
  {
    id: 'pathlock',
    label: 'PATHLOCK (2P Strategy)',
    desc: '9×9 tactical barricade duel: reach the opposite edge first with BFS path validation.',
    icon: Shield,
    color: 'var(--disc-strategy)',
    badgeClass: 'badge-disc badge-disc-strategy'
  },
  {
    id: 'crownlock',
    label: 'CROWNLOCK (4P Strategy)',
    desc: '11×11 four-player race from edge centers to the central Crown with shared path checks.',
    icon: Crown,
    color: 'var(--gold)',
    badgeClass: 'badge-disc badge-disc-strategy'
  }
];

export const getLocalTimezoneLabel = () => {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time';
    const offsetMinutes = -new Date().getTimezoneOffset();
    const sign = offsetMinutes >= 0 ? '+' : '-';
    const absH = String(Math.floor(Math.abs(offsetMinutes) / 60)).padStart(2, '0');
    const absM = String(Math.abs(offsetMinutes) % 60).padStart(2, '0');
    return `${tz} (UTC${sign}${absH}:${absM})`;
  } catch {
    return 'Browser Local Time';
  }
};

export const formatWindowDuration = (startStr, endStr) => {
  if (!startStr || !endStr) return null;
  const start = new Date(startStr);
  const end = new Date(endStr);
  const diffMs = end.getTime() - start.getTime();
  if (isNaN(diffMs) || diffMs <= 0) return null;
  const totalMins = Math.round(diffMs / 60000);
  const days = Math.floor(totalMins / (60 * 24));
  const hours = Math.floor((totalMins % (60 * 24)) / 60);
  const mins = totalMins % 60;
  const parts = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (mins > 0 || parts.length === 0) parts.push(`${mins}m`);
  return parts.join(' ');
};

export const TournamentStepper = ({
  steps = TOURNAMENT_STEPS,
  currentStep,
  maxUnlockedStep,
  isEditMode,
  stepErrors = {},
  onStepSelect
}) => (
  <nav aria-label="Tournament builder progress" className="wizard-stepper">
    {steps.map((step, idx) => {
      const isActive = idx === currentStep;
      const hasError = Boolean(stepErrors[idx]);
      const isCompleted = !hasError && idx < currentStep;
      const isDisabled = !isEditMode && idx > maxUnlockedStep;

      return (
        <button
          key={step.id}
          type="button"
          disabled={isDisabled}
          aria-current={isActive ? 'step' : undefined}
          onClick={() => onStepSelect(idx)}
          className={`wizard-step-btn${isActive ? ' is-active' : ''}${isCompleted ? ' is-completed' : ''}${hasError ? ' has-error' : ''}`}
          title={isDisabled ? 'Complete earlier steps first' : `Go to Step ${idx + 1}: ${step.title}`}
        >
          <span className="wizard-step-badge" aria-hidden="true">
            {hasError ? <AlertCircle size={14} /> : isCompleted ? <Check size={14} /> : idx + 1}
          </span>
          <div style={{ minWidth: 0 }}>
            <div className="wizard-step-kicker" style={{ fontSize: '0.68rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', opacity: 0.78 }}>
              Step {idx + 1}
            </div>
            <div className="wizard-step-title" style={{ fontSize: '0.84rem', fontWeight: isActive ? '700' : '600', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {step.shortTitle}
            </div>
          </div>
        </button>
      );
    })}
  </nav>
);

export const EditMetadataBanner = ({ tournamentData, id, hasUnsavedChanges }) => {
  if (!tournamentData) return null;
  const now = new Date();
  const start = new Date(tournamentData.startTime);
  const end = new Date(tournamentData.endTime);
  const isLive = now >= start && now <= end;
  const isScheduled = now < start;

  return (
    <div className="wizard-meta-banner" role="region" aria-label="Original tournament record details">
      <div>
        <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', fontWeight: '700' }}>
          Record ID (Read-Only)
        </div>
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '0.84rem', fontWeight: '700', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
          {id}
        </div>
      </div>

      <div>
        <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', fontWeight: '700' }}>
          Original Host
        </div>
        <div style={{ fontSize: '0.85rem', fontWeight: '600', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
          {tournamentData.creatorName || tournamentData.createdBy || 'Organizer'}
        </div>
      </div>

      <div>
        <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', fontWeight: '700' }}>
          Saved Status
        </div>
        <div style={{ marginTop: '0.2rem' }}>
          <span className={`status-pill ${isLive ? 'status-pill-live' : isScheduled ? 'status-pill-warning' : 'status-pill-ended'}`}>
            {isLive ? 'LIVE' : isScheduled ? 'SCHEDULED' : 'ENDED'}
          </span>
        </div>
      </div>

      <div>
        <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)', fontWeight: '700' }}>
          Edit State
        </div>
        <div style={{ fontSize: '0.82rem', fontWeight: '700', marginTop: '0.2rem', color: hasUnsavedChanges ? 'var(--warning)' : 'var(--success)' }}>
          {hasUnsavedChanges ? 'Unsaved changes pending' : 'No unsaved changes'}
        </div>
      </div>
    </div>
  );
};

export const TournamentReviewStep = ({
  isEditMode,
  name,
  gameType,
  type,
  typingMode = 'standard',
  blindPassage = '',
  useCustomText,
  customSections,
  quizQuestions,
  puzzles,
  mapCategory,
  mapQuestionType,
  mapLocations,
  crosswordText,
  strategyDifficulty = 'medium',
  turnTimeSec = 180,
  startTime,
  endTime,
  timeLimit,
  isPrivate,
  accessCode,
  hideLeaderboard,
  showQuizAnswers,
  hostLabel,
  changedSections,
  onJumpToStep
}) => {
  const [showPin, setShowPin] = useState(false);
  const formatMeta = FORMAT_OPTIONS.find(f => f.id === gameType) || FORMAT_OPTIONS[0];
  const windowDuration = formatWindowDuration(startTime, endTime);
  const tzLabel = getLocalTimezoneLabel();

  const renderConfigSummary = () => {
    if (gameType === 'typing') {
      if (typingMode === 'blind') {
        const clean = String(blindPassage || '').trim();
        const words = clean ? clean.split(/\s+/).length : 0;
        const chars = Array.from(String(blindPassage || '').replace(/\r\n/g, '\n')).length;
        return `Blind Typing (Printed Passage) • ${type} • ${words} words (${chars} chars) protected in server secrets`;
      }
      if (useCustomText) {
        return `${customSections.length} custom section${customSections.length === 1 ? '' : 's'} (${customSections.map(s => s.language).join(', ')})`;
      }
      return `Auto-generated passage (${type})`;
    }
    if (gameType === 'quiz') {
      const totalPoints = quizQuestions.reduce((acc, q) => acc + (parseInt(q.points, 10) || 1), 0);
      return `${quizQuestions.length} question${quizQuestions.length === 1 ? '' : 's'} • ${totalPoints} total points`;
    }
    if (gameType === 'map') {
      return `${mapLocations.length} location${mapLocations.length === 1 ? '' : 's'} • Category: ${mapCategory} (${mapQuestionType === 'name-the-place' ? 'Name the place' : 'Find it on map'})`;
    }
    if (gameType === 'crossword') {
      const words = crosswordText.split('\n').filter(l => l.trim()).length;
      return `${words} clue pair${words === 1 ? '' : 's'} configured`;
    }
    if (gameType === 'logic-puzzle') {
      const typesList = puzzles.map(p => `${p.type.charAt(0).toUpperCase() + p.type.slice(1)} (${p.size})`).join(', ');
      return `${puzzles.length} puzzle${puzzles.length === 1 ? '' : 's'}: ${typesList}`;
    }
    if (gameType === 'pathlock' || gameType === 'crownlock') {
      const mins = Math.round((Number(turnTimeSec) || 180) / 60 * 10) / 10;
      return `${gameType === 'crownlock' ? '4-Player 11×11 Crown' : '2-Player 9×9 Duel'} • AI: ${strategyDifficulty} • Clock: ${mins}m/player`;
    }
    return gameType;
  };

  return (
    <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem', borderBottom: '1px solid var(--border)', paddingBottom: '1rem' }}>
        <div>
          <h2 className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={20} color="var(--primary-text)" />
            {isEditMode ? 'Review Changes Before Updating' : 'Review & Confirm Tournament'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
            Verify every configuration detail below. Click <strong>Edit</strong> on any block to jump directly back.
          </p>
        </div>
        {isEditMode && changedSections.length > 0 && (
          <span className="status-pill status-pill-warning">
            Modified: {changedSections.join(', ')}
          </span>
        )}
      </div>

      <div className="wizard-summary-grid">
        {/* Summary 1: Basic Info */}
        <div className="wizard-summary-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              1. Basic Information
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onJumpToStep(0)}>
              <Edit2 size={13} /> Edit
            </Button>
          </div>
          <div style={{ fontSize: '1.05rem', fontWeight: '700', color: 'var(--text-primary)' }}>
            {name || 'Untitled Tournament'}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            <span className={formatMeta.badgeClass}>{formatMeta.label.toUpperCase()}</span>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Host: <strong>{hostLabel}</strong>
            </span>
          </div>
        </div>

        {/* Summary 2: Format Config */}
        <div className="wizard-summary-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              2. Competition Setup
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onJumpToStep(1)}>
              <Edit2 size={13} /> Edit
            </Button>
          </div>
          <div style={{ fontSize: '0.92rem', fontWeight: '600', color: 'var(--text-primary)', lineHeight: 1.45 }}>
            {renderConfigSummary()}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            All {formatMeta.label.toLowerCase()} rules validated and ready.
          </div>
        </div>

        {/* Summary 3: Schedule */}
        <div className="wizard-summary-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              3. Schedule &amp; Duration
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onJumpToStep(2)}>
              <Edit2 size={13} /> Edit
            </Button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }} className="font-mono-numbers">
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Calendar size={14} color="var(--primary-text)" />
              <span>Start: <strong style={{ color: 'var(--text-primary)' }}>{startTime ? new Date(startTime).toLocaleString() : 'Not set'}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Clock size={14} color="var(--primary-text)" />
              <span>End: <strong style={{ color: 'var(--text-primary)' }}>{endTime ? new Date(endTime).toLocaleString() : 'Not set'}</strong></span>
            </div>
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-tertiary)' }}>
            Window: <strong>{windowDuration || '—'}</strong> • Time per attempt: <strong>{parseInt(timeLimit, 10) > 0 ? `${timeLimit} min` : 'Unlimited'}</strong> • {tzLabel}
          </div>
        </div>

        {/* Summary 4: Access & Participation */}
        <div className="wizard-summary-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--text-tertiary)' }}>
              4. Access &amp; Rules
            </span>
            <Button type="button" variant="ghost" size="sm" onClick={() => onJumpToStep(3)}>
              <Edit2 size={13} /> Edit
            </Button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isPrivate ? (
              <span className="status-pill status-pill-upcoming">
                <Lock size={12} /> Private Code
              </span>
            ) : (
              <span className="status-pill status-pill-live">
                <Users size={12} /> Public Discovery
              </span>
            )}
            {isPrivate && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', padding: '0.18rem 0.5rem', borderRadius: '6px', background: 'var(--surface)', border: '1px solid var(--border)', fontFamily: 'var(--font-mono)', fontSize: '0.82rem', fontWeight: '700' }}>
                <span>{showPin ? accessCode : '••••••'}</span>
                <button
                  type="button"
                  onClick={() => setShowPin(prev => !prev)}
                  aria-label={showPin ? 'Hide access code' : 'Reveal access code'}
                  style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'var(--text-tertiary)', display: 'inline-flex' }}
                >
                  {showPin ? <EyeOff size={13} /> : <Eye size={13} />}
                </button>
              </div>
            )}
          </div>
          <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            <div>Leaderboard: <strong>{hideLeaderboard ? 'Hidden from contestants' : 'Publicly visible'}</strong></div>
            {gameType === 'quiz' && (
              <div>Quiz Answers: <strong>{showQuizAnswers ? 'Revealed after attempt' : 'Kept hidden after attempt'}</strong></div>
            )}
          </div>
        </div>
      </div>

      <div style={{
        marginTop: '1rem',
        padding: '0.85rem 1rem',
        borderRadius: '10px',
        background: 'color-mix(in srgb, var(--primary) 10%, var(--surface))',
        border: '1px solid color-mix(in srgb, var(--primary) 28%, var(--border))',
        display: 'flex',
        alignItems: 'center',
        gap: '0.65rem',
        fontSize: '0.84rem',
        color: 'var(--text-secondary)'
      }}>
        <Sparkles size={16} color="var(--primary-text)" style={{ flexShrink: 0 }} />
        <span>
          {isEditMode
            ? 'Unchanged tournament settings and historical creator fields will be preserved automatically upon saving.'
            : 'Clicking Publish Tournament below will open a final confirmation dialog before making this room live.'}
        </span>
      </div>
    </Card>
  );
};
