import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { SkeletonCardGrid } from '../../components/ui/Skeleton';
import QuizQuestionImage from '../../components/quiz/QuizQuestionImage';
import { liveQuizService, computeLiveRemainingMs, formatCountdownSec } from '../../services/liveQuizService';
import {
  Tv, Users, Clock, Trophy, Crown, Award, Maximize2, Minimize2,
  CheckCircle2, Lock, Radio
} from 'lucide-react';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

const LiveQuizPresent = () => {
  const { sessionId } = useParams();
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const unsub = liveQuizService.subscribeSession(
      sessionId,
      (docData) => {
        setSession(docData);
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, [sessionId]);

  useEffect(() => {
    const iv = setInterval(() => setNowMs(Date.now()), 200);
    return () => clearInterval(iv);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = () => {
    try {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch (_e) {}
  };

  if (loading) {
    return (
      <div style={{ minHeight: '100vh', padding: '4rem 2rem', maxWidth: '1100px', margin: '0 auto' }}>
        <SkeletonCardGrid count={2} />
      </div>
    );
  }

  if (!session) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem' }}>
        <div className="glass-panel" style={{ padding: '2.5rem', textAlign: 'center', maxWidth: '520px' }}>
          <Tv size={42} color="var(--primary-text)" style={{ margin: '0 auto 1rem' }} />
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.8rem', marginBottom: '0.5rem' }}>
            Broadcast Feed Not Found
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1rem' }}>
            Verify the presentation screen link from the organizer control desk.
          </p>
        </div>
      </div>
    );
  }

  const remainingMs = computeLiveRemainingMs(session.timer, nowMs);
  const totalDurMs = Math.max(1000, (Number(session.timer?.durationSec) || 30) * 1000);
  const timerPct = Math.min(100, Math.max(0, (remainingMs / totalDurMs) * 100));
  const timerRunning = session.timer?.status === 'running';
  const timerUrgent = timerRunning && remainingMs <= 5000 && remainingMs > 0;
  const leaderboard = Array.isArray(session.leaderboard) ? session.leaderboard : [];
  const showLeaderboardOverlay = Boolean(session.showLeaderboard) || session.status === 'ended';
  const curQ = session.currentQuestion;
  const reveal = session.revealedAnswer;

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'radial-gradient(circle at top center, rgba(99, 102, 241, 0.22) 0%, var(--bg) 52%), var(--bg)',
        color: 'var(--text-primary)',
        display: 'flex',
        flexDirection: 'column',
        padding: 'clamp(1rem, 2.5vw, 2.25rem)',
        boxSizing: 'border-box'
      }}
    >
      {/* Top Broadcast Header */}
      <header style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
        flexWrap: 'wrap',
        marginBottom: '1.5rem'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.45rem',
            padding: '0.45rem 0.9rem',
            borderRadius: '999px',
            background: 'rgba(244, 63, 94, 0.16)',
            border: '1px solid rgba(244, 63, 94, 0.4)',
            color: '#FDA4AF',
            fontWeight: '800',
            fontSize: '0.82rem',
            letterSpacing: '0.06em',
            textTransform: 'uppercase'
          }}>
            <Radio size={14} /> LIVE QUIZ SHOW
          </div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.25rem, 2.2vw, 1.85rem)', fontWeight: '800', margin: 0 }}>
            {session.title}
          </h1>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div style={{
            padding: '0.45rem 0.95rem',
            borderRadius: '10px',
            background: 'var(--surface)',
            border: '1px solid var(--border)',
            fontFamily: 'var(--font-mono)',
            fontWeight: '800',
            fontSize: '0.95rem',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.5rem'
          }}>
            <Users size={16} color="var(--primary-text)" />
            <span>{session.participantCount || 0} Contestants</span>
          </div>

          <div style={{
            padding: '0.45rem 0.95rem',
            borderRadius: '10px',
            background: 'var(--surface)',
            border: '1px solid var(--primary-border)',
            fontFamily: 'var(--font-mono)',
            fontWeight: '800',
            fontSize: '0.95rem',
            letterSpacing: '0.08em'
          }}>
            CODE: <span style={{ color: 'var(--primary-text)' }}>{session.joinCode}</span>
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              color: 'var(--text-primary)',
              borderRadius: '10px',
              padding: '0.5rem 0.7rem',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center'
            }}
          >
            {isFullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
          </button>
        </div>
      </header>

      {/* Main Broadcast Stage */}
      <main style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', maxWidth: '1240px', width: '100%', margin: '0 auto' }}>
        {showLeaderboardOverlay ? (
          <section className="animate-fade-in" style={{ width: '100%' }}>
            <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.4rem 1.1rem',
                borderRadius: '999px',
                background: 'rgba(245, 158, 11, 0.16)',
                border: '1px solid rgba(245, 158, 11, 0.4)',
                color: 'var(--gold)',
                fontWeight: '800',
                letterSpacing: '0.06em',
                fontSize: '0.9rem',
                marginBottom: '0.75rem'
              }}>
                <Trophy size={17} /> {session.status === 'ended' ? 'FINAL COMPETITION STANDINGS' : 'LIVE LEADERBOARD'}
              </div>
              <h2 style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.85rem, 3.6vw, 2.8rem)', margin: 0 }}>
                {session.status === 'ended' ? 'Champions Podium' : 'Current Standings'}
              </h2>
            </div>

            {leaderboard.length === 0 ? (
              <div className="glass-panel" style={{ padding: '3rem', textAlign: 'center', fontSize: '1.2rem', color: 'var(--text-secondary)' }}>
                Contestants have not scored points yet.
              </div>
            ) : (
              <>
                {/* Top 3 Broadcast Podium */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: '1.25rem',
                  marginBottom: '1.75rem'
                }}>
                  {leaderboard.slice(0, 3).map((entry, idx) => {
                    const accent = idx === 0 ? 'var(--gold)' : idx === 1 ? 'var(--silver)' : 'var(--bronze)';
                    return (
                      <div
                        key={entry.uid}
                        style={{
                          background: 'var(--surface)',
                          border: `2px solid ${accent}`,
                          borderRadius: '18px',
                          padding: '1.6rem 1.25rem',
                          textAlign: 'center',
                          boxShadow: idx === 0 ? '0 12px 34px rgba(245, 158, 11, 0.22)' : 'var(--shadow-md)'
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '0.65rem' }}>
                          {idx === 0 ? <Crown size={34} color="var(--gold)" /> : <Award size={28} color={accent} />}
                        </div>
                        <div style={{ fontSize: '0.85rem', fontWeight: '800', color: accent, letterSpacing: '0.06em' }}>
                          RANK #{entry.rank}
                        </div>
                        <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', fontWeight: '800', margin: '0.35rem 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {entry.name}
                        </div>
                        <div className="font-mono-numbers" style={{ fontSize: '2.15rem', fontWeight: '800', color: accent }}>
                          {entry.score} <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary)' }}>pts</span>
                        </div>
                        <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                          {entry.correctCount} correct answers
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Remaining Standings */}
                {leaderboard.length > 3 && (
                  <div style={{
                    background: 'var(--surface)',
                    border: '1px solid var(--border)',
                    borderRadius: '16px',
                    overflow: 'hidden'
                  }}>
                    {leaderboard.slice(3, 12).map((entry) => (
                      <div
                        key={entry.uid}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: '85px 1fr 140px 140px',
                          alignItems: 'center',
                          padding: '0.9rem 1.5rem',
                          borderBottom: '1px solid var(--border)',
                          fontSize: '1.08rem'
                        }}
                      >
                        <span className="font-mono-numbers" style={{ fontWeight: '800', color: 'var(--text-secondary)' }}>
                          #{entry.rank}
                        </span>
                        <span style={{ fontWeight: '700' }}>{entry.name}</span>
                        <span style={{ color: 'var(--text-secondary)', textAlign: 'right' }}>{entry.correctCount} correct</span>
                        <span className="font-mono-numbers" style={{ fontWeight: '800', color: 'var(--primary-text)', textAlign: 'right' }}>
                          {entry.score} pts
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        ) : session.status === 'lobby' || !curQ ? (
          <section className="animate-fade-in" style={{ textAlign: 'center' }}>
            <div style={{
              background: 'var(--surface)',
              border: '2px solid var(--primary-border)',
              borderRadius: '24px',
              padding: 'clamp(2rem, 4vw, 3.5rem)',
              boxShadow: 'var(--shadow-lg)',
              maxWidth: '860px',
              margin: '0 auto'
            }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.45rem 1rem',
                borderRadius: '999px',
                background: session.registrationStatus === 'open' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(245, 158, 11, 0.16)',
                border: `1px solid ${session.registrationStatus === 'open' ? 'rgba(16, 185, 129, 0.45)' : 'rgba(245, 158, 11, 0.45)'}`,
                color: session.registrationStatus === 'open' ? 'var(--success)' : 'var(--warning)',
                fontWeight: '800',
                fontSize: '0.95rem',
                marginBottom: '1.25rem'
              }}>
                {session.registrationStatus === 'open' ? 'REGISTRATION OPEN — JOIN NOW' : 'REGISTRATION CLOSED — STANDBY FOR START'}
              </div>

              <div style={{ fontSize: '1.15rem', color: 'var(--text-secondary)', marginBottom: '0.75rem' }}>
                Enter this code on your mobile phone at <strong style={{ color: 'var(--text-primary)' }}>{window.location.host}/live-quiz</strong>
              </div>

              <div
                className="font-mono-numbers"
                style={{
                  fontSize: 'clamp(3.2rem, 8vw, 5.5rem)',
                  fontWeight: '900',
                  letterSpacing: '0.18em',
                  color: 'var(--primary-text)',
                  background: 'var(--surface-2)',
                  border: '2px solid var(--border)',
                  borderRadius: '18px',
                  padding: '0.85rem 2rem',
                  display: 'inline-block',
                  margin: '0.5rem 0 1.5rem 0'
                }}
              >
                {session.joinCode}
              </div>

              <div style={{ display: 'flex', justifyContent: 'center', gap: '2rem', flexWrap: 'wrap', color: 'var(--text-secondary)', fontSize: '1.1rem' }}>
                <span><strong style={{ color: 'var(--text-primary)' }}>{session.totalQuestions}</strong> Questions</span>
                <span><strong style={{ color: 'var(--success)' }}>{session.participantCount || 0}</strong> Joined Contestants</span>
                <span><strong style={{ color: 'var(--text-primary)' }}>{session.defaultDurationSec}s</strong> Default Clock</span>
              </div>
            </div>
          </section>
        ) : (
          <section className="animate-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* Question Stage Top Strip */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <span style={{
                  padding: '0.45rem 1rem',
                  borderRadius: '10px',
                  background: 'var(--primary-solid)',
                  color: '#FFFFFF',
                  fontWeight: '800',
                  fontSize: '1rem'
                }}>
                  QUESTION {curQ.index + 1} OF {session.totalQuestions}
                </span>
                <span style={{
                  padding: '0.45rem 0.9rem',
                  borderRadius: '10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  fontWeight: '700',
                  color: 'var(--text-secondary)',
                  fontSize: '0.95rem'
                }}>
                  {curQ.section} · {curQ.points} pts
                </span>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
                <div style={{
                  padding: '0.45rem 1rem',
                  borderRadius: '10px',
                  background: 'var(--surface)',
                  border: '1px solid var(--border)',
                  fontWeight: '700',
                  fontSize: '1rem'
                }}>
                  <span className="font-mono-numbers" style={{ color: 'var(--success)' }}>{session.answerCountForCurrentQ || 0}</span>
                  <span style={{ color: 'var(--text-secondary)' }}> / {session.participantCount || 0} Answered</span>
                </div>

                <div
                  className="font-mono-numbers"
                  style={{
                    padding: '0.5rem 1.25rem',
                    borderRadius: '14px',
                    background: timerUrgent || session.timer?.status === 'expired' ? 'var(--danger-bg)' : 'var(--surface)',
                    border: `2px solid ${timerUrgent || session.timer?.status === 'expired' ? 'var(--danger)' : timerRunning ? 'var(--primary)' : 'var(--border)'}`,
                    color: timerUrgent || session.timer?.status === 'expired' ? 'var(--danger)' : 'var(--text-primary)',
                    fontSize: 'clamp(1.6rem, 3vw, 2.35rem)',
                    fontWeight: '900',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.55rem',
                    minWidth: '130px',
                    justifyContent: 'center'
                  }}
                >
                  <Clock size={26} />
                  {session.timer?.status === 'idle'
                    ? formatCountdownSec((curQ.timeLimitSec || 30) * 1000)
                    : formatCountdownSec(remainingMs)}
                </div>
              </div>
            </div>

            {/* Countdown Progress Rail */}
            <div style={{ height: '10px', borderRadius: '999px', background: 'var(--surface-2)', overflow: 'hidden', border: '1px solid var(--border)' }}>
              <div style={{
                width: `${session.timer?.status === 'idle' ? 100 : timerPct}%`,
                height: '100%',
                background: timerUrgent ? 'var(--danger)' : 'linear-gradient(90deg, var(--primary), var(--disc-typing))',
                transition: 'width 0.2s linear'
              }} />
            </div>

            {/* Massive Question Card */}
            <div style={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '20px',
              padding: 'clamp(1.75rem, 3.5vw, 3rem)',
              boxShadow: 'var(--shadow-lg)'
            }}>
              {curQ.type === 'blank' && Array.isArray(curQ.parts) ? (
                <h2 style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(1.55rem, 3vw, 2.45rem)',
                  fontWeight: '800',
                  lineHeight: 1.5,
                  margin: 0
                }}>
                  {curQ.parts.map((part, pIdx) => (
                    <React.Fragment key={pIdx}>
                      <span>{part}</span>
                      {pIdx < (curQ.blankCount || 0) && (
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '0.12rem 0.75rem',
                            margin: '0 0.35rem',
                            borderRadius: '10px',
                            border: `2px solid ${reveal?.blanks ? 'var(--success)' : 'var(--primary)'}`,
                            background: reveal?.blanks ? 'rgba(16, 185, 129, 0.18)' : 'var(--primary-subtle)',
                            color: reveal?.blanks ? 'var(--success)' : 'var(--primary-text)',
                            fontSize: '0.9em',
                            verticalAlign: 'baseline'
                          }}
                        >
                          {reveal?.blanks?.[pIdx] ? reveal.blanks[pIdx] : `Blank ${pIdx + 1}`}
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </h2>
              ) : (
                <h2 style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(1.65rem, 3.3vw, 2.65rem)',
                  fontWeight: '800',
                  lineHeight: 1.3,
                  margin: 0
                }}>
                  {curQ.question}
                </h2>
              )}

              {curQ.imageUrl && (
                <div style={{ marginTop: '1.25rem', display: 'flex', justifyContent: 'center' }}>
                  <QuizQuestionImage imageUrl={curQ.imageUrl} maxHeight="36vh" allowZoom={false} />
                </div>
              )}

              {session.status === 'locked' && (
                <div style={{
                  marginTop: '1.25rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 1rem',
                  borderRadius: '10px',
                  background: 'var(--warning-bg)',
                  border: '1px solid var(--warning-border)',
                  color: 'var(--warning)',
                  fontWeight: '800',
                  fontSize: '0.98rem'
                }}>
                  <Lock size={17} /> Submissions Locked — Awaiting Answer Reveal
                </div>
              )}

              {session.timer?.status === 'idle' && session.status === 'question' && (
                <div style={{
                  marginTop: '1.25rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.5rem 1rem',
                  borderRadius: '10px',
                  background: 'var(--primary-subtle)',
                  border: '1px solid var(--primary-border)',
                  color: 'var(--primary-text)',
                  fontWeight: '700',
                  fontSize: '0.95rem'
                }}>
                  <Clock size={17} /> Ready — Quiz Master will start countdown
                </div>
              )}
            </div>

            {/* Stage Options by Question Type */}
            {curQ.type === 'text' ? (
              <div style={{
                background: reveal ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface)',
                border: `2px solid ${reveal ? 'var(--success)' : 'var(--border)'}`,
                borderRadius: '18px',
                padding: '1.75rem 2rem',
                textAlign: 'center'
              }}>
                {reveal ? (
                  <>
                    <div style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--success)', letterSpacing: '0.06em', marginBottom: '0.4rem' }}>
                      ACCEPTED ANSWER{Array.isArray(reveal.acceptedAnswers) && reveal.acceptedAnswers.length > 1 ? 'S' : ''}
                    </div>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: 'clamp(1.6rem, 3vw, 2.4rem)', fontWeight: '800' }}>
                      {reveal.correctAnswer}
                    </div>
                    <div style={{ marginTop: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
                      {reveal.stats?.correctCount || 0} of {reveal.stats?.totalSubmitted || 0} contestants answered correctly
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: '1.2rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
                    Contestants are typing their answers on their mobile devices...
                  </div>
                )}
              </div>
            ) : curQ.type === 'match' ? (
              reveal?.pairs ? (
                <div style={{
                  background: 'rgba(16, 185, 129, 0.12)',
                  border: '2px solid var(--success)',
                  borderRadius: '18px',
                  padding: '1.5rem 2rem',
                  display: 'grid',
                  gap: '0.75rem'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <span style={{ fontSize: '0.9rem', fontWeight: '800', color: 'var(--success)', letterSpacing: '0.06em' }}>
                      CORRECT MATCHES
                    </span>
                    <span style={{ fontSize: '0.95rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                      {reveal.stats?.correctCount || 0} of {reveal.stats?.totalSubmitted || 0} solved all pairs
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '0.8rem' }}>
                    {reveal.pairs.map((p, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', padding: '1rem 1.25rem', borderRadius: '12px', background: 'var(--surface)', border: '1px solid var(--success)', fontSize: '1.2rem', fontWeight: 700 }}>
                        <span>{p.left}</span>
                        <span style={{ color: 'var(--success)' }}>→</span>
                        <span style={{ color: 'var(--success)' }}>{p.right}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1.25rem' }}>
                  <div style={{ display: 'grid', gap: '0.75rem' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>ITEMS</div>
                    {(curQ.leftItems || []).map((item, idx) => (
                      <div key={idx} style={{ padding: '1.15rem 1.35rem', borderRadius: '14px', background: 'var(--surface)', border: '1px solid var(--border)', fontSize: '1.3rem', fontWeight: 700 }}>
                        {idx + 1}. {item}
                      </div>
                    ))}
                  </div>
                  <div style={{ display: 'grid', gap: '0.75rem' }}>
                    <div style={{ fontSize: '0.85rem', fontWeight: 800, color: 'var(--text-muted)', letterSpacing: '0.06em' }}>MIXED-UP MATCHES</div>
                    {(curQ.rightOptions || []).map((opt, idx) => (
                      <div key={idx} style={{ padding: '1.15rem 1.35rem', borderRadius: '14px', background: 'var(--surface-2)', border: '1px solid var(--border)', fontSize: '1.3rem', fontWeight: 700 }}>
                        {OPTION_LETTERS[idx] || idx + 1}. {opt}
                      </div>
                    ))}
                  </div>
                </div>
              )
            ) : curQ.type === 'blank' ? (
              <div style={{
                background: reveal ? 'rgba(16, 185, 129, 0.14)' : 'var(--surface)',
                border: `2px solid ${reveal ? 'var(--success)' : 'var(--border)'}`,
                borderRadius: '18px',
                padding: '1.5rem 2rem',
                textAlign: 'center'
              }}>
                {reveal ? (
                  <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--success)' }}>
                    {reveal.stats?.correctCount || 0} of {reveal.stats?.totalSubmitted || 0} contestants filled all blanks accurately!
                  </div>
                ) : (
                  <div style={{ fontSize: '1.2rem', color: 'var(--text-secondary)', fontWeight: '600' }}>
                    Contestants are filling in {curQ.blankCount || 1} blank{(curQ.blankCount || 1) === 1 ? '' : 's'} on their mobile devices...
                  </div>
                )}
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.15rem' }}>
                {(curQ.options || []).map((opt, idx) => {
                  const isCorrect = Boolean(reveal && reveal.correctOptionIndex === idx);
                  const isDimmed = Boolean(reveal && reveal.correctOptionIndex !== idx);
                  const count = reveal?.stats?.optionCounts?.[idx] ?? null;
                  const totalSub = Math.max(1, reveal?.stats?.totalSubmitted || 0);
                  const pct = count !== null && reveal?.stats?.totalSubmitted > 0
                    ? Math.round((count / totalSub) * 100)
                    : null;

                  return (
                    <div
                      key={idx}
                      style={{
                        background: isCorrect ? 'rgba(16, 185, 129, 0.18)' : 'var(--surface)',
                        border: `2px solid ${isCorrect ? 'var(--success)' : 'var(--border)'}`,
                        borderRadius: '16px',
                        padding: '1.35rem 1.5rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        opacity: isDimmed ? 0.52 : 1,
                        transition: 'all 0.25s ease',
                        boxShadow: isCorrect ? '0 8px 28px rgba(16, 185, 129, 0.25)' : 'var(--shadow-sm)'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', minWidth: 0 }}>
                        <span style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '10px',
                          background: isCorrect ? 'var(--success)' : 'var(--surface-2)',
                          color: isCorrect ? '#FFFFFF' : 'var(--primary-text)',
                          border: `1px solid ${isCorrect ? 'var(--success)' : 'var(--border)'}`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: '900',
                          fontSize: '1.25rem',
                          flexShrink: 0
                        }}>
                          {OPTION_LETTERS[idx] || idx + 1}
                        </span>
                        <span style={{ fontSize: 'clamp(1.15rem, 2vw, 1.55rem)', fontWeight: '700', lineHeight: 1.3 }}>
                          {opt}
                        </span>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexShrink: 0 }}>
                        {pct !== null && (
                          <span className="font-mono-numbers" style={{ fontSize: '1rem', fontWeight: '800', color: isCorrect ? 'var(--success)' : 'var(--text-secondary)' }}>
                            {count} ({pct}%)
                          </span>
                        )}
                        {isCorrect && <CheckCircle2 size={28} color="var(--success)" />}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

export default LiveQuizPresent;
