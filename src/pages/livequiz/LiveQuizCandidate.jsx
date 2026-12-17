import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { SkeletonCardGrid } from '../../components/ui/Skeleton';
import { toast } from '../../components/ui/Toast';
import QuizQuestionImage from '../../components/quiz/QuizQuestionImage';
import { authService } from '../../services/db';
import { getSafeAuth, auth as defaultAuth } from '../../services/firebase';
import { sessionService } from '../../services/session';
import {
  liveQuizService,
  computeLiveRemainingMs,
  formatCountdownSec
} from '../../services/liveQuizService';
import {
  Radio, Clock, CheckCircle2, Lock, AlertCircle, Send,
  Trophy, Award, Ban, Hourglass, Smartphone, Wifi
} from 'lucide-react';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

async function ensureAuthReady() {
  const activeAuth = getSafeAuth() || defaultAuth;
  if (!activeAuth) return null;
  if (typeof activeAuth.authStateReady === 'function') {
    await activeAuth.authStateReady();
  }
  return activeAuth.currentUser || null;
}

const LiveQuizCandidate = () => {
  const { sessionId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const currentUiUser = sessionService.getCurrentUser();
  const [joinCode, setJoinCode] = useState(() => (searchParams.get('code') || '').toUpperCase());
  const [name, setName] = useState(() => currentUiUser?.displayName || '');
  const [identifier, setIdentifier] = useState('');
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState('');

  const [fbUid, setFbUid] = useState(() => (getSafeAuth() || defaultAuth)?.currentUser?.uid || '');
  const [authChecked, setAuthChecked] = useState(false);
  const [session, setSession] = useState(null);
  const [participant, setParticipant] = useState(null);
  const [participantLoaded, setParticipantLoaded] = useState(false);
  const [loadingSession, setLoadingSession] = useState(Boolean(sessionId));

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedOption, setSelectedOption] = useState(null);
  const [selectedBool, setSelectedBool] = useState(null);
  const [textAnswer, setTextAnswer] = useState('');
  const [matchAnswers, setMatchAnswers] = useState([]);
  const [blankAnswers, setBlankAnswers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedByQ, setSubmittedByQ] = useState({});
  const [proctorWarning, setProctorWarning] = useState('');

  // Track Firebase auth uid
  useEffect(() => {
    const activeAuth = getSafeAuth() || defaultAuth;
    if (!activeAuth) {
      setAuthChecked(true);
      return undefined;
    }
    if (typeof activeAuth.onAuthStateChanged === 'function') {
      const unsub = activeAuth.onAuthStateChanged((user) => {
        setFbUid(user?.uid || '');
        setAuthChecked(true);
      });
      return () => unsub();
    }
    setFbUid(activeAuth.currentUser?.uid || '');
    setAuthChecked(true);
    return undefined;
  }, []);

  // Live ticker for countdown clock
  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(iv);
  }, []);

  // Subscribe to public session state if on /live-quiz/:sessionId
  useEffect(() => {
    if (!sessionId) {
      setLoadingSession(false);
      setSession(null);
      return undefined;
    }
    setLoadingSession(true);
    const unsub = liveQuizService.subscribeSession(
      sessionId,
      (docData) => {
        setSession(docData);
        if (docData?.joinCode) setJoinCode(docData.joinCode);
        setLoadingSession(false);
      },
      () => {
        setLoadingSession(false);
      }
    );
    return () => unsub();
  }, [sessionId]);

  // Subscribe to this candidate's authoritative participant doc for instant approval / removal / score sync
  useEffect(() => {
    if (!sessionId || !fbUid) {
      setParticipant(null);
      setParticipantLoaded(true);
      return undefined;
    }
    setParticipantLoaded(false);
    const unsub = liveQuizService.subscribeParticipant(
      sessionId,
      fbUid,
      (partData) => {
        setParticipant(partData);
        setParticipantLoaded(true);
      },
      () => {
        setParticipantLoaded(true);
      }
    );
    return () => unsub();
  }, [sessionId, fbUid]);

  // Reset draft input cleanly whenever organizer advances to a new question
  const currentQIndex = typeof session?.currentQuestionIndex === 'number' ? session.currentQuestionIndex : -1;
  useEffect(() => {
    setSelectedOption(null);
    setSelectedBool(null);
    setTextAnswer('');
    setMatchAnswers([]);
    setBlankAnswers([]);
    setSubmitError('');
    setProctorWarning('');
  }, [currentQIndex]);

  // Live Quiz candidate proctoring during open questions (logs app/tab switches & blocks clipboard leakage)
  const isCandidateQuestionProctored = Boolean(
    sessionId &&
    participant?.status === 'approved' &&
    session?.status === 'question' &&
    !(submittedByQ[currentQIndex] && !session?.allowMultipleSubmissions)
  );

  useEffect(() => {
    if (!isCandidateQuestionProctored) return undefined;
    const activeSid = session?.sessionId || sessionId;
    let lastSwitchMs = 0;

    const handleVisChange = () => {
      if (document.hidden && Date.now() - lastSwitchMs > 2500) {
        lastSwitchMs = Date.now();
        setProctorWarning('Tab or app switch detected! Keep this quiz screen open while the question is live.');
        liveQuizService.reportProctorEvent(activeSid, 'tab_switch').catch(() => {});
      }
    };

    const blockClipboard = (e) => {
      e.preventDefault();
      setProctorWarning('Copy/paste is disabled during active Live Quiz questions.');
      liveQuizService.reportProctorEvent(activeSid, 'clipboard_blocked').catch(() => {});
    };

    document.addEventListener('visibilitychange', handleVisChange);
    document.addEventListener('copy', blockClipboard, true);
    document.addEventListener('cut', blockClipboard, true);
    document.addEventListener('paste', blockClipboard, true);
    return () => {
      document.removeEventListener('visibilitychange', handleVisChange);
      document.removeEventListener('copy', blockClipboard, true);
      document.removeEventListener('cut', blockClipboard, true);
      document.removeEventListener('paste', blockClipboard, true);
    };
  }, [isCandidateQuestionProctored, session?.sessionId, sessionId]);

  const handleJoinSubmit = async (e) => {
    e.preventDefault();
    setJoinError('');

    const cleanCode = String(joinCode || '').trim().toUpperCase();
    const cleanName = String(name || '').trim();
    if (!sessionId && cleanCode.length < 4) {
      setJoinError('Enter the 6-character session code shown on the screen.');
      return;
    }
    if (cleanName.length < 2) {
      setJoinError('Please enter your name (minimum 2 characters).');
      return;
    }

    setJoining(true);
    try {
      const existingUser = await ensureAuthReady();

      // Lookup first so invalid code / closed registration stops cleanly before creating a guest session
      if (!sessionId && cleanCode) {
        const preview = await liveQuizService.lookupByCode(cleanCode);
        if (!preview.alreadyJoined) {
          if (preview.status === 'ended') {
            setJoinError('This live quiz session has ended.');
            setJoining(false);
            return;
          }
          if (preview.quizStarted || preview.registrationStatus !== 'open') {
            setJoinError('Registration is closed.');
            setJoining(false);
            return;
          }
        }
      }

      if (!existingUser) {
        await authService.setGuestContestant(cleanName);
      }

      const activeAfter = (getSafeAuth() || defaultAuth)?.currentUser;
      if (activeAfter?.uid) setFbUid(activeAfter.uid);

      const res = await liveQuizService.joinSession({
        sessionId: sessionId || undefined,
        joinCode: cleanCode || undefined,
        name: cleanName,
        identifier: identifier.trim()
      });

      if (res?.participant) setParticipant(res.participant);
      if (res?.session) setSession(res.session);

      const targetId = res?.session?.sessionId || sessionId;
      toast.success(res?.reconnected ? 'Reconnected to live quiz.' : 'Joined live quiz!');
      if (targetId && targetId !== sessionId) {
        navigate(`/live-quiz/${targetId}`, { replace: true });
      }
    } catch (err) {
      setJoinError(err?.message || 'Unable to join live quiz.');
    } finally {
      setJoining(false);
    }
  };

  const handleAnswerSubmit = async () => {
    if (!session || currentQIndex < 0) return;
    setSubmitError('');

    const curQ = session.currentQuestion;
    if (!curQ) return;

    const qType = curQ.type || 'mcq';
    let payload = selectedOption;

    if (qType === 'text') {
      payload = textAnswer.trim();
      if (!payload) {
        setSubmitError('Please type your answer before submitting.');
        return;
      }
    } else if (qType === 'tf') {
      payload = selectedBool;
      if (typeof payload !== 'boolean') {
        setSubmitError('Tap True or False first.');
        return;
      }
    } else if (qType === 'match') {
      const count = (curQ.leftItems || []).length;
      payload = Array.from({ length: count }, (_, idx) => String(matchAnswers[idx] || '').trim());
      if (count === 0 || payload.some((v) => !v)) {
        setSubmitError('Please match every item before submitting.');
        return;
      }
    } else if (qType === 'blank') {
      const count = Number(curQ.blankCount) || 0;
      payload = Array.from({ length: count }, (_, idx) => String(blankAnswers[idx] || '').trim());
      if (count === 0 || payload.some((v) => !v)) {
        setSubmitError('Please fill in every blank before submitting.');
        return;
      }
    } else if (typeof payload !== 'number') {
      setSubmitError('Tap one of the choices first.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await liveQuizService.submitAnswer(session.sessionId || sessionId, currentQIndex, payload);
      setSubmittedByQ((prev) => ({
        ...prev,
        [currentQIndex]: {
          answer: payload,
          submittedAtMs: res?.submittedAtMs || Date.now()
        }
      }));
      toast.success('Answer locked in!');
    } catch (err) {
      setSubmitError(err?.message || 'Could not submit answer.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingSession || (sessionId && !authChecked) || (sessionId && fbUid && !participantLoaded)) {
    return (
      <div style={{ maxWidth: '560px', margin: '2rem auto', padding: '0 1rem' }}>
        <SkeletonCardGrid count={2} />
      </div>
    );
  }

  // Case 1: Session route requested but doc doesn't exist
  if (sessionId && !session) {
    return (
      <div style={{ maxWidth: '520px', margin: '3rem auto', padding: '0 1rem' }}>
        <Card className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
          <AlertCircle size={38} color="var(--danger)" style={{ margin: '0 auto 0.85rem' }} />
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', marginBottom: '0.5rem' }}>
            Session Not Found
          </h1>
          <p style={{ color: 'var(--text-secondary)', marginBottom: '1.25rem' }}>
            Check the session code from your quiz master and join again.
          </p>
          <Button variant="primary" onClick={() => navigate('/live-quiz')}>
            Enter Session Code
          </Button>
        </Card>
      </div>
    );
  }

  // Case 2: Participant was removed, rejected, or disqualified -> disconnect immediately
  if (participant && ['removed', 'rejected', 'disqualified'].includes(participant.status)) {
    const statusDetails = {
      removed: {
        title: 'Removed From Session',
        msg: 'You have been removed from this live quiz session by the organizer.'
      },
      rejected: {
        title: 'Participation Restricted',
        msg: 'Your request to join this live quiz session was declined by the organizer.'
      },
      disqualified: {
        title: 'Disqualified From Competition',
        msg: 'Your participation has been disqualified by the quiz master.'
      }
    }[participant.status];

    return (
      <div style={{ maxWidth: '520px', margin: '3rem auto', padding: '0 1rem' }}>
        <Card className="glass-panel" style={{ padding: '2rem', textAlign: 'center', borderColor: 'var(--danger)' }}>
          <Ban size={42} color="var(--danger)" style={{ margin: '0 auto 0.9rem' }} />
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', marginBottom: '0.6rem', color: 'var(--danger)' }}>
            {statusDetails.title}
          </h1>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '1.5rem' }}>
            {statusDetails.msg}
          </p>
          <Button variant="secondary" onClick={() => navigate('/live-quiz')}>
            Return to Join Screen
          </Button>
        </Card>
      </div>
    );
  }

  // Case 3: Not yet registered in this session -> Join screen
  if (!sessionId || !participant) {
    const closedBanner = session
      ? (session.status === 'ended'
          ? 'This live quiz session has ended.'
          : (session.quizStarted || session.registrationStatus !== 'open'
              ? 'Registration is closed.'
              : ''))
      : '';

    return (
      <div style={{ maxWidth: '500px', margin: '2rem auto 4rem', padding: '0 1rem' }}>
        <Card className="glass-panel" style={{ padding: '1.75rem' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div
              style={{
                width: '54px',
                height: '54px',
                borderRadius: '14px',
                margin: '0 auto 0.85rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'var(--primary-glow)',
                border: '1px solid var(--primary)',
                color: 'var(--primary-text)'
              }}
            >
              <Smartphone size={26} />
            </div>
            <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.55rem', fontWeight: 800, margin: '0 0 0.35rem' }}>
              {session ? session.title : 'Join Live Show Quiz'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', margin: 0 }}>
              {session
                ? `Hosted by ${session.hostName || 'Quiz Master'} • Enter your details to enter the stage.`
                : 'Enter the 6-character code displayed on the stage TV screen.'}
            </p>
          </div>

          {closedBanner && (
            <div
              data-testid="registration-closed-banner"
              style={{
                padding: '0.9rem 1rem',
                borderRadius: '12px',
                background: 'var(--danger-bg)',
                border: '1px solid var(--danger)',
                color: 'var(--danger)',
                fontWeight: 700,
                fontSize: '0.92rem',
                marginBottom: '1.1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem'
              }}
            >
              <Lock size={16} style={{ flexShrink: 0 }} />
              <span>{closedBanner}</span>
            </div>
          )}

          {joinError && (
            <div
              data-testid="live-quiz-join-error"
              style={{
                padding: '0.85rem 1rem',
                borderRadius: '12px',
                background: 'var(--danger-bg)',
                border: '1px solid var(--danger)',
                color: 'var(--danger)',
                fontWeight: 600,
                fontSize: '0.88rem',
                marginBottom: '1rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem'
              }}
            >
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>{joinError}</span>
            </div>
          )}

          <form onSubmit={handleJoinSubmit} style={{ display: 'grid', gap: '1rem' }}>
            {!sessionId && (
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Session Code *
                </label>
                <Input
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))}
                  placeholder="e.g. K7M9P2"
                  style={{ fontFamily: 'var(--font-mono)', fontSize: '1.25rem', fontWeight: 800, letterSpacing: '0.18em', textAlign: 'center', textTransform: 'uppercase' }}
                  data-testid="candidate-join-code-input"
                  required
                />
              </div>
            )}

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Your Name *
              </label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full contestant name"
                maxLength={60}
                data-testid="candidate-name-input"
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                Contestant / Seat ID (optional)
              </label>
              <Input
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Roll no. or team badge"
                maxLength={40}
                data-testid="candidate-identifier-input"
              />
            </div>

            <Button
              type="submit"
              variant="primary"
              disabled={joining || Boolean(closedBanner)}
              data-testid="candidate-join-submit-btn"
              style={{ width: '100%', padding: '0.85rem', fontSize: '1rem', fontWeight: 800 }}
            >
              {joining ? 'Connecting...' : 'Join Live Show'}
            </Button>
          </form>
        </Card>

        {!sessionId && (
          <section style={{ width: '100%', maxWidth: '780px', marginTop: '2.25rem' }} aria-label="Reality Show Live Quiz Architecture">
            <Card style={{ padding: '1.5rem' }}>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: '800', marginBottom: '0.5rem' }}>
                Three-Screen Reality Show Quiz Engine
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: 1.65, marginBottom: '1rem' }}>
                Designed for stage quizzes, classrooms, and auditorium events where the quiz master controls every beat:
                questions never auto-advance without clicking <strong>NEXT</strong>, registration opens or locks on demand,
                and mobile buzzers lock automatically when the synchronized timer hits zero.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '0.85rem', marginBottom: '1.1rem' }}>
                <div style={{ padding: '0.85rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: '700', fontSize: '0.92rem', marginBottom: '0.25rem' }}>1. Organizer Control Desk</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>Start/pause/adjust timer, approve or remove candidates, reveal answers, toggle standings, and advance questions.</div>
                </div>
                <div style={{ padding: '0.85rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: '700', fontSize: '0.92rem', marginBottom: '0.25rem' }}>2. Projector Stage Screen</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>High-contrast TV typography displaying questions, images, live countdowns, revealed answers, and podium standings.</div>
                </div>
                <div style={{ padding: '0.85rem', borderRadius: '10px', background: 'var(--surface-2)', border: '1px solid var(--border)' }}>
                  <div style={{ fontWeight: '700', fontSize: '0.92rem', marginBottom: '0.25rem' }}>3. Mobile Buzzer View</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>Supports MCQ, Typed Answer, True/False, Match Pairs, Fill-in-the-Blank, and Image Questions in your phone browser.</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
                <Link to="/live-quiz/create" className="btn-ui btn-ui-primary" style={{ textDecoration: 'none' }}>Host a Live Quiz Show</Link>
                <Link to="/guides#live-quiz" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>Read Host Playbook</Link>
                <Link to="/compare" className="btn-ui btn-ui-ghost" style={{ textDecoration: 'none', border: '1px solid var(--border)' }}>Compare vs Kahoot &amp; Slido</Link>
              </div>
            </Card>
          </section>
        )}
      </div>
    );
  }

  // Case 4: Joined and waiting for organizer approval
  if (participant.status === 'pending') {
    return (
      <div style={{ maxWidth: '520px', margin: '2.5rem auto', padding: '0 1rem' }}>
        <Card className="glass-panel" style={{ padding: '2rem', textAlign: 'center' }}>
          <Hourglass size={40} color="var(--warning)" style={{ margin: '0 auto 0.9rem' }} />
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', marginBottom: '0.5rem' }}>
            Awaiting Quiz Master Approval
          </h1>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.6, marginBottom: '1rem' }}>
            Registered as <strong>{participant.name}</strong> for <strong>{session.title}</strong>. Keep this page open — your screen updates automatically once admitted.
          </p>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.8rem',
              fontWeight: 700,
              color: 'var(--warning)',
              padding: '0.35rem 0.85rem',
              borderRadius: '999px',
              background: 'var(--warning-bg)'
            }}
          >
            <Wifi size={14} /> Connected & Waiting
          </span>
        </Card>
      </div>
    );
  }

  // Case 5: Approved active contestant!
  const remainingMs = computeLiveRemainingMs(session.timer, nowMs);
  const timerRunning = session.timer?.status === 'running';
  const isQuestionOpen = session.status === 'question' && timerRunning && remainingMs > 0;
  const curQ = session.currentQuestion;
  const reveal = session.revealedAnswer;

  const hasAnsweredCurrent =
    Boolean(submittedByQ[currentQIndex]) ||
    participant.lastSubmittedQ === currentQIndex;
  const localSubmission = submittedByQ[currentQIndex];
  const canSubmitAgain = !hasAnsweredCurrent || Boolean(session.allowMultipleSubmissions);
  const showLeaderboard = Boolean(session.showLeaderboard) || session.status === 'ended';
  const leaderboard = Array.isArray(session.leaderboard) ? session.leaderboard : [];

  return (
    <div style={{ maxWidth: '640px', margin: '0 auto', padding: '1rem 1rem 3.5rem', display: 'grid', gap: '1rem' }}>
      {/* Mobile Header Pill */}
      <Card className="glass-panel" style={{ padding: '0.9rem 1.1rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', flexWrap: 'wrap' }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--primary-text)', textTransform: 'uppercase', letterSpacing: '0.07em', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Radio size={13} /> {session.title}
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', marginTop: '0.15rem' }}>
              {participant.name}
              {participant.identifier && (
                <span style={{ color: 'var(--text-muted)', fontSize: '0.8rem', marginLeft: '0.4rem' }}>
                  #{participant.identifier}
                </span>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            {currentQIndex >= 0 && (
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.82rem',
                  fontWeight: 800,
                  padding: '0.3rem 0.65rem',
                  borderRadius: '999px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)'
                }}
              >
                Q{currentQIndex + 1}/{session.totalQuestions}
              </span>
            )}
            <span
              data-testid="candidate-live-sync-badge"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.3rem',
                fontSize: '0.74rem',
                fontWeight: 800,
                padding: '0.3rem 0.6rem',
                borderRadius: '999px',
                background: 'var(--success-bg)',
                color: 'var(--success)'
              }}
            >
              <Wifi size={12} /> LIVE
            </span>
          </div>
        </div>
      </Card>

      {/* Lobby View */}
      {session.status === 'lobby' && (
        <Card className="glass-panel" style={{ padding: '2rem 1.35rem', textAlign: 'center' }}>
          <Clock size={38} color="var(--primary-text)" style={{ margin: '0 auto 0.85rem' }} />
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', marginBottom: '0.5rem' }}>
            You Are On The Contestant Roster!
          </h2>
          <p style={{ color: 'var(--text-secondary)', lineHeight: 1.55, margin: '0 auto 1rem', maxWidth: '420px' }}>
            Keep your phone awake. Question 1 will appear here automatically as soon as the quiz master starts the show.
          </p>
          <span
            style={{
              fontSize: '0.8rem',
              fontWeight: 700,
              padding: '0.32rem 0.85rem',
              borderRadius: '999px',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              color: 'var(--text-secondary)'
            }}
          >
            {session.registrationStatus === 'open' ? 'Registration Open' : 'Registration Closed — Standby'}
          </span>
        </Card>
      )}

      {/* Active Question / Locked / Revealed View */}
      {['question', 'locked', 'revealed'].includes(session.status) && curQ && (
        <Card className="glass-panel" style={{ padding: '1.25rem' }}>
          {/* Synchronized Countdown Strip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.75rem 0.95rem',
              borderRadius: '12px',
              background: 'var(--surface-2)',
              border: remainingMs <= 5000 && timerRunning ? '1px solid var(--danger)' : '1px solid var(--border)',
              marginBottom: '1rem'
            }}
          >
            <span style={{ fontSize: '0.78rem', fontWeight: 800, textTransform: 'uppercase', color: isQuestionOpen ? 'var(--success)' : 'var(--text-muted)' }}>
              {isQuestionOpen
                ? 'ACCEPTING ANSWERS'
                : (session.status === 'question' && session.timer?.status === 'idle'
                    ? 'WAITING FOR CLOCK START'
                    : (session.status === 'question' && session.timer?.status === 'paused'
                        ? 'TIMER PAUSED'
                        : 'SUBMISSIONS CLOSED'))}
            </span>
            <span
              data-testid="candidate-timer-display"
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '1.65rem',
                fontWeight: 900,
                color: remainingMs <= 5000 && timerRunning ? 'var(--danger)' : 'var(--text-primary)'
              }}
            >
              {formatCountdownSec(remainingMs)}
            </span>
          </div>

          <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--primary-text)', textTransform: 'uppercase', marginBottom: '0.4rem' }}>
            {curQ.section || 'Round'} • {curQ.points} {curQ.points === 1 ? 'pt' : 'pts'}
          </div>
          {proctorWarning && (
            <div role="alert" style={{ padding: '0.55rem 0.75rem', marginBottom: '0.75rem', borderRadius: '8px', background: 'var(--warning-bg)', border: '1px solid var(--warning-border)', color: 'var(--warning)', fontSize: '0.8rem', fontWeight: 700 }}>
              {proctorWarning}
            </div>
          )}
          {curQ.type === 'blank' && Array.isArray(curQ.parts) ? (
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem', lineHeight: 1.65, margin: '0 0 1.1rem' }}>
              {curQ.parts.map((part, pIdx) => (
                <React.Fragment key={pIdx}>
                  <span>{part}</span>
                  {pIdx < (curQ.blankCount || 0) && (
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '0.08rem 0.5rem',
                        margin: '0 0.2rem',
                        borderRadius: '6px',
                        background: reveal?.blanks ? 'var(--success-bg)' : 'var(--primary-glow)',
                        border: `1px solid ${reveal?.blanks ? 'var(--success)' : 'var(--primary)'}`,
                        color: reveal?.blanks ? 'var(--success)' : 'var(--primary-text)',
                        fontSize: '0.88em',
                        fontWeight: 800
                      }}
                    >
                      {reveal?.blanks?.[pIdx] ? reveal.blanks[pIdx] : `[#${pIdx + 1}]`}
                    </span>
                  )}
                </React.Fragment>
              ))}
            </h2>
          ) : (
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', lineHeight: 1.4, margin: '0 0 1.1rem' }}>
              {curQ.question}
            </h2>
          )}

          {curQ.imageUrl && (
            <div style={{ marginBottom: '1rem', display: 'flex', justifyContent: 'center' }}>
              <QuizQuestionImage imageUrl={curQ.imageUrl} maxHeight="200px" />
            </div>
          )}

          {/* Answer Input Area */}
          {curQ.type === 'text' ? (
            <div style={{ marginBottom: '1rem' }}>
              <Input
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                disabled={!isQuestionOpen || !canSubmitAgain || submitting}
                placeholder={isQuestionOpen ? 'Type your answer...' : 'Answering is closed'}
                data-testid="candidate-text-answer-input"
              />
              {session.status === 'revealed' && reveal?.correctAnswer && (
                <div style={{ marginTop: '0.75rem', padding: '0.8rem 0.95rem', borderRadius: '10px', background: 'var(--success-bg)', border: '1px solid var(--success)' }}>
                  <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--success)', display: 'block' }}>
                    ACCEPTED ANSWER{Array.isArray(reveal.acceptedAnswers) && reveal.acceptedAnswers.length > 1 ? 'S' : ''}
                  </span>
                  <strong>{reveal.correctAnswer}</strong>
                </div>
              )}
            </div>
          ) : curQ.type === 'tf' ? (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1rem' }}>
              {[
                { label: 'True', val: true, keyLetter: 'T' },
                { label: 'False', val: false, keyLetter: 'F' }
              ].map((item) => {
                const isPicked =
                  selectedBool === item.val ||
                  (selectedBool === null && localSubmission?.answer === item.val);
                const isRevealedCorrect =
                  session.status === 'revealed' && reveal?.correctAnswerBool === item.val;
                const isRevealedWrongPick =
                  session.status === 'revealed' &&
                  reveal &&
                  reveal.correctAnswerBool !== item.val &&
                  localSubmission?.answer === item.val;

                return (
                  <button
                    key={item.label}
                    type="button"
                    disabled={!isQuestionOpen || !canSubmitAgain || submitting}
                    onClick={() => setSelectedBool(item.val)}
                    data-testid={`candidate-tf-${item.label.toLowerCase()}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.6rem',
                      minHeight: '64px',
                      padding: '1rem',
                      borderRadius: '12px',
                      fontWeight: 800,
                      fontSize: '1.1rem',
                      cursor: isQuestionOpen && canSubmitAgain ? 'pointer' : 'default',
                      border: isRevealedCorrect
                        ? '2px solid var(--success)'
                        : (isRevealedWrongPick
                            ? '2px solid var(--danger)'
                            : (isPicked ? '2px solid var(--primary)' : '1px solid var(--border)')),
                      background: isRevealedCorrect
                        ? 'var(--success-bg)'
                        : (isRevealedWrongPick
                            ? 'var(--danger-bg)'
                            : (isPicked ? 'var(--primary-glow)' : 'var(--surface-2)')),
                      color: 'var(--text-primary)',
                      opacity: !isQuestionOpen && !isPicked && !isRevealedCorrect ? 0.65 : 1
                    }}
                  >
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          ) : curQ.type === 'match' ? (
            <div style={{ display: 'grid', gap: '0.65rem', marginBottom: '1rem' }}>
              {(curQ.leftItems || []).map((leftLabel, pIdx) => {
                const currentVal = Array.isArray(localSubmission?.answer) && !isQuestionOpen
                  ? (localSubmission.answer[pIdx] || '')
                  : (matchAnswers[pIdx] || '');
                const expectedPair = reveal?.pairs?.[pIdx];
                return (
                  <div
                    key={pIdx}
                    style={{
                      padding: '0.75rem 0.9rem',
                      borderRadius: '12px',
                      background: 'var(--surface-2)',
                      border: expectedPair
                        ? (String(currentVal).trim().toLowerCase() === String(expectedPair.right).trim().toLowerCase()
                            ? '1.5px solid var(--success)'
                            : '1.5px solid var(--danger)')
                        : '1px solid var(--border)',
                      display: 'grid',
                      gap: '0.45rem'
                    }}
                  >
                    <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                      {pIdx + 1}. {leftLabel}
                    </div>
                    <select
                      className="select-ui"
                      disabled={!isQuestionOpen || !canSubmitAgain || submitting}
                      aria-label={`Select match for ${leftLabel}`}
                      value={currentVal}
                      onChange={(e) => {
                        const next = Array.from({ length: (curQ.leftItems || []).length }, (_, idx) => matchAnswers[idx] || '');
                        next[pIdx] = e.target.value;
                        setMatchAnswers(next);
                      }}
                      data-testid={`candidate-match-select-${pIdx}`}
                    >
                      <option value="">Choose matching item...</option>
                      {(curQ.rightOptions || []).map((opt, rIdx) => (
                        <option key={rIdx} value={opt}>{opt}</option>
                      ))}
                    </select>
                    {expectedPair && (
                      <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--success)' }}>
                        Match: {expectedPair.right}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : curQ.type === 'blank' ? (
            <div style={{ display: 'grid', gap: '0.65rem', marginBottom: '1rem' }}>
              {Array.from({ length: Number(curQ.blankCount) || 0 }, (_, bIdx) => {
                const currentVal = Array.isArray(localSubmission?.answer) && !isQuestionOpen
                  ? (localSubmission.answer[bIdx] || '')
                  : (blankAnswers[bIdx] || '');
                return (
                  <div key={bIdx}>
                    <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                      Blank #{bIdx + 1}
                    </label>
                    <Input
                      disabled={!isQuestionOpen || !canSubmitAgain || submitting}
                      value={currentVal}
                      onChange={(e) => {
                        const next = Array.from({ length: Number(curQ.blankCount) || 0 }, (_, idx) => blankAnswers[idx] || '');
                        next[bIdx] = e.target.value;
                        setBlankAnswers(next);
                      }}
                      placeholder={`Enter word for Blank #${bIdx + 1}...`}
                      data-testid={`candidate-blank-input-${bIdx}`}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div style={{ display: 'grid', gap: '0.65rem', marginBottom: '1rem' }}>
              {(curQ.options || []).map((opt, idx) => {
                const isPicked =
                  selectedOption === idx ||
                  (selectedOption === null && localSubmission?.answer === idx);
                const isRevealedCorrect =
                  session.status === 'revealed' && reveal?.correctOptionIndex === idx;
                const isRevealedWrongPick =
                  session.status === 'revealed' &&
                  reveal &&
                  reveal.correctOptionIndex !== idx &&
                  localSubmission?.answer === idx;

                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={!isQuestionOpen || !canSubmitAgain || submitting}
                    onClick={() => setSelectedOption(idx)}
                    data-testid={`candidate-option-${idx}`}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.8rem',
                      width: '100%',
                      minHeight: '56px',
                      padding: '0.85rem 1rem',
                      borderRadius: '12px',
                      textAlign: 'left',
                      cursor: isQuestionOpen && canSubmitAgain ? 'pointer' : 'default',
                      border: isRevealedCorrect
                        ? '2px solid var(--success)'
                        : (isRevealedWrongPick
                            ? '2px solid var(--danger)'
                            : (isPicked ? '2px solid var(--primary)' : '1px solid var(--border)')),
                      background: isRevealedCorrect
                        ? 'var(--success-bg)'
                        : (isRevealedWrongPick
                            ? 'var(--danger-bg)'
                            : (isPicked ? 'var(--primary-glow)' : 'var(--surface-2)')),
                      color: 'var(--text-primary)',
                      opacity: !isQuestionOpen && !isPicked && !isRevealedCorrect ? 0.65 : 1
                    }}
                  >
                    <span
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '8px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 900,
                        fontFamily: 'var(--font-mono)',
                        flexShrink: 0,
                        background: isRevealedCorrect
                          ? 'var(--success)'
                          : (isPicked ? 'var(--primary)' : 'var(--surface)'),
                        color: isRevealedCorrect || isPicked ? '#fff' : 'var(--text-primary)'
                      }}
                    >
                      {OPTION_LETTERS[idx] || idx + 1}
                    </span>
                    <span style={{ fontWeight: 600, fontSize: '1rem', overflowWrap: 'anywhere' }}>{opt}</span>
                  </button>
                );
              })}
            </div>
          )}

          {submitError && (
            <div style={{ color: 'var(--danger)', fontSize: '0.86rem', fontWeight: 600, marginBottom: '0.8rem' }}>
              {submitError}
            </div>
          )}

          {/* Confirmation / Submit Action */}
          {hasAnsweredCurrent && !session.allowMultipleSubmissions ? (
            <div
              data-testid="candidate-answer-confirmed"
              style={{
                padding: '0.9rem 1rem',
                borderRadius: '12px',
                background: 'var(--success-bg)',
                border: '1px solid var(--success)',
                color: 'var(--success)',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem'
              }}
            >
              <CheckCircle2 size={18} />
              <span>
                Answer submitted
                {typeof localSubmission?.answer === 'number'
                  ? ` (Choice ${OPTION_LETTERS[localSubmission.answer]})`
                  : (typeof localSubmission?.answer === 'boolean'
                      ? ` (${localSubmission.answer ? 'True' : 'False'})`
                      : '')}!
                {session.status !== 'revealed' && ' Result stays hidden until the quiz master reveals it.'}
              </span>
            </div>
          ) : (
            <Button
              variant="primary"
              disabled={!isQuestionOpen || submitting}
              onClick={handleAnswerSubmit}
              data-testid="candidate-submit-answer-btn"
              style={{ width: '100%', padding: '0.85rem', fontSize: '1rem', fontWeight: 800 }}
            >
              <Send size={16} />
              {submitting ? 'Submitting...' : (hasAnsweredCurrent ? 'Update Submitted Answer' : 'Submit Answer')}
            </Button>
          )}
        </Card>
      )}

      {/* Ended Card */}
      {session.status === 'ended' && (
        <Card className="glass-panel" style={{ padding: '1.6rem', textAlign: 'center' }}>
          <Award size={40} color="#f59e0b" style={{ margin: '0 auto 0.65rem' }} />
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', marginBottom: '0.35rem' }}>
            Show Complete!
          </h2>
          <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
            Thank you for competing on <strong>{session.title}</strong>.
          </p>
        </Card>
      )}

      {/* Optional Standings Card (strictly shown only when host turns Leaderboard ON or Quiz Ended) */}
      {showLeaderboard && leaderboard.length > 0 && (
        <Card className="glass-panel" style={{ padding: '1.25rem' }} data-testid="candidate-leaderboard-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.85rem' }}>
            <Trophy size={18} color="#f59e0b" />
            <h3 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '1.08rem', fontWeight: 800 }}>
              {session.status === 'ended' ? 'Final Standings' : 'Live Standings'}
            </h3>
          </div>
          <div style={{ display: 'grid', gap: '0.45rem' }}>
            {leaderboard.slice(0, 15).map((row) => {
              const isMe = row.uid === participant.uid;
              return (
                <div
                  key={row.uid}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.6rem 0.85rem',
                    borderRadius: '10px',
                    background: isMe ? 'var(--primary-glow)' : 'var(--surface-2)',
                    border: isMe ? '1px solid var(--primary)' : '1px solid var(--border)'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 900, minWidth: '28px' }}>#{row.rank}</span>
                    <span style={{ fontWeight: isMe ? 800 : 600 }}>
                      {row.name} {isMe && '(You)'}
                    </span>
                  </div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 900, color: 'var(--primary-text)' }}>
                    {row.score} pts
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </div>
  );
};

export default LiveQuizCandidate;
