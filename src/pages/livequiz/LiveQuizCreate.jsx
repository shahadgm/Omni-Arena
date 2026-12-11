import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../../components/ui/Card';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import PageHeader from '../../components/ui/PageHeader';
import { SkeletonCardGrid } from '../../components/ui/Skeleton';
import { toast } from '../../components/ui/Toast';
import TournamentFormatConfig from '../../components/admin/TournamentFormatConfig';
import { authService } from '../../services/db';
import { liveQuizService } from '../../services/liveQuizService';
import {
  Tv, Play, Clock, Users, CheckCircle2, AlertCircle, Monitor, ArrowRight, Sparkles
} from 'lucide-react';

const DEFAULT_LIVE_QUESTIONS = [
  {
    type: 'mcq',
    section: 'Round 1',
    question: '',
    options: ['', '', '', ''],
    correctOptionIndex: 0,
    correctAnswer: '',
    timeLimitSec: 30,
    points: 10
  }
];

const LiveQuizCreate = () => {
  const navigate = useNavigate();
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState('');
  const [title, setTitle] = useState('');
  const [defaultDurationSec, setDefaultDurationSec] = useState(30);
  const [requireApproval, setRequireApproval] = useState(false);
  const [allowMultipleSubmissions, setAllowMultipleSubmissions] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState(DEFAULT_LIVE_QUESTIONS);
  const [bulkText, setBulkText] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [creating, setCreating] = useState(false);
  const [recentSessions, setRecentSessions] = useState([]);

  useEffect(() => {
    let active = true;
    const boot = async () => {
      if (!authService.isAuthenticated() || authService.isGuest()) {
        if (active) {
          setAuthError('Sign in with a registered Member or Administrator account to create and host Live Quiz Shows.');
        }
        return;
      }
      try {
        await authService.refreshAdminClaim();
        const sessions = await liveQuizService.getHostSessions().catch(() => []);
        if (!active) return;
        setRecentSessions(sessions.slice(0, 6));
        setAuthReady(true);
      } catch (err) {
        if (active) setAuthError(err?.message || 'Unable to verify host permissions.');
      }
    };
    boot();
    return () => { active = false; };
  }, []);

  const handleAddQuizQuestion = () => {
    setQuizQuestions((prev) => [
      ...prev,
      {
        type: 'mcq',
        section: prev[prev.length - 1]?.section || 'Round 1',
        question: '',
        options: ['', '', '', ''],
        correctOptionIndex: 0,
        correctAnswer: '',
        timeLimitSec: Number(defaultDurationSec) || 30,
        points: 10
      }
    ]);
  };

  const handleUpdateQuizQuestion = (idx, field, val) => {
    setQuizQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, [field]: val } : q)));
    setFieldErrors((prev) => ({ ...prev, quiz: '' }));
  };

  const handleUpdateQuizOption = (qIdx, optIdx, val) => {
    setQuizQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx) return q;
        const nextOpts = [...(q.options || ['', '', '', ''])];
        nextOpts[optIdx] = val;
        return { ...q, options: nextOpts };
      })
    );
    setFieldErrors((prev) => ({ ...prev, quiz: '' }));
  };

  const handleRemoveQuizQuestion = (idx) => {
    if (quizQuestions.length <= 1) return;
    setQuizQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleBulkImportQuiz = () => {
    if (!bulkText.trim()) return;
    const lines = bulkText.split('\n').filter((l) => l.trim());
    const parsed = [];
    lines.forEach((line) => {
      const cols = line.split('\t').map((c) => c.trim());
      if (cols.length < 4) return;
      const type = cols[0].toLowerCase() === 'text' ? 'text' : 'mcq';
      const section = cols[1] || 'General';
      const question = cols[2] || '';
      if (!question) return;
      if (type === 'text') {
        parsed.push({
          type: 'text',
          section,
          question,
          options: ['', '', '', ''],
          correctOptionIndex: 0,
          correctAnswer: cols[3] || '',
          timeLimitSec: parseInt(cols[4], 10) || Number(defaultDurationSec) || 30,
          points: parseInt(cols[5], 10) || 10
        });
      } else {
        const opts = [cols[3] || '', cols[4] || '', cols[5] || '', cols[6] || ''];
        const correctIdx = Math.max(0, Math.min(3, (parseInt(cols[7], 10) || 1) - 1));
        parsed.push({
          type: 'mcq',
          section,
          question,
          options: opts,
          correctOptionIndex: correctIdx,
          correctAnswer: '',
          timeLimitSec: parseInt(cols[8], 10) || Number(defaultDurationSec) || 30,
          points: parseInt(cols[9], 10) || 10
        });
      }
    });

    if (parsed.length === 0) {
      toast.error('No valid TSV quiz rows matched the expected format.');
      return;
    }

    setQuizQuestions((prev) => {
      const hasOnlyBlankFirst = prev.length === 1 && !prev[0].question.trim();
      return hasOnlyBlankFirst ? parsed : [...prev, ...parsed];
    });
    setBulkText('');
    setFieldErrors((prev) => ({ ...prev, quiz: '' }));
    toast.success(`Imported ${parsed.length} question${parsed.length === 1 ? '' : 's'}.`);
  };

  const handleCreateLiveQuiz = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!title.trim()) errs.title = 'Show title is required.';
    for (let i = 0; i < quizQuestions.length; i++) {
      const q = quizQuestions[i];
      if (!q.question || !q.question.trim()) {
        errs.quiz = `Question ${i + 1} needs a question prompt.`;
        break;
      }
      if (q.type === 'text') {
        if (!q.correctAnswer || !q.correctAnswer.trim()) {
          errs.quiz = `Question ${i + 1} needs an expected exact answer.`;
          break;
        }
      } else if ((q.options || []).some((o) => !String(o || '').trim())) {
        errs.quiz = `Question ${i + 1} requires all 4 MCQ answer options.`;
        break;
      }
    }

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setCreating(true);
    try {
      const created = await liveQuizService.createSession({
        title: title.trim(),
        defaultDurationSec: Number(defaultDurationSec) || 30,
        requireApproval,
        allowMultipleSubmissions,
        questions: quizQuestions
      });
      toast.success(`Live Show "${created.title}" created! Join code: ${created.joinCode}`);
      navigate(`/live-quiz/${created.sessionId}/host`);
    } catch (err) {
      toast.error(err?.message || 'Could not create live quiz session.');
    } finally {
      setCreating(false);
    }
  };

  if (authError) {
    return (
      <div className="container" style={{ maxWidth: '580px', padding: '3rem 1rem' }}>
        <Card style={{ padding: '2rem', textAlign: 'center' }}>
          <div style={{ display: 'inline-flex', padding: '0.75rem', borderRadius: '999px', background: 'var(--danger-bg)', color: 'var(--danger)', marginBottom: '1rem' }}>
            <AlertCircle size={28} />
          </div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', marginBottom: '0.6rem' }}>
            Organizer Sign-In Required
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', marginBottom: '1.5rem', lineHeight: 1.6 }}>
            {authError}
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Button onClick={() => navigate('/?tab=account')}>Sign In as Host</Button>
            <Button variant="secondary" onClick={() => navigate('/live-quiz')}>Join a Live Quiz</Button>
          </div>
        </Card>
      </div>
    );
  }

  if (!authReady) {
    return (
      <div className="container" style={{ maxWidth: '920px', padding: '3rem 1rem' }}>
        <SkeletonCardGrid count={2} />
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: '940px', paddingBottom: '4rem' }}>
      <PageHeader
        backTo="/dashboard"
        backLabel="Back to Dashboard"
        eyebrow="Reality Show Quiz Mode"
        title="Host a Live Stage Quiz Show"
        subtitle="Build questions using the quiz builder, launch a synchronized presenter TV screen, and run real-time rounds for mobile contestants."
        actions={(
          <Button type="button" variant="secondary" size="sm" onClick={() => navigate('/live-quiz')}>
            <Users size={15} /> Candidate Join Screen
          </Button>
        )}
      />

      {recentSessions.length > 0 && (
        <Card style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
          <h2 style={{ fontSize: '1rem', fontWeight: '800', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
            <Tv size={17} color="var(--primary-text)" /> Your Recent Live Quiz Shows
          </h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '0.75rem' }}>
            {recentSessions.map((s) => (
              <div
                key={s.sessionId}
                style={{
                  padding: '0.85rem 1rem',
                  borderRadius: '10px',
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontWeight: '800', fontSize: '0.82rem', color: 'var(--primary-text)' }}>
                    CODE: {s.joinCode}
                  </span>
                  <span className={`status-pill ${s.status === 'ended' ? 'status-pill-ended' : 'status-pill-live'}`}>
                    {s.status === 'lobby' ? 'Lobby' : s.status === 'ended' ? 'Ended' : 'Live'}
                  </span>
                </div>
                <div style={{ fontWeight: '700', fontSize: '0.95rem', color: 'var(--text-primary)' }}>{s.title}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {s.totalQuestions} Qs · {s.participantCount || 0} Contestants
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.25rem' }}>
                  <Button size="sm" onClick={() => navigate(`/live-quiz/${s.sessionId}/host`)} style={{ flex: 1 }}>
                    Control Desk <ArrowRight size={13} />
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => window.open(`/live-quiz/${s.sessionId}/present`, '_blank', 'noopener')}
                    title="Open TV Presentation Screen"
                  >
                    <Monitor size={14} /> TV
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <form onSubmit={handleCreateLiveQuiz}>
        <Card padding="1.75rem" style={{ marginBottom: '1.5rem' }}>
          <div style={{ borderBottom: '1px solid var(--border)', paddingBottom: '1rem', marginBottom: '1.15rem' }}>
            <h2 className="section-heading" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Sparkles size={19} color="var(--gold)" /> Live Show Settings
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0.25rem 0 0 0' }}>
              Configure show branding, default countdown duration, participant verification, and answer rules.
            </p>
          </div>

          <div className="responsive-2col" style={{ gap: '1rem', marginBottom: '1.15rem' }}>
            <Input
              label="Show / Competition Title"
              placeholder="e.g. Grand Inter-School Quiz Finale"
              value={title}
              onChange={(e) => { setTitle(e.target.value); setFieldErrors((p) => ({ ...p, title: '' })); }}
              error={fieldErrors.title}
              required
            />
            <Input
              type="number"
              min="5"
              max="600"
              label="Default Timer per Question (Seconds)"
              value={defaultDurationSec}
              onChange={(e) => setDefaultDurationSec(Math.max(5, Math.min(600, parseInt(e.target.value, 10) || 30)))}
              required
            />
          </div>

          <div className="responsive-2col" style={{ gap: '0.85rem' }}>
            <label style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.6rem',
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              cursor: 'pointer'
            }}>
              <input
                type="checkbox"
                checked={requireApproval}
                onChange={(e) => setRequireApproval(e.target.checked)}
                style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: 'var(--primary)' }}
              />
              <div>
                <div style={{ fontWeight: '700', fontSize: '0.9rem' }}>Require Manual Approval</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Hold newly joined contestants in a waiting queue until you manually click Approve.
                </div>
              </div>
            </label>

            <label style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.6rem',
              padding: '0.85rem 1rem',
              borderRadius: '10px',
              background: 'var(--surface-2)',
              border: '1px solid var(--border)',
              cursor: 'pointer'
            }}>
              <input
                type="checkbox"
                checked={allowMultipleSubmissions}
                onChange={(e) => setAllowMultipleSubmissions(e.target.checked)}
                style={{ marginTop: '3px', width: '16px', height: '16px', accentColor: 'var(--primary)' }}
              />
              <div>
                <div style={{ fontWeight: '700', fontSize: '0.9rem' }}>Allow Changing Answer</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
                  Permit contestants to update their answer while the question timer is still running.
                </div>
              </div>
            </label>
          </div>
        </Card>

        <TournamentFormatConfig
          gameType="quiz"
          fieldErrors={fieldErrors}
          quizQuestions={quizQuestions}
          onAddQuizQuestion={handleAddQuizQuestion}
          onUpdateQuizQuestion={handleUpdateQuizQuestion}
          onUpdateQuizOption={handleUpdateQuizOption}
          onRemoveQuizQuestion={handleRemoveQuizQuestion}
          bulkText={bulkText}
          setBulkText={setBulkText}
          onBulkImportQuiz={handleBulkImportQuiz}
        />

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.86rem' }}>
            <CheckCircle2 size={16} color="var(--success)" />
            <span>Registration opens automatically with a unique 6-character code once created.</span>
          </div>
          <Button type="submit" disabled={creating} style={{ padding: '0.85rem 1.75rem', fontSize: '1rem' }}>
            <Play size={17} /> {creating ? 'Launching Show Studio...' : 'Create Live Show & Open Control Desk'}
          </Button>
        </div>
      </form>
    </div>
  );
};

export default LiveQuizCreate;
