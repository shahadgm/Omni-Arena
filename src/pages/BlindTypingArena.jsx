import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Card from '../components/ui/Card';
import Button from '../components/ui/Button';
import { ConfirmModal } from '../components/ui/Modal';
import { toast } from '../components/ui/Toast';
import { dbService } from '../services/db';
import { useAntiCheat } from '../hooks/useAntiCheat';
import { Clock, Send, CheckCircle2, EyeOff, FileText, Home, AlertCircle } from 'lucide-react';

const formatCountdown = (seconds) => {
  if (seconds === null || seconds === undefined) return 'Open Window';
  const clamped = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(clamped / 3600);
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = clamped % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
};

/**
 * Isolated Contestant Arena for Blind Typing (Printed Passage) Examinations.
 * - Never receives or renders any reference passage text.
 * - Shows zero live performance metrics (no WPM, accuracy, errors, or char feedback).
 * - Preserves typed characters, punctuation, spaces, and line breaks verbatim.
 */
const BlindTypingArena = ({ tournament, attemptInfo, onComplete }) => {
  const { id } = useParams();
  const navigate = useNavigate();
  const studentId = localStorage.getItem('studentId');

  const blindSectionMeta = useMemo(() => {
    if (Array.isArray(attemptInfo?.blindSectionMeta) && attemptInfo.blindSectionMeta.length > 0) {
      return attemptInfo.blindSectionMeta;
    }
    return Array.isArray(tournament?.blindSectionMeta) ? tournament.blindSectionMeta : [];
  }, [attemptInfo, tournament]);
  const isMultiSection = blindSectionMeta.length > 1;

  const [typedText, setTypedText] = useState('');
  const [sectionTexts, setSectionTexts] = useState(() => blindSectionMeta.map(() => ''));
  const [activeSectionIdx, setActiveSectionIdx] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submittedConfirmation, setSubmittedConfirmation] = useState(null);
  const [submitError, setSubmitError] = useState('');
  const [showConfirmSubmit, setShowConfirmSubmit] = useState(false);

  const deadlineMs = useMemo(() => {
    if (attemptInfo?.maxSubmitAtMs) return Number(attemptInfo.maxSubmitAtMs);
    const limitMin = Number(tournament?.timeLimit) || 0;
    const endMs = tournament?.endTime ? new Date(tournament.endTime).getTime() : null;
    if (limitMin > 0) {
      const startMs = Number(attemptInfo?.startedAtMs) || Date.now();
      const attemptEnd = startMs + limitMin * 60 * 1000;
      return endMs ? Math.min(attemptEnd, endMs) : attemptEnd;
    }
    return endMs || null;
  }, [attemptInfo, tournament]);

  const [secondsLeft, setSecondsLeft] = useState(() => (
    deadlineMs ? Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000)) : null
  ));

  const textareaRef = useRef(null);
  const typedTextRef = useRef('');
  const sectionTextsRef = useRef(sectionTexts);
  const isSubmittingRef = useRef(false);
  const clientEventsRef = useRef([]);

  useEffect(() => {
    if (blindSectionMeta.length > 0 && sectionTextsRef.current.length !== blindSectionMeta.length) {
      const resized = blindSectionMeta.map((_, idx) => sectionTextsRef.current[idx] || '');
      sectionTextsRef.current = resized;
      setSectionTexts(resized);
      setActiveSectionIdx((prev) => Math.min(prev, Math.max(0, blindSectionMeta.length - 1)));
    }
  }, [blindSectionMeta]);

  const activeSection = blindSectionMeta[activeSectionIdx] || null;
  const lang = activeSection?.language || tournament?.type || 'English';
  const isRtl = activeSection?.dir === 'rtl' || lang === 'Arabic' || lang === 'Urdu';
  const isKannada = lang === 'Kannada';
  const isMixed = activeSection?.dir === 'auto' || (!activeSection && (lang === 'Multilingual' || lang === 'Bilingual' || lang === 'Trilingual'));
  const dir = isRtl ? 'rtl' : (isMixed ? 'auto' : 'ltr');
  const editorFontFamily = isKannada
    ? 'var(--font-kannada)'
    : isRtl
      ? '"Noto Naskh Arabic", Arial, sans-serif'
      : isMixed
        ? 'var(--font-mono), "Noto Sans Kannada", "Noto Naskh Arabic", sans-serif'
        : 'var(--font-mono)';

  const recordClientEvent = (eventType) => {
    clientEventsRef.current = [
      ...clientEventsRef.current.slice(-18),
      { type: eventType, atMs: Date.now() }
    ];
    if (attemptInfo?.attemptId && id) {
      dbService.logBlindTypingEvent(id, attemptInfo.attemptId, eventType).catch(() => {});
    }
  };

  useEffect(() => {
    typedTextRef.current = typedText;
  }, [typedText]);

  useEffect(() => {
    sectionTextsRef.current = sectionTexts;
  }, [sectionTexts]);

  useEffect(() => {
    if (!submittedConfirmation && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [submittedConfirmation, activeSectionIdx]);

  const handleSelectSection = (nextIdx) => {
    if (!isMultiSection || nextIdx < 0 || nextIdx >= blindSectionMeta.length) return;
    setActiveSectionIdx(nextIdx);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  const handleEditorChange = (val) => {
    if (isMultiSection) {
      const next = blindSectionMeta.map((_, i) => (i === activeSectionIdx ? val : (sectionTextsRef.current[i] || '')));
      sectionTextsRef.current = next;
      setSectionTexts(next);
    } else {
      typedTextRef.current = val;
      setTypedText(val);
    }
  };

  const activeEditorValue = isMultiSection ? (sectionTexts[activeSectionIdx] ?? '') : typedText;

  const submitExam = async ({ abandoned = false, reasonEvent = 'manual_submitted' } = {}) => {
    if (isSubmittingRef.current || submittedConfirmation) return;
    isSubmittingRef.current = true;
    setSubmitting(true);
    setSubmitError('');

    try {
      localStorage.removeItem(`started_${id}_${studentId}`);
    } catch (_e) {}

    try {
      const eventsToSend = [
        ...clientEventsRef.current,
        { type: reasonEvent, atMs: Date.now() }
      ];
      const payload = {
        attemptId: attemptInfo?.attemptId || null,
        typedText: abandoned
          ? ''
          : (isMultiSection ? sectionTextsRef.current.join('\n\n') : typedTextRef.current),
        clientEvents: eventsToSend,
        abandoned
      };
      if (!abandoned && isMultiSection) {
        payload.sectionTexts = sectionTextsRef.current;
      }
      const res = await dbService.submitBlindTyping(id, payload);
      if (typeof onComplete === 'function') onComplete();
      setSubmittedConfirmation({
        message: res?.message || 'Your submission has been recorded successfully.'
      });
    } catch (err) {
      isSubmittingRef.current = false;
      setSubmitError(err?.message || 'Unable to submit your exam right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Authoritative server-anchored countdown timer
  useEffect(() => {
    if (!deadlineMs || submittedConfirmation) return undefined;
    const tick = () => {
      const rem = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
      setSecondsLeft(rem);
      if (rem <= 0 && !isSubmittingRef.current) {
        submitExam({ abandoned: false, reasonEvent: 'auto_submitted_timeout' });
      }
    };
    tick();
    const timer = setInterval(tick, 500);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadlineMs, submittedConfirmation]);

  useAntiCheat(() => {
    if (isSubmittingRef.current || submittedConfirmation) return;
    recordClientEvent('tab_blur');
    submitExam({ abandoned: true, reasonEvent: 'tab_blur' });
  }, Boolean(submittedConfirmation));

  useEffect(() => {
    if (!submittedConfirmation) return;
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
    } catch (_e) {}
  }, [submittedConfirmation]);

  const handlePaste = (e) => {
    e.preventDefault();
    recordClientEvent('paste_blocked');
    toast.warning('Paste is disabled during Blind Typing examinations.');
  };

  const handleContextMenu = (e) => {
    e.preventDefault();
    recordClientEvent('contextmenu_blocked');
  };

  if (submittedConfirmation) {
    return (
      <div className="container" style={{ maxWidth: '580px', margin: '3rem auto', padding: '1rem' }}>
        <Card padding="2.5rem 2rem" style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1.1rem' }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '50%',
            background: 'color-mix(in srgb, var(--success) 15%, transparent)',
            border: '1px solid color-mix(in srgb, var(--success) 35%, transparent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--success)'
          }}>
            <CheckCircle2 size={32} />
          </div>

          <h1 style={{ fontSize: '1.65rem', fontWeight: '800', margin: 0, color: 'var(--text-primary)' }}>
            Submission Recorded
          </h1>

          <p style={{ fontSize: '1rem', color: 'var(--text-secondary)', lineHeight: 1.6, maxWidth: '420px', margin: 0 }}>
            {submittedConfirmation.message}
          </p>

          <Button type="button" variant="primary" size="lg" onClick={() => navigate('/dashboard')} style={{ marginTop: '0.5rem' }}>
            <Home size={16} /> Return to Dashboard
          </Button>
        </Card>
      </div>
    );
  }

  const isLowTime = secondsLeft !== null && secondsLeft <= 30;

  return (
    <div className="container arena-viewport-stack" style={{ maxWidth: '960px', margin: '0 auto', padding: '1rem' }}>
      {/* Minimal Header: Tournament Name & Countdown Timer Only */}
      <Card padding="0.9rem 1.25rem" style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '0.75rem',
        marginBottom: '0.85rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', minWidth: 0 }}>
          <span className="badge-disc badge-disc-typing" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', flexShrink: 0 }}>
            <EyeOff size={12} /> BLIND TYPING
          </span>
          <h1 style={{
            fontSize: 'clamp(1.05rem, 2.5vw, 1.35rem)',
            fontWeight: '800',
            margin: 0,
            color: 'var(--text-primary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}>
            {tournament?.name || 'Blind Typing Examination'}
          </h1>
        </div>

        <div
          aria-live="polite"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.42rem 0.9rem',
            borderRadius: '10px',
            background: isLowTime ? 'var(--danger-bg)' : 'var(--surface-2)',
            border: `1px solid ${isLowTime ? 'var(--danger-border)' : 'var(--border)'}`,
            color: isLowTime ? 'var(--danger)' : 'var(--text-primary)',
            fontWeight: '800',
            fontSize: '1.05rem'
          }}
          className="font-mono-numbers"
        >
          <Clock size={17} />
          <span>{formatCountdown(secondsLeft)}</span>
        </div>
      </Card>

      {/* Brief Neutral Printed-Passage Instructions */}
      <div style={{
        padding: '0.65rem 1rem',
        borderRadius: '10px',
        background: 'var(--surface-2)',
        border: '1px solid var(--border)',
        fontSize: '0.84rem',
        color: 'var(--text-secondary)',
        display: 'flex',
        alignItems: 'center',
        gap: '0.55rem',
        marginBottom: '0.85rem',
        lineHeight: 1.45
      }}>
        <FileText size={16} color="var(--primary-text)" style={{ flexShrink: 0 }} />
        <span>
          Read from your <strong>printed passage sheet</strong> and type directly below. Punctuation, spaces, and line breaks are preserved. Live speed and accuracy feedback are disabled during this exam.
        </span>
      </div>

      {submitError && (
        <div role="alert" style={{
          padding: '0.75rem 1rem',
          borderRadius: '10px',
          background: 'var(--danger-bg)',
          border: '1px solid var(--danger-border)',
          color: 'var(--danger)',
          fontSize: '0.86rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          marginBottom: '0.85rem'
        }}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{submitError}</span>
        </div>
      )}

      {/* Language Section Switcher for Multi-Language Blind Exams (No passage/length leakage) */}
      {isMultiSection && (
        <div
          role="tablist"
          aria-label="Exam Language Sections"
          style={{
            display: 'flex',
            gap: '0.45rem',
            flexWrap: 'wrap',
            marginBottom: '0.8rem'
          }}
        >
          {blindSectionMeta.map((sec, idx) => {
            const isSelected = idx === activeSectionIdx;
            const hasTyped = Boolean((sectionTexts[idx] || '').trim());
            const tabLabel = sec.label && sec.label !== sec.language
              ? `${sec.label} (${sec.language})`
              : (sec.language || `Part ${idx + 1}`);
            return (
              <button
                key={sec.id || idx}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => handleSelectSection(idx)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: `1px solid ${isSelected ? 'var(--primary)' : 'var(--border)'}`,
                  background: isSelected ? 'var(--primary)' : 'var(--surface-2)',
                  color: isSelected ? '#ffffff' : 'var(--text-primary)',
                  fontSize: '0.84rem',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <span>{idx + 1}. {tabLabel}</span>
                {hasTyped && (
                  <span style={{
                    fontSize: '0.68rem',
                    padding: '0.1rem 0.4rem',
                    borderRadius: '999px',
                    background: isSelected ? 'rgba(255,255,255,0.22)' : 'var(--surface-1)',
                    color: isSelected ? '#ffffff' : 'var(--text-secondary)',
                    fontWeight: '700'
                  }}>
                    Typed
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Clean Blank Typing Editor */}
      <Card padding="1rem" style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: '340px' }}>
        <label htmlFor="blind-typing-input" className="skip-link">
          Blind typing exam text area
        </label>
        <textarea
          id="blind-typing-input"
          ref={textareaRef}
          value={activeEditorValue}
          onChange={(e) => handleEditorChange(e.target.value)}
          onPaste={handlePaste}
          onContextMenu={handleContextMenu}
          dir={dir}
          lang={isKannada ? 'kn' : lang === 'Arabic' ? 'ar' : lang === 'Urdu' ? 'ur' : undefined}
          spellCheck={false}
          autoCorrect="off"
          autoComplete="off"
          autoCapitalize="off"
          data-gramm="false"
          data-enable-grammarly="false"
          disabled={submitting}
          placeholder={isMultiSection
            ? `Type Part ${activeSectionIdx + 1} (${lang}) from your printed passage sheet...`
            : 'Begin typing the printed passage here...'}
          style={{
            flex: 1,
            width: '100%',
            minHeight: '300px',
            resize: 'none',
            background: 'var(--surface)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '1.15rem 1.25rem',
            fontFamily: editorFontFamily,
            fontSize: (isRtl || isKannada) ? '1.25rem' : '1.05rem',
            lineHeight: (isRtl || isKannada) ? 1.85 : 1.75,
            outline: 'none',
            boxSizing: 'border-box'
          }}
        />

        <div style={{ display: 'flex', justifyContent: isMultiSection ? 'space-between' : 'flex-end', alignItems: 'center', gap: '0.75rem', paddingTop: '0.9rem', flexWrap: 'wrap' }}>
          {isMultiSection && (
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submitting || activeSectionIdx <= 0}
                onClick={() => handleSelectSection(activeSectionIdx - 1)}
              >
                Prev Section
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={submitting || activeSectionIdx >= blindSectionMeta.length - 1}
                onClick={() => handleSelectSection(activeSectionIdx + 1)}
              >
                Next Section
              </Button>
            </div>
          )}
          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={submitting}
            onClick={() => setShowConfirmSubmit(true)}
          >
            <Send size={16} /> {submitting ? 'Submitting...' : 'Submit Examination'}
          </Button>
        </div>
      </Card>

      <ConfirmModal
        isOpen={showConfirmSubmit}
        onClose={() => !submitting && setShowConfirmSubmit(false)}
        onConfirm={() => {
          setShowConfirmSubmit(false);
          submitExam({ abandoned: false, reasonEvent: 'manual_submitted' });
        }}
        loading={submitting}
        title="Submit Blind Typing Examination?"
        message="Once submitted, your typed response is locked and evaluated on the server. You cannot re-enter unless granted a retake by the organizer."
        confirmText="Submit Now"
        cancelText="Continue Typing"
        variant="primary"
      />
    </div>
  );
};

export default BlindTypingArena;
