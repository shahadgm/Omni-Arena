import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import { ConfirmModal } from '../../components/ui/Modal';
import { SkeletonCardGrid } from '../../components/ui/Skeleton';
import { toast } from '../../components/ui/Toast';
import QuizQuestionImage from '../../components/quiz/QuizQuestionImage';
import {
  liveQuizService,
  computeLiveRemainingMs,
  formatCountdownSec
} from '../../services/liveQuizService';
import {
  Tv, Play, Pause, RotateCcw, Plus, Minus, Lock, Unlock,
  Eye, EyeOff, SkipForward, Square, Users, UserCheck, UserX,
  Ban, CheckCircle2, Clock, Copy, ExternalLink, Trophy, Download,
  Radio, AlertTriangle, ArrowLeft, Search
} from 'lucide-react';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const LiveQuizHost = () => {
  const { sessionId } = useParams();
  const navigate = useNavigate();

  const [session, setSession] = useState(null);
  const [secret, setSecret] = useState(null);
  const [participants, setParticipants] = useState([]);
  const [currentAnswers, setCurrentAnswers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [busyAction, setBusyAction] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [participantFilter, setParticipantFilter] = useState('all');
  const [participantSearch, setParticipantSearch] = useState('');
  const [confirmState, setConfirmState] = useState(null);

  const autoCloseFiredRef = useRef('');

  // Initial authoritative host load + live subscriptions
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    liveQuizService
      .getHostState(sessionId)
      .then((res) => {
        if (!active) return;
        if (res?.session) setSession(res.session);
        setSecret({
          questions: res?.questions || [],
          organizerLeaderboard: res?.organizerLeaderboard || []
        });
        if (Array.isArray(res?.participants)) setParticipants(res.participants);
        if (Array.isArray(res?.currentAnswers)) setCurrentAnswers(res.currentAnswers);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err?.message || 'Unable to load Live Quiz control panel.');
        setLoading(false);
      });

    const unsubSession = liveQuizService.subscribeSession(
      sessionId,
      (docData) => {
        if (!active || !docData) return;
        setSession(docData);
      },
      (err) => {
        if (active && !loadError) console.warn('Session subscription warning:', err?.message);
      }
    );

    const unsubSecret = liveQuizService.subscribeHostSecret(
      sessionId,
      (secData) => {
        if (!active || !secData) return;
        setSecret(secData);
      }
    );

    const unsubParts = liveQuizService.subscribeAllParticipants(
      sessionId,
      (list) => {
        if (!active) return;
        setParticipants(list);
      }
    );

    return () => {
      active = false;
      unsubSession();
      unsubSecret();
      unsubParts();
    };
  }, [sessionId]);

  const currentQIndex = typeof session?.currentQuestionIndex === 'number' ? session.currentQuestionIndex : -1;

  useEffect(() => {
    if (!sessionId || currentQIndex < 0) {
      setCurrentAnswers([]);
      return undefined;
    }
    return liveQuizService.subscribeQuestionAnswers(
      sessionId,
      currentQIndex,
      (list) => setCurrentAnswers(list)
    );
  }, [sessionId, currentQIndex]);

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(iv);
  }, []);

  const remainingMs = computeLiveRemainingMs(session?.timer, nowMs);

  // Automatically close question submissions when timer hits zero (never advance question automatically)
  useEffect(() => {
    if (!session) return;
    if (session.status === 'question' && session.timer?.status === 'running' && remainingMs <= 0) {
      const key = `${session.currentQuestionIndex}:${session.timer?.endsAtMs}`;
      if (autoCloseFiredRef.current !== key) {
        autoCloseFiredRef.current = key;
        liveQuizService.controlSession(sessionId, 'close_question').catch(() => {});
      }
    }
  }, [session, remainingMs, sessionId]);

  const handleRegistrationAction = async (action) => {
    setBusyAction(`reg:${action}`);
    try {
      const res = await liveQuizService.controlRegistration(sessionId, action);
      if (res?.session) setSession(res.session);
      toast.success(
        action === 'close'
          ? 'Registration closed. Existing participants remain connected.'
          : 'Registration is now open.'
      );
    } catch (err) {
      toast.error(err?.message || 'Could not update registration status.');
    } finally {
      setBusyAction('');
    }
  };

  const handleControl = async (action, extra = {}, successMsg = '') => {
    setBusyAction(action);
    try {
      const res = await liveQuizService.controlSession(sessionId, action, extra);
      if (res?.session) setSession(res.session);
      if (res?.organizerLeaderboard) {
        setSecret((prev) => ({ ...(prev || {}), organizerLeaderboard: res.organizerLeaderboard }));
      }
      if (successMsg) toast.success(successMsg);
    } catch (err) {
      toast.error(err?.message || 'Action failed.');
    } finally {
      setBusyAction('');
    }
  };

  const handleModerate = async (targetUid, action) => {
    setBusyAction(`mod:${targetUid}:${action}`);
    try {
      const res = await liveQuizService.moderateParticipant(sessionId, targetUid, action);
      if (res?.organizerLeaderboard) {
        setSecret((prev) => ({ ...(prev || {}), organizerLeaderboard: res.organizerLeaderboard }));
      }
      toast.success(`Participant updated (${action}).`);
    } catch (err) {
      toast.error(err?.message || 'Moderation action failed.');
    } finally {
      setBusyAction('');
    }
  };

  const copyText = async (txt, label) => {
    try {
      await navigator.clipboard.writeText(txt);
      toast.success(`${label} copied.`);
    } catch (_e) {
      toast.info(txt);
    }
  };

  const exportCsvLeaderboard = () => {
    const rows = secret?.organizerLeaderboard || [];
    const header = ['Rank', 'Name', 'Identifier', 'Score', 'Correct', 'Answered'];
    const lines = [
      header.join(','),
      ...rows.map((r) => [
        r.rank,
        `"${String(r.name || '').replace(/"/g, '""')}"`,
        `"${String(r.identifier || '').replace(/"/g, '""')}"`,
        r.score,
        r.correctCount,
        r.answeredCount
      ].join(','))
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `live-quiz-${session?.joinCode || sessionId}-standings.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const counts = useMemo(() => {
    let approved = 0;
    let pending = 0;
    let removedOrBlocked = 0;
    participants.forEach((p) => {
      if (p.status === 'approved') approved++;
      else if (p.status === 'pending') pending++;
      else removedOrBlocked++;
    });
    return { total: participants.length, approved, pending, removedOrBlocked };
  }, [participants]);

  const filteredParticipants = useMemo(() => {
    const q = participantSearch.trim().toLowerCase();
    return participants.filter((p) => {
      if (participantFilter === 'approved' && p.status !== 'approved') return false;
      if (participantFilter === 'pending' && p.status !== 'pending') return false;
      if (participantFilter === 'blocked' && !['removed', 'rejected', 'disqualified'].includes(p.status)) {
        return false;
      }
      if (!q) return true;
      return (
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.identifier || '').toLowerCase().includes(q)
      );
    });
  }, [participants, participantFilter, participantSearch]);

  const answeredByUid = useMemo(() => {
    const map = {};
    currentAnswers.forEach((a) => {
      if (a?.uid) map[a.uid] = a;
    });
    return map;
  }, [currentAnswers]);

  if (loading) {
    return (
      <div style={{ maxWidth: '1260px', margin: '0 auto', padding: '2rem 1.25rem' }}>
        <SkeletonCardGrid count={3} />
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div style={{ maxWidth: '720px', margin: '3rem auto', padding: '0 1.25rem' }}>
        <Card className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
          <AlertTriangle size={36} color="var(--danger)" style={{ margin: '0 auto 0.85rem' }} />
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', marginBottom: '0.5rem' }}>
            Organizer Desk Unavailable
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.5rem' }}>
            {loadError || 'Live quiz session was not found or you do not have permission to manage it.'}
          </p>
          <Button variant="primary" onClick={() => navigate('/live-quiz/create')}>
            Back to Live Quiz Studio
          </Button>
        </Card>
      </div>
    );
  }

  const questions = secret?.questions || [];
  const fullCurQ = currentQIndex >= 0 ? questions[currentQIndex] : null;
  const organizerLeaderboard = secret?.organizerLeaderboard || [];
  const totalDurMs = Math.max(1000, (Number(session.timer?.durationSec) || 30) * 1000);
  const timerPct = Math.min(100, Math.max(0, (remainingMs / totalDurMs) * 100));
  const joinUrl = `${window.location.origin}/live-quiz?code=${session.joinCode}`;
  const presentUrl = `/live-quiz/${sessionId}/present`;

  const regStatusLabel = session.quizStarted
    ? 'Quiz Started'
    : (session.registrationStatus === 'open' ? 'Registration Open' : 'Registration Closed');
  const regBadgeColors = session.quizStarted
    ? { bg: 'var(--primary-glow)', border: 'var(--primary)', color: 'var(--primary-text)' }
    : (session.registrationStatus === 'open'
      ? { bg: 'var(--success-bg)', border: 'var(--success)', color: 'var(--success)' }
      : { bg: 'var(--warning-bg)', border: 'var(--warning)', color: 'var(--warning)' });

  const hasNextQuestion = currentQIndex + 1 < (session.totalQuestions || questions.length);

  return (
    <div style={{ maxWidth: '1320px', margin: '0 auto', padding: '1.5rem 1.25rem 3.5rem', display: 'grid', gap: '1.25rem' }}>
      {/* Top Broadcast Control Bar */}
      <Card className="glass-panel" style={{ padding: '1.15rem 1.35rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', flexWrap: 'wrap' }}>
            <Link
              to="/live-quiz/create"
              className="btn-ghost"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.45rem 0.75rem',
                borderRadius: '10px',
                border: '1px solid var(--border)',
                color: 'var(--text-secondary)',
                textDecoration: 'none',
                fontSize: '0.85rem',
                fontWeight: 600
              }}
            >
              <ArrowLeft size={15} /> Studio
            </Link>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                <Radio size={18} color="var(--primary-text)" />
                <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 800 }}>
                  {session.title}
                </h1>
                <span
                  data-testid="live-quiz-status-badge"
                  style={{
                    fontSize: '0.75rem',
                    fontWeight: 800,
                    padding: '0.2rem 0.65rem',
                    borderRadius: '999px',
                    background: 'var(--surface-2)',
                    border: '1px solid var(--border)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.06em'
                  }}
                >
                  {session.status}
                </span>
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                {session.totalQuestions} questions • {session.defaultDurationSec}s default clock •{' '}
                {session.requireApproval ? 'Manual approval ON' : 'Auto-admit ON'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '12px',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)'
              }}
            >
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                Join Code
              </span>
              <span
                data-testid="host-join-code"
                style={{ fontFamily: 'var(--font-mono)', fontSize: '1.15rem', fontWeight: 900, letterSpacing: '0.16em', color: 'var(--primary-text)' }}
              >
                {session.joinCode}
              </span>
              <button
                type="button"
                onClick={() => copyText(session.joinCode, 'Join code')}
                title="Copy code"
                style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer', padding: '0.15rem' }}
              >
                <Copy size={14} />
              </button>
            </div>

            <Button variant="secondary" size="sm" onClick={() => copyText(joinUrl, 'Candidate join link')}>
              Copy Candidate Link
            </Button>

            <a
              href={presentUrl}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.45rem',
                padding: '0.5rem 0.95rem',
                borderRadius: '10px',
                background: 'var(--primary)',
                color: '#fff',
                fontWeight: 700,
                fontSize: '0.85rem',
                textDecoration: 'none'
              }}
            >
              <Tv size={16} /> Open TV Screen <ExternalLink size={13} />
            </a>
          </div>
        </div>
      </Card>

      {/* Registration Control Bar */}
      <Card className="glass-panel" style={{ padding: '1rem 1.35rem' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '0.2rem' }}>
                Registration Window
              </div>
              <span
                data-testid="registration-status-badge"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                  padding: '0.32rem 0.85rem',
                  borderRadius: '999px',
                  fontSize: '0.84rem',
                  fontWeight: 800,
                  background: regBadgeColors.bg,
                  border: `1px solid ${regBadgeColors.border}`,
                  color: regBadgeColors.color
                }}
              >
                {session.quizStarted || session.registrationStatus !== 'open' ? <Lock size={14} /> : <Unlock size={14} />}
                {regStatusLabel}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '1.1rem', flexWrap: 'wrap', paddingLeft: '0.75rem', borderLeft: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>TOTAL REGISTERED</div>
                <div data-testid="total-registered-count" style={{ fontFamily: 'var(--font-mono)', fontSize: '1.2rem', fontWeight: 800 }}>
                  {counts.total}
                </div>
              </div>
              <div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 700 }}>ACTIVE</div>
                <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.2rem', fontWeight: 800, color: 'var(--success)' }}>
                  {counts.approved}
                </div>
              </div>
              {counts.pending > 0 && (
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--warning)', fontWeight: 700 }}>PENDING APPROVAL</div>
                  <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.2rem', fontWeight: 800, color: 'var(--warning)' }}>
                    {counts.pending}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
            {!session.quizStarted && session.registrationStatus === 'open' && (
              <Button
                variant="secondary"
                disabled={Boolean(busyAction)}
                onClick={() => handleRegistrationAction('close')}
                data-testid="close-registration-btn"
              >
                <Lock size={15} /> CLOSE REGISTRATION
              </Button>
            )}

            {!session.quizStarted && session.registrationStatus !== 'open' && (
              <Button
                variant="secondary"
                disabled={Boolean(busyAction)}
                onClick={() => handleRegistrationAction('reopen')}
                data-testid="reopen-registration-btn"
              >
                <Unlock size={15} /> REOPEN REGISTRATION
              </Button>
            )}

            {!session.quizStarted && session.status === 'lobby' && (
              <Button
                variant="primary"
                disabled={Boolean(busyAction)}
                onClick={() => handleControl('start_quiz', {}, 'Quiz started! Registration is now permanently closed.')}
                data-testid="start-quiz-btn"
              >
                <Play size={16} /> START QUIZ
              </Button>
            )}

            {session.quizStarted && (
              <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                Registration stays permanently locked once started. Existing contestants remain connected.
              </span>
            )}
          </div>
        </div>
      </Card>

      {/* Main Two-Column Console */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem', alignItems: 'start' }}>
        {/* Left Column: Stage, Timer, Question & Show Controls */}
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          {/* Countdown Timer & Flow Controls */}
          <Card className="glass-panel" style={{ padding: '1.35rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.9rem', gap: '0.75rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Clock size={18} color="var(--primary-text)" />
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 800 }}>
                  Live Stage & Timer Controls
                </h2>
              </div>
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: 800,
                  padding: '0.2rem 0.65rem',
                  borderRadius: '999px',
                  background: session.timer?.status === 'running' ? 'var(--success-bg)' : 'var(--surface-2)',
                  color: session.timer?.status === 'running' ? 'var(--success)' : 'var(--text-secondary)',
                  textTransform: 'uppercase'
                }}
              >
                Clock: {session.timer?.status || 'idle'}
              </span>
            </div>

            {/* Digital Timer Bar */}
            <div
              style={{
                padding: '1rem 1.2rem',
                borderRadius: '14px',
                background: 'var(--surface-2)',
                border: '1px solid var(--border)',
                marginBottom: '1rem'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', fontWeight: 700 }}>
                  {currentQIndex >= 0 ? `QUESTION ${currentQIndex + 1} OF ${session.totalQuestions}` : 'LOBBY WAITING ROOM'}
                </span>
                <span
                  data-testid="host-timer-display"
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '2.2rem',
                    fontWeight: 900,
                    color: remainingMs <= 5000 && session.timer?.status === 'running' ? 'var(--danger)' : 'var(--text-primary)'
                  }}
                >
                  {formatCountdownSec(remainingMs)}
                </span>
              </div>
              <div style={{ height: '8px', borderRadius: '999px', background: 'var(--surface)', overflow: 'hidden' }}>
                <div
                  style={{
                    height: '100%',
                    width: `${timerPct}%`,
                    background: remainingMs <= 5000 && session.timer?.status === 'running' ? 'var(--danger)' : 'var(--primary)',
                    transition: 'width 0.2s linear'
                  }}
                />
              </div>
            </div>

            {/* Timer Control Row */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.9rem' }}>
              {session.timer?.status === 'running' ? (
                <Button
                  variant="secondary"
                  disabled={Boolean(busyAction) || !session.quizStarted || session.status === 'ended'}
                  onClick={() => handleControl('timer_pause')}
                >
                  <Pause size={15} /> Pause Timer
                </Button>
              ) : session.timer?.status === 'paused' ? (
                <Button
                  variant="primary"
                  disabled={Boolean(busyAction) || !session.quizStarted || session.status === 'ended'}
                  onClick={() => handleControl('timer_resume')}
                >
                  <Play size={15} /> Resume Timer
                </Button>
              ) : (
                <Button
                  variant="primary"
                  disabled={Boolean(busyAction) || session.status !== 'question'}
                  onClick={() => handleControl('timer_start')}
                  data-testid="start-timer-btn"
                >
                  <Play size={15} /> Start Timer
                </Button>
              )}

              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(busyAction) || !['question', 'locked'].includes(session.status)}
                onClick={() => handleControl('timer_adjust', { deltaSec: -10 })}
              >
                -10s
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(busyAction) || !['question', 'locked'].includes(session.status)}
                onClick={() => handleControl('timer_adjust', { deltaSec: -5 })}
              >
                -5s
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(busyAction) || !['question', 'locked'].includes(session.status)}
                onClick={() => handleControl('timer_adjust', { deltaSec: 5 })}
              >
                +5s
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={Boolean(busyAction) || !['question', 'locked'].includes(session.status)}
                onClick={() => handleControl('timer_adjust', { deltaSec: 15 })}
              >
                +15s
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={Boolean(busyAction) || !['question', 'locked'].includes(session.status)}
                onClick={() => handleControl('timer_reset')}
              >
                <RotateCcw size={14} /> Reset
              </Button>
            </div>

            {/* Progression Action Row */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border)' }}>
              <Button
                variant="secondary"
                disabled={Boolean(busyAction) || !['question', 'locked'].includes(session.status) || session.status === 'locked'}
                onClick={() => handleControl('close_question', {}, 'Question locked.')}
                data-testid="close-question-btn"
              >
                <Lock size={15} /> Close Question
              </Button>

              <Button
                variant="secondary"
                disabled={Boolean(busyAction) || !['question', 'locked'].includes(session.status)}
                onClick={() => handleControl('reveal_answer', {}, 'Correct answer revealed on stage.')}
                data-testid="reveal-answer-btn"
              >
                <Eye size={15} /> Reveal Answer
              </Button>

              <Button
                variant={session.showLeaderboard ? 'primary' : 'secondary'}
                disabled={Boolean(busyAction)}
                onClick={() =>
                  handleControl(
                    'toggle_leaderboard',
                    { show: !session.showLeaderboard },
                    session.showLeaderboard ? 'Leaderboard hidden from TV.' : 'Leaderboard displayed on TV.'
                  )
                }
                data-testid="toggle-leaderboard-btn"
              >
                {session.showLeaderboard ? <EyeOff size={15} /> : <Eye size={15} />}
                {session.showLeaderboard ? 'Hide Leaderboard' : 'Show Leaderboard'}
              </Button>

              <Button
                variant="primary"
                disabled={Boolean(busyAction) || !session.quizStarted || session.status === 'ended' || !hasNextQuestion}
                onClick={() => handleControl('next_question', {}, `Moved to Question ${currentQIndex + 2}.`)}
                data-testid="next-question-btn"
              >
                <SkipForward size={15} /> NEXT QUESTION
              </Button>

              {session.status !== 'ended' && (
                <Button
                  variant="danger"
                  disabled={Boolean(busyAction)}
                  onClick={() =>
                    setConfirmState({
                      title: 'End Live Quiz?',
                      message: 'This finishes the show, closes all questions, and displays the final standings on the presentation screen.',
                      confirmText: 'End Quiz',
                      variant: 'danger',
                      onConfirm: async () => {
                        setConfirmState(null);
                        await handleControl('end_quiz', {}, 'Live Quiz ended. Final standings published.');
                      }
                    })
                  }
                  data-testid="end-quiz-btn"
                >
                  <Square size={15} /> End Quiz
                </Button>
              )}
            </div>
          </Card>

          {/* Active Question Card (Host sees answer key & response tally) */}
          <Card className="glass-panel" style={{ padding: '1.35rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: 'var(--primary-text)', textTransform: 'uppercase', letterSpacing: '0.07em' }}>
                {fullCurQ ? `${fullCurQ.section || 'Round'} • ${fullCurQ.points || 1} pts` : 'Question Preview'}
              </span>
              {currentQIndex >= 0 && (
                <span style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  Submissions: {currentAnswers.length} / {counts.approved}
                </span>
              )}
            </div>

            {!fullCurQ ? (
              <div style={{ padding: '1.25rem', borderRadius: '12px', background: 'var(--surface-2)', color: 'var(--text-secondary)' }}>
                {session.status === 'ended'
                  ? 'Show complete! Use the TV screen to display final champions.'
                  : 'Waiting in Lobby. Verify participants, close registration whenever ready, and click START QUIZ to display Question 1.'}
              </div>
            ) : (
              <div>
                <h3 style={{ margin: '0 0 1rem', fontSize: '1.15rem', lineHeight: 1.45, color: 'var(--text-primary)' }}>
                  {fullCurQ.type === 'blank' ? (fullCurQ.displayPrompt || fullCurQ.question) : fullCurQ.question}
                </h3>
                {fullCurQ.imageUrl && (
                  <div style={{ marginBottom: '0.9rem' }}>
                    <QuizQuestionImage imageUrl={fullCurQ.imageUrl} maxHeight="160px" />
                  </div>
                )}

                {fullCurQ.type === 'text' ? (
                  <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: 'var(--success-bg)', border: '1px solid var(--success)' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--success)', display: 'block', marginBottom: '0.2rem' }}>
                      HOST ANSWER KEY (ACCEPTED)
                    </span>
                    <strong style={{ fontSize: '1.05rem' }}>
                      {Array.isArray(fullCurQ.acceptedAnswers) && fullCurQ.acceptedAnswers.length > 0
                        ? fullCurQ.acceptedAnswers.join(' / ')
                        : fullCurQ.correctAnswer}
                    </strong>
                  </div>
                ) : fullCurQ.type === 'tf' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                    {[
                      { label: 'True', val: true },
                      { label: 'False', val: false }
                    ].map((item) => {
                      const expectedBool = typeof fullCurQ.correctAnswerBool === 'boolean'
                        ? fullCurQ.correctAnswerBool
                        : (fullCurQ.correctOptionIndex !== 1);
                      const isCorrect = expectedBool === item.val;
                      const pickedCount = currentAnswers.filter((a) => a.answer === item.val).length;
                      return (
                        <div
                          key={item.label}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '0.75rem 0.9rem',
                            borderRadius: '10px',
                            background: isCorrect ? 'var(--success-bg)' : 'var(--surface-2)',
                            border: isCorrect ? '1px solid var(--success)' : '1px solid var(--border)'
                          }}
                        >
                          <strong style={{ color: isCorrect ? 'var(--success)' : 'var(--text-primary)' }}>{item.label}</strong>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.85rem', fontWeight: 800 }}>{pickedCount}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : fullCurQ.type === 'match' ? (
                  <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: 'var(--success-bg)', border: '1px solid var(--success)', display: 'grid', gap: '0.45rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--success)' }}>
                      HOST PAIR KEY (SHOWN MIXED UP ON TV & PHONES)
                    </span>
                    {(fullCurQ.pairs || []).map((p, pIdx) => (
                      <div key={pIdx} style={{ display: 'flex', gap: '0.5rem', fontSize: '0.94rem', fontWeight: 600 }}>
                        <span>{p.left}</span>
                        <span style={{ color: 'var(--text-muted)' }}>→</span>
                        <strong>{p.right}</strong>
                      </div>
                    ))}
                  </div>
                ) : fullCurQ.type === 'blank' ? (
                  <div style={{ padding: '0.85rem 1rem', borderRadius: '10px', background: 'var(--success-bg)', border: '1px solid var(--success)', display: 'grid', gap: '0.4rem' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 800, color: 'var(--success)' }}>
                      HOST BLANK ANSWER KEY
                    </span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
                      {(fullCurQ.blanks || []).map((entry, bIdx) => {
                        const alts = Array.isArray(entry) ? entry : (entry?.accepted || [entry]);
                        return (
                          <span key={bIdx} style={{ padding: '0.25rem 0.6rem', borderRadius: '999px', background: 'var(--surface)', border: '1px solid var(--success)', fontSize: '0.86rem', fontWeight: 700 }}>
                            Blank {bIdx + 1}: {alts.filter(Boolean).join(' / ')}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.65rem' }}>
                    {(fullCurQ.options || []).map((opt, idx) => {
                      const isCorrect = idx === fullCurQ.correctOptionIndex;
                      const pickedCount = currentAnswers.filter((a) => a.answer === idx).length;
                      return (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '0.5rem',
                            padding: '0.75rem 0.9rem',
                            borderRadius: '10px',
                            background: isCorrect ? 'var(--success-bg)' : 'var(--surface-2)',
                            border: isCorrect ? '1px solid var(--success)' : '1px solid var(--border)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0 }}>
                            <span style={{ fontWeight: 900, fontFamily: 'var(--font-mono)', color: isCorrect ? 'var(--success)' : 'var(--text-muted)' }}>
                              {OPTION_LETTERS[idx] || idx + 1}
                            </span>
                            <span style={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{opt}</span>
                          </div>
                          <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)' }}>
                            {pickedCount}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Participants Management + Private Organizer Leaderboard */}
        <div style={{ display: 'grid', gap: '1.25rem' }}>
          {/* Participant Roster & Moderation */}
          <Card className="glass-panel" style={{ padding: '1.35rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '0.85rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Users size={18} color="var(--primary-text)" />
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 800 }}>
                  Contestants ({participants.length})
                </h2>
              </div>

              <div style={{ position: 'relative', minWidth: '180px' }}>
                <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={participantSearch}
                  onChange={(e) => setParticipantSearch(e.target.value)}
                  placeholder="Search participant..."
                  style={{
                    width: '100%',
                    padding: '0.42rem 0.65rem 0.42rem 2rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border)',
                    background: 'var(--surface-2)',
                    color: 'var(--text-primary)',
                    fontSize: '0.85rem'
                  }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.85rem' }}>
              {[
                { key: 'all', label: `All (${counts.total})` },
                { key: 'approved', label: `Active (${counts.approved})` },
                { key: 'pending', label: `Pending (${counts.pending})` },
                { key: 'blocked', label: `Removed/DQ (${counts.removedOrBlocked})` }
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setParticipantFilter(t.key)}
                  style={{
                    padding: '0.32rem 0.7rem',
                    borderRadius: '999px',
                    border: '1px solid var(--border)',
                    background: participantFilter === t.key ? 'var(--primary)' : 'var(--surface-2)',
                    color: participantFilter === t.key ? '#fff' : 'var(--text-secondary)',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer'
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div style={{ maxHeight: '340px', overflowY: 'auto', display: 'grid', gap: '0.5rem' }}>
              {filteredParticipants.length === 0 ? (
                <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  No participants in this view yet. Share code <strong>{session.joinCode}</strong> on the TV screen.
                </div>
              ) : (
                filteredParticipants.map((p) => {
                  const ans = answeredByUid[p.uid];
                  const isBlocked = ['removed', 'rejected', 'disqualified'].includes(p.status);
                  return (
                    <div
                      key={p.uid}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        padding: '0.65rem 0.85rem',
                        borderRadius: '10px',
                        background: 'var(--surface-2)',
                        border: '1px solid var(--border)',
                        opacity: isBlocked ? 0.65 : 1
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{p.name}</span>
                          {p.identifier && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                              #{p.identifier}
                            </span>
                          )}
                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 800,
                              padding: '0.12rem 0.45rem',
                              borderRadius: '999px',
                              textTransform: 'uppercase',
                              background: p.status === 'approved' ? 'var(--success-bg)' : (p.status === 'pending' ? 'var(--warning-bg)' : 'var(--danger-bg)'),
                              color: p.status === 'approved' ? 'var(--success)' : (p.status === 'pending' ? 'var(--warning)' : 'var(--danger)')
                            }}
                          >
                            {p.status}
                          </span>
                          {ans && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: ans.isCorrect ? 'var(--success)' : 'var(--text-muted)', display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              <CheckCircle2 size={12} /> {ans.isCorrect ? `+${ans.pointsAwarded}` : 'Answered'}
                            </span>
                          )}
                          {((Number(p.tabSwitchCount) || 0) > 0 || (Number(p.clipboardBlockedCount) || 0) > 0) && (
                            <span
                              style={{
                                fontSize: '0.68rem',
                                fontWeight: 800,
                                padding: '0.12rem 0.45rem',
                                borderRadius: '999px',
                                background: 'var(--danger-bg)',
                                color: 'var(--danger)'
                              }}
                              title="Proctoring flags during active live quiz questions"
                            >
                              {(Number(p.tabSwitchCount) || 0) > 0 ? `${p.tabSwitchCount} tab switch` : `${p.clipboardBlockedCount} copy block`}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexShrink: 0 }}>
                        {p.status === 'pending' && (
                          <>
                            <Button
                              size="sm"
                              variant="primary"
                              disabled={Boolean(busyAction)}
                              onClick={() => handleModerate(p.uid, 'approve')}
                              title="Approve contestant"
                            >
                              <UserCheck size={14} /> Approve
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                setConfirmState({
                                  title: `Reject ${p.name}?`,
                                  message: 'They will be denied entry and disconnected immediately.',
                                  confirmText: 'Reject',
                                  variant: 'danger',
                                  onConfirm: async () => {
                                    setConfirmState(null);
                                    await handleModerate(p.uid, 'reject');
                                  }
                                })
                              }
                            >
                              <UserX size={14} /> Reject
                            </Button>
                          </>
                        )}

                        {p.status === 'approved' && (
                          <>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                setConfirmState({
                                  title: `Remove ${p.name}?`,
                                  message: 'Removes this contestant from the active session and disconnects their phone immediately.',
                                  confirmText: 'Remove',
                                  variant: 'warning',
                                  onConfirm: async () => {
                                    setConfirmState(null);
                                    await handleModerate(p.uid, 'remove');
                                  }
                                })
                              }
                              title="Remove contestant"
                            >
                              <UserX size={14} /> Remove
                            </Button>
                            <Button
                              size="sm"
                              variant="danger"
                              disabled={Boolean(busyAction)}
                              onClick={() =>
                                setConfirmState({
                                  title: `Disqualify ${p.name}?`,
                                  message: 'Disqualifies this contestant, clears their points from standings, and disconnects them immediately.',
                                  confirmText: 'Disqualify',
                                  variant: 'danger',
                                  onConfirm: async () => {
                                    setConfirmState(null);
                                    await handleModerate(p.uid, 'disqualify');
                                  }
                                })
                              }
                              title="Disqualify contestant"
                            >
                              <Ban size={14} /> DQ
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </Card>

          {/* Private Organizer Standings */}
          <Card className="glass-panel" style={{ padding: '1.35rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.85rem', gap: '0.5rem', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <Trophy size={18} color="#f59e0b" />
                <h2 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.1rem', fontWeight: 800 }}>
                  Live Standings ({session.showLeaderboard ? 'Public on TV' : 'Private to Host'})
                </h2>
              </div>
              {organizerLeaderboard.length > 0 && (
                <Button variant="ghost" size="sm" onClick={exportCsvLeaderboard}>
                  <Download size={14} /> Export CSV
                </Button>
              )}
            </div>

            {organizerLeaderboard.length === 0 ? (
              <div style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                Rankings update automatically as approved contestants submit answers.
              </div>
            ) : (
              <div style={{ overflowX: 'auto', maxHeight: '320px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--text-muted)', textAlign: 'left', fontSize: '0.75rem' }}>
                      <th style={{ padding: '0.5rem 0.4rem' }}>RANK</th>
                      <th style={{ padding: '0.5rem 0.4rem' }}>CONTESTANT</th>
                      <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>CORRECT</th>
                      <th style={{ padding: '0.5rem 0.4rem', textAlign: 'right' }}>SCORE</th>
                    </tr>
                  </thead>
                  <tbody>
                    {organizerLeaderboard.map((row) => (
                      <tr key={row.uid} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '0.55rem 0.4rem', fontFamily: 'var(--font-mono)', fontWeight: 800 }}>#{row.rank}</td>
                        <td style={{ padding: '0.55rem 0.4rem', fontWeight: 700 }}>
                          {row.name}
                          {row.identifier && (
                            <span style={{ marginLeft: '0.4rem', fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                              ({row.identifier})
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right', fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                          {row.correctCount}/{row.answeredCount}
                        </td>
                        <td style={{ padding: '0.55rem 0.4rem', textAlign: 'right', fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--primary-text)' }}>
                          {row.score}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      </div>

      {confirmState && (
        <ConfirmModal
          isOpen={true}
          onClose={() => setConfirmState(null)}
          onConfirm={confirmState.onConfirm}
          title={confirmState.title}
          message={confirmState.message}
          confirmText={confirmState.confirmText}
          variant={confirmState.variant}
        />
      )}
    </div>
  );
};

export default LiveQuizHost;
