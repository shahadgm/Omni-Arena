import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import { SkeletonCardGrid } from '../components/ui/Skeleton';
import EmptyState from '../components/ui/EmptyState';
import {
  Trophy, Zap, Gamepad2, Shield, Lock, User, AlertCircle, UserPlus,
  Keyboard, HelpCircle, MapPin, Sparkles, ChevronDown, ChevronRight,
  Award, Calendar, ArrowRight, CheckCircle2, Globe, Radio
} from 'lucide-react';
import { sessionService } from '../services/session';
import { getPrefetchHandlers, prefetchRoute } from '../utils/routePrefetch';

function readCachedPublicTournamentsSync() {
  try {
    const raw = sessionStorage.getItem('omni_tournaments_cache_v1') || localStorage.getItem('omni_tournaments_swr_v1');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.data)) return null;
    if (Date.now() - (parsed.ts || 0) > 15 * 60 * 1000) return null;
    const now = Date.now();
    return parsed.data
      .filter(t => !t.isPrivate && new Date(t.endTime).getTime() >= now)
      .sort((a, b) => {
        const aLive = new Date(a.startTime).getTime() <= now ? 0 : 1;
        const bLive = new Date(b.startTime).getTime() <= now ? 0 : 1;
        if (aLive !== bLive) return aLive - bLive;
        return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
      })
      .slice(0, 3);
  } catch (_e) {
    return null;
  }
}

const FAQS = [
  {
    q: 'What is Omni Arena?',
    a: 'Omni Arena is a free online multi-discipline educational and competitive gaming platform combining speed typing sprints, interactive geography map quizzes, crosswords, and live trivia shows with real-time leaderboards.'
  },
  {
    q: 'What disciplines are supported on Omni Arena?',
    a: 'Compete in speed typing sprints across English, Arabic, and Nastaliq Urdu (including Blind Typing exams); host Reality Show live quizzes or timed knowledge quizzes; test India and world geography on interactive vector maps; or solve intersecting crossword grids.'
  },
  {
    q: 'Is Omni Arena free to play online?',
    a: 'Yes. Omni Arena is 100% free to access and play online. Jump straight into practice arenas as a guest contestant, or sign in to save personal match history and host tournaments.'
  },
  {
    q: 'How do I join or host a private tournament?',
    a: 'Registered members and organizers can create custom tournaments from the Host builder to generate a unique 6-character alphanumeric room code. Contestants enter that room code on the Dashboard to join timed events.'
  }
];

const DISCIPLINES = [
  {
    to: '/typing',
    badgeClass: 'badge-disc-typing',
    badgeText: 'Speed & Blind Typing',
    icon: <Keyboard size={22} color="var(--disc-typing)" />,
    title: 'Typing Sprint & Blind Typing Exams',
    desc: 'English, Arabic, and Nastaliq Urdu typing sprints plus secure organizer-only Blind Typing printed-passage examinations.',
    cta: 'Explore Typing Arena'
  },
  {
    to: '/live-quiz',
    badgeClass: 'badge-disc-quiz',
    badgeText: 'Reality Show Live',
    icon: <Radio size={22} color="var(--disc-quiz)" />,
    title: 'Reality Show Live Quiz Mode',
    desc: 'Host TV-stage trivia with a projector presentation view, phone buzzers, manual NEXT control, live timer adjustments, and registration gates.',
    cta: 'Open Live Quiz Hub'
  },
  {
    to: '/arena/practice-quiz-gk',
    badgeClass: 'badge-disc-quiz',
    badgeText: 'Multi-Format Quiz',
    icon: <HelpCircle size={22} color="var(--disc-quiz)" />,
    title: 'Knowledge Quiz Arena',
    desc: 'High-speed timed MCQs, Typed Answers, True/False, Match Pairs, Fill-in-the-Blank, and Image Questions with organizer review.',
    cta: 'Launch Practice Quiz'
  },
  {
    to: '/geography',
    badgeClass: 'badge-disc-map',
    badgeText: 'Geography',
    icon: <MapPin size={22} color="var(--disc-map)" />,
    title: 'India & World Map Trivia',
    desc: 'Interactive vector basemaps covering Indian states, 60 major cities, heritage landmarks, countries, and physical geography.',
    cta: 'Explore Map Arena'
  },
  {
    to: '/crossword',
    badgeClass: 'badge-disc-crossword',
    badgeText: 'Crossword Arena',
    icon: <Sparkles size={22} color="var(--disc-crossword)" />,
    title: 'Interactive Crosswords',
    desc: 'Generate or solve custom intersecting Across and Down word grids with reading-order clues and server-verified scoring.',
    cta: 'Open Crossword Arena'
  }
];

const LandingPage = () => {
  const [tab, setTab] = useState('contestant'); // 'contestant' | 'account'
  const [accountMode, setAccountMode] = useState('login'); // 'login' | 'register'
  const [openFaq, setOpenFaq] = useState(null);
  const [activeSession, setActiveSession] = useState(() => sessionService.getCurrentUser());
  const initialCachedComps = React.useMemo(() => readCachedPublicTournamentsSync(), []);
  const [publicCompetitions, setPublicCompetitions] = useState(() => initialCachedComps || []);
  const [competitionsLoaded, setCompetitionsLoaded] = useState(() => initialCachedComps !== null);

  // Contestant entry state
  const [contestantId, setContestantId] = useState('');

  // Account login/register state
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  const toggleFaq = (idx) => setOpenFaq(prev => prev === idx ? null : idx);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'account') {
      setTab('account');
      if (params.get('mode') === 'register') {
        setAccountMode('register');
      } else if (params.get('mode') === 'login') {
        setAccountMode('login');
      }
    }
    setActiveSession(sessionService.getCurrentUser());
  }, [location.search]);

  useEffect(() => {
    let cancelled = false;
    const loadPublicTournaments = async () => {
      try {
        const { dbService } = await import('../services/db');
        const all = await dbService.getTournaments();
        if (cancelled) return;
        const now = Date.now();
        const visible = (all || [])
          .filter(t => !t.isPrivate && new Date(t.endTime).getTime() >= now)
          .sort((a, b) => {
            const aLive = new Date(a.startTime).getTime() <= now ? 0 : 1;
            const bLive = new Date(b.startTime).getTime() <= now ? 0 : 1;
            if (aLive !== bLive) return aLive - bLive;
            return new Date(a.startTime).getTime() - new Date(b.startTime).getTime();
          })
          .slice(0, 3);
        setPublicCompetitions(visible);
      } catch (_err) {
        // Non-blocking homepage preview
      } finally {
        if (!cancelled) setCompetitionsLoaded(true);
      }
    };
    loadPublicTournaments();
    return () => { cancelled = true; };
  }, []);

  const handleTabKeyDown = (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      setTab(prev => (prev === 'contestant' ? 'account' : 'contestant'));
      setError('');
    }
  };

  const handleContestantEnter = async (e) => {
    e.preventDefault();
    setError('');
    const cleanId = contestantId.trim();
    if (cleanId.length < 2) {
      setError('Please enter a valid Name or Admission Number (min 2 characters).');
      return;
    }

    setLoading(true);
    prefetchRoute('/dashboard');
    try {
      const { authService } = await import('../services/db');
      const avail = await authService.checkContestantAvailability(cleanId);
      if (avail.isBanned) {
        setError(`Access Denied: Contestant "${cleanId}" is permanently banned. (${avail.reason})`);
        setLoading(false);
        return;
      }
      if (avail.isSuspended) {
        const untilStr = avail.suspendedUntil ? new Date(avail.suspendedUntil).toLocaleString() : 'later';
        setError(`Access Restricted: Contestant "${cleanId}" is suspended until ${untilStr}. (${avail.reason})`);
        setLoading(false);
        return;
      }

      if (avail.exists) {
        setError('This name matches a registered account. Please switch to Account Sign In to log in.');
        setLoading(false);
        return;
      }

      await authService.setGuestContestant(cleanId);
      setActiveSession(sessionService.getCurrentUser());
      navigate('/dashboard');
    } catch (err) {
      setError(err.message || 'Error entering arena as contestant.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setLoading(true);
    try {
      const { authService } = await import('../services/db');
      const user = await authService.loginWithGoogle();
      setActiveSession(user);
      if (user.role === 'admin') {
        navigate('/admin/dashboard');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleAccountSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { authService } = await import('../services/db');
      if (accountMode === 'login') {
        if (!username.trim() || !password) {
          setError('Please enter both username and password.');
          setLoading(false);
          return;
        }
        const user = await authService.login(username.trim(), password);
        setActiveSession(user);
        if (user.role === 'admin') {
          navigate('/admin/dashboard');
        } else {
          navigate('/dashboard');
        }
      } else {
        if (!username.trim() || !password) {
          setError('Please enter both username and password.');
          setLoading(false);
          return;
        }
        const user = await authService.register(username.trim(), password, displayName.trim());
        setActiveSession(user);
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.message || 'Authentication error.');
    } finally {
      setLoading(false);
    }
  };

  const handleSignOutFromHome = async () => {
    await sessionService.logout();
    setActiveSession(null);
  };

  const isAdminSession = sessionService.isAdmin();

  return (
    <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '1120px', padding: '1.5rem 1rem 3.5rem' }}>
      {/* Two-Column Hero + Instant Entry */}
      <section className="hero-split" aria-label="Introduction and Arena Entry" style={{ marginBottom: '1rem' }}>
        <header style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left', gap: '1.15rem' }}>
          <div className="eyebrow-pill">
            <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--success)' }} aria-hidden="true"></span>
            Omni Arena (OmniArena) · Competitive Skill Platform
          </div>

          <h1
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(2rem, 4.4vw, 3.2rem)',
              lineHeight: 1.1,
              fontWeight: '800',
              letterSpacing: '-0.03em',
              margin: 0
            }}
          >
            Think Fast. Play Smart. <br />
            <span className="text-gradient">Dominate the Arena.</span>
          </h1>

          <p style={{ fontSize: '1.05rem', color: 'var(--text-secondary)', maxWidth: '540px', margin: 0, lineHeight: 1.6 }}>
            Omni Arena (OmniArena) is a free multi-discipline skill competition platform built for schools, quiz masters, and self-learners—featuring TV-style Live Quiz shows, multilingual and Blind Typing exams, interactive geography maps, and crosswords.
          </p>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
            <Link to="/live-quiz" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>
              <Radio size={16} color="var(--disc-quiz)" /> Reality Show Live Quiz
            </Link>
            <Link to="/typing" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>
              <Keyboard size={16} color="var(--disc-typing)" /> Typing Drills
            </Link>
            <Link to="/guides" className="btn-ui btn-ui-ghost" style={{ textDecoration: 'none', border: '1px solid var(--border)' }}>
              <Trophy size={16} color="var(--gold)" /> Playbooks &amp; Compare
            </Link>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
            <span className="badge-disc badge-disc-typing"><Keyboard size={12} /> Speed &amp; Blind Typing</span>
            <span className="badge-disc badge-disc-quiz"><Radio size={12} /> Live Show Quiz</span>
            <span className="badge-disc badge-disc-map"><MapPin size={12} /> Maps</span>
            <span className="badge-disc badge-disc-crossword"><Sparkles size={12} /> Crossword</span>
            <span className="badge-disc badge-disc-crossword"><Sparkles size={12} /> Crosswords</span>
          </div>
        </header>

        {/* Primary Entry Card */}
        <Card style={{ width: '100%', padding: '1.65rem', boxShadow: 'var(--shadow-md)' }}>
        {activeSession ? (
          <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '52px',
              height: '52px',
              borderRadius: '14px',
              background: 'var(--primary-glow)',
              border: '1px solid var(--border-focus)',
              color: 'var(--primary-text)',
              margin: '0 auto'
            }}>
              <CheckCircle2 size={26} />
            </div>

            <div>
              <h2 style={{ fontSize: '1.35rem', fontWeight: '700', marginBottom: '0.35rem', fontFamily: 'var(--font-display)' }}>
                {activeSession.role === 'guest' ? 'Welcome,' : 'Welcome back,'} {activeSession.displayName}
              </h2>
              <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', margin: 0 }}>
                Your {activeSession.role === 'guest' ? 'guest contestant' : isAdminSession ? 'administrator' : 'registered'} session is active and ready.
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <Button
                type="button"
                variant="primary"
                onClick={() => navigate(isAdminSession ? '/admin/dashboard' : '/dashboard')}
                style={{ width: '100%', padding: '0.85rem' }}
              >
                {isAdminSession ? 'Open Admin Console' : 'Open Competitions Dashboard'} <ArrowRight size={17} />
              </Button>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => navigate('/leaderboard')}
                >
                  <Award size={16} /> Standings
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleSignOutFromHome}
                  style={{ border: '1px solid var(--border)' }}
                >
                  Switch Account
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Tab switch header */}
            <div
              role="tablist"
              aria-label="Arena Entry Mode"
              onKeyDown={handleTabKeyDown}
              className="segmented-tabs"
              style={{
                marginBottom: '1.25rem'
              }}
            >
              <button
                type="button"
                role="tab"
                id="contestant-tab"
                aria-selected={tab === 'contestant'}
                aria-controls="contestant-panel"
                onClick={() => { setTab('contestant'); setError(''); }}
                className={`segmented-tab ${tab === 'contestant' ? 'is-active' : ''}`}
                style={{ flex: '1 1 118px' }}
              >
                <User size={15} /> Contestant
              </button>
              <button
                type="button"
                role="tab"
                id="account-tab"
                aria-selected={tab === 'account'}
                aria-controls="account-panel"
                onClick={() => { setTab('account'); setError(''); }}
                className={`segmented-tab ${tab === 'account' ? 'is-active' : ''}`}
                style={{ flex: '1 1 118px' }}
              >
                <Shield size={15} /> Account / Host
              </button>
            </div>

            {error && (
              <div
                role="alert"
                style={{
                  padding: '0.75rem 1rem',
                  background: 'var(--danger-bg)',
                  border: '1px solid var(--danger-border)',
                  borderRadius: '8px',
                  color: 'var(--danger)',
                  fontSize: '0.875rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem'
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{error}</span>
              </div>
            )}

            {tab === 'contestant' ? (
              <div role="tabpanel" id="contestant-panel" aria-labelledby="contestant-tab">
                <div style={{ textAlign: 'center', marginBottom: '1.25rem' }}>
                  <div style={{ display: 'inline-flex', padding: '0.7rem', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '50%', marginBottom: '0.65rem' }}>
                    <Gamepad2 size={26} style={{ color: 'var(--primary-text)' }} />
                  </div>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: '700', marginBottom: '0.3rem', fontFamily: 'var(--font-display)' }}>
                    Enter as Guest Contestant
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: 0 }}>
                    No password required. Enter your Name or Admission Number to join public arenas or enter a room code.
                  </p>
                </div>

                <form onSubmit={handleContestantEnter} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <Input
                    id="contestant-input"
                    label="Name or Admission Number"
                    placeholder="e.g. ADM-1029 or Alex Johnson"
                    value={contestantId}
                    onChange={(e) => { setContestantId(e.target.value); setError(''); }}
                    required
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={loading}
                    style={{ width: '100%', padding: '0.85rem', fontSize: '1rem' }}
                  >
                    {loading ? 'Entering...' : 'Enter Platform'} <Zap size={18} />
                  </Button>
                </form>

                <div style={{ marginTop: '1.25rem', paddingTop: '1.15rem', borderTop: '1px solid var(--border)', textAlign: 'center', fontSize: '0.825rem', color: 'var(--text-tertiary)' }}>
                  Want to host tournaments or save personal history?
                  <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '0.75rem', marginTop: '0.65rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={handleGoogleSignIn}
                      disabled={loading}
                      className="btn-ui btn-ui-secondary"
                      style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem' }}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                      </svg>
                      Sign in with Google
                    </button>
                    <button
                      type="button"
                      onClick={() => { setTab('account'); setAccountMode('register'); setError(''); }}
                      style={{ background: 'none', border: 'none', color: 'var(--primary-text)', fontWeight: '600', cursor: 'pointer', padding: '0.35rem 0.25rem' }}
                    >
                      Create Account
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div role="tabpanel" id="account-panel" aria-labelledby="account-tab">
                <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '1.25rem' }}>
                  <button
                    type="button"
                    onClick={() => { setAccountMode('login'); setError(''); }}
                    style={{
                      background: accountMode === 'login' ? 'var(--surface-2)' : 'transparent',
                      border: '1px solid ' + (accountMode === 'login' ? 'var(--border)' : 'transparent'),
                      borderRadius: '6px',
                      padding: '0.35rem 0.85rem',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      color: accountMode === 'login' ? 'var(--text-primary)' : 'var(--text-tertiary)',
                      cursor: 'pointer'
                    }}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => { setAccountMode('register'); setError(''); }}
                    style={{
                      background: accountMode === 'register' ? 'var(--surface-2)' : 'transparent',
                      border: '1px solid ' + (accountMode === 'register' ? 'var(--border)' : 'transparent'),
                      borderRadius: '6px',
                      padding: '0.35rem 0.85rem',
                      fontSize: '0.85rem',
                      fontWeight: '600',
                      color: accountMode === 'register' ? 'var(--text-primary)' : 'var(--text-tertiary)',
                      cursor: 'pointer'
                    }}
                  >
                    Create Account
                  </button>
                </div>

                <div style={{ textAlign: 'center', marginBottom: '1.15rem' }}>
                  <div style={{ display: 'inline-flex', padding: '0.7rem', background: 'var(--surface-2)', border: '1px solid var(--border)', borderRadius: '50%', marginBottom: '0.65rem' }}>
                    {accountMode === 'login' ? <Lock size={24} style={{ color: 'var(--primary-text)' }} /> : <UserPlus size={24} style={{ color: 'var(--primary-text)' }} />}
                  </div>
                  <h2 style={{ fontSize: '1.35rem', fontWeight: '700', marginBottom: '0.3rem', fontFamily: 'var(--font-display)' }}>
                    {accountMode === 'login' ? 'Account & Organizer Login' : 'Create Arena Account'}
                  </h2>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', margin: 0 }}>
                    {accountMode === 'login'
                      ? 'Sign in to track match history, host events, and manage standings.'
                      : 'Host competitions, track personal records, and grade contestants.'}
                  </p>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  style={{ width: '100%', padding: '0.75rem 1rem', marginBottom: '1.15rem' }}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                  </svg>
                  <span>{accountMode === 'login' ? 'Sign In with Google' : 'Sign Up with Google'}</span>
                </Button>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1.15rem', color: 'var(--text-tertiary)', fontSize: '0.8rem' }}>
                  <div style={{ flex: 1, height: '1px', background: 'var(--border)' }}></div>
                  <span>or use username &amp; password</span>
                  <div style={{ flex: 1, height: '1px', background: 'var(--border)' }}></div>
                </div>

                <form onSubmit={handleAccountSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
                  <Input
                    id="account-username"
                    label="Username"
                    placeholder="e.g. host_john"
                    value={username}
                    onChange={(e) => { setUsername(e.target.value); setError(''); }}
                    required
                  />

                  {accountMode === 'register' && (
                    <Input
                      id="account-display-name"
                      label="Display Name"
                      placeholder="e.g. Alex Johnson"
                      value={displayName}
                      onChange={(e) => { setDisplayName(e.target.value); setError(''); }}
                      required
                    />
                  )}

                  <Input
                    id="account-password"
                    label="Password"
                    type="password"
                    placeholder={accountMode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setError(''); }}
                    minLength={accountMode === 'register' ? 8 : undefined}
                    required
                  />

                  <Button
                    type="submit"
                    variant="primary"
                    disabled={loading}
                    style={{ width: '100%', padding: '0.85rem', fontSize: '1rem', marginTop: '0.25rem' }}
                  >
                    {loading ? 'Processing...' : (accountMode === 'login' ? 'Sign In' : 'Register Account')} <Zap size={18} />
                  </Button>
                </form>
              </div>
            )}
          </>
        )}
        </Card>
      </section>

      {/* Live & Upcoming Public Competitions (Real Firestore Data) */}
      <section style={{ marginTop: '3.25rem', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <h2 className="section-heading" style={{ marginBottom: '0.35rem' }}>
              Available Public Competitions
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', margin: 0 }}>
              {publicCompetitions.length > 0
                ? 'Active and upcoming public arenas open for immediate competition.'
                : 'Practice arenas are open 24/7 while new scheduled tournaments appear here.'}
            </p>
          </div>
          <Link to="/leaderboard" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }} {...getPrefetchHandlers('/leaderboard')}>
            <Award size={15} color="var(--gold)" /> View Standings Directory
          </Link>
        </div>

        {!competitionsLoaded ? (
          <SkeletonCardGrid count={3} minWidth="280px" />
        ) : publicCompetitions.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.15rem' }}>
            {publicCompetitions.map((t) => {
              const now = Date.now();
              const isLive = new Date(t.startTime).getTime() <= now;
              return (
                <Card key={t.id} hoverEffect style={{ padding: '1.35rem', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', gap: '0.5rem' }}>
                      <span className={`badge-disc badge-disc-${t.gameType === 'quiz' ? 'quiz' : t.gameType === 'map' ? 'map' : t.gameType === 'crossword' ? 'crossword' : 'typing'}`}>
                        {(t.gameType || 'typing').toUpperCase()}
                      </span>
                      <span className={`status-pill ${isLive ? 'status-pill-live' : 'status-pill-upcoming'}`}>
                        {isLive ? <Radio size={12} /> : <Calendar size={12} />}
                        {isLive ? 'Live Now' : 'Upcoming'}
                      </span>
                    </div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: '700', marginBottom: '0.4rem' }}>{t.name}</h3>
                    <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Calendar size={14} /> {new Date(t.startTime).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.5rem' }}>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => navigate(activeSession ? `/arena/${t.id}` : '/dashboard')}
                      style={{ flex: 1 }}
                    >
                      {isLive ? 'Join Match' : 'View Lobby'} <ChevronRight size={15} />
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => navigate(`/leaderboard/${t.id}`)}
                      aria-label={`View standings for ${t.name}`}
                    >
                      <Trophy size={15} />
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <EmptyState
            icon={<Trophy size={26} />}
            title="No Scheduled Public Tournaments Right Now"
            description="Jump into an unranked solo practice arena or explore past tournament results in the Standings directory."
            padding="2rem 1.5rem"
            actions={
              <>
                <Link to="/typing" className="btn-ui btn-ui-primary btn-ui-sm" style={{ textDecoration: 'none' }}>
                  Practice Typing
                </Link>
                <Link to="/geography" className="btn-ui btn-ui-secondary btn-ui-sm" style={{ textDecoration: 'none' }}>
                  Explore Maps
                </Link>
              </>
            }
          />
        )}
      </section>

      {/* Disciplines Showcase Section */}
      <section style={{ marginTop: '4rem', width: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: '800', fontFamily: 'var(--font-display)', marginBottom: '0.4rem' }}>
            Explore All Arena Disciplines
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '0.75rem' }}>
            Choose a discipline to start practicing immediately or explore <Link to="/guides" style={{ color: 'var(--primary-text)', fontWeight: '600', textDecoration: 'none' }}>competition guides</Link> and <Link to="/compare" style={{ color: 'var(--primary-text)', fontWeight: '600', textDecoration: 'none' }}>platform comparisons</Link>.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
          {DISCIPLINES.map((item, idx) => (
            <Link key={idx} to={item.to} style={{ textDecoration: 'none' }} {...getPrefetchHandlers(item.to)}>
              <Card hoverEffect style={{ padding: '1.5rem', height: '100%', justifyContent: 'space-between' }}>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <div style={{
                      width: '42px',
                      height: '42px',
                      borderRadius: '10px',
                      background: 'var(--surface-2)',
                      border: '1px solid var(--border)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}>
                      {item.icon}
                    </div>
                    <span className={`badge-disc ${item.badgeClass}`}>{item.badgeText}</span>
                  </div>
                  <h3 style={{ fontSize: '1.12rem', fontWeight: '700', marginBottom: '0.4rem', color: 'var(--text-primary)' }}>
                    {item.title}
                  </h3>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.5, margin: 0 }}>
                    {item.desc}
                  </p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: 'var(--primary-text)', fontSize: '0.85rem', fontWeight: '600', marginTop: '0.5rem' }}>
                  {item.cta} <ChevronRight size={15} />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {/* How to Participate & Core Features */}
      <section style={{ marginTop: '4rem', width: '100%' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
          gap: '1.25rem',
          padding: '1.5rem',
          background: 'var(--surface-2)',
          borderRadius: '12px',
          border: '1px solid var(--border)',
          marginBottom: '2.5rem'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Lock size={20} color="var(--primary-text)" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-primary)' }}>6-Character Room Codes</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Organizers share instant access codes for private rounds</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Trophy size={20} color="var(--gold)" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-primary)' }}>Live Olympic Podiums</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Real-time rankings, tie-breakers, and medal honors</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <Shield size={20} color="var(--success)" style={{ flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: '700', fontSize: '0.9rem', color: 'var(--text-primary)' }}>Anti-Cheat Telemetry</div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Tab-switch, focus, and clipboard monitoring</div>
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: '800', fontFamily: 'var(--font-display)', marginBottom: '0.4rem' }}>
            How to Participate on Omni Arena
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', margin: 0 }}>
            Three steps from entry to the live leaderboard.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1.25rem' }}>
          {[
            {
              icon: <User size={22} color="var(--primary-text)" />,
              step: 'Step 1',
              title: 'Enter as Guest or Sign In',
              desc: 'Use your name or admission number for instant access, or sign in to save match history and host events.'
            },
            {
              icon: <Globe size={22} color="var(--disc-map)" />,
              step: 'Step 2',
              title: 'Pick a Practice Arena or Join by Code',
              desc: 'Train on typing drills, maps, quizzes, and crosswords—or enter a host’s 6-character room code on your dashboard.'
            },
            {
              icon: <Award size={22} color="var(--gold)" />,
              step: 'Step 3',
              title: 'Compete & Check Standings',
              desc: 'Complete rounds under timed conditions and inspect your verified accuracy, speed, and podium rank on the leaderboard.'
            }
          ].map((s, idx) => (
            <Card key={idx} style={{ padding: '1.5rem', background: 'var(--surface-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                <span style={{ fontSize: '0.75rem', fontWeight: '700', color: 'var(--primary-text)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{s.step}</span>
                {s.icon}
              </div>
              <h3 style={{ fontSize: '1.08rem', fontWeight: '700', marginBottom: '0.35rem', color: 'var(--text-primary)' }}>{s.title}</h3>
              <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', lineHeight: 1.55, margin: 0 }}>{s.desc}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Brand FAQ Section */}
      <section style={{ marginTop: '4rem', marginBottom: '2rem', width: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: '800', fontFamily: 'var(--font-display)', marginBottom: '0.4rem' }}>
            Frequently Asked Questions
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Key details about participating, hosting tournaments, and navigating Omni Arena.
          </p>
        </div>

        <div style={{ maxWidth: '800px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          {FAQS.map((faq, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div
                key={idx}
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--border)',
                  borderRadius: '10px',
                  overflow: 'hidden'
                }}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => toggleFaq(idx)}
                  style={{
                    width: '100%',
                    padding: '1.05rem 1.25rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '1rem',
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--text-primary)',
                    fontSize: '0.98rem',
                    fontWeight: '700',
                    textAlign: 'left',
                    cursor: 'pointer'
                  }}
                >
                  <span>{faq.q}</span>
                  <ChevronDown
                    size={18}
                    color="var(--primary-text)"
                    style={{
                      transform: isOpen ? 'rotate(180deg)' : 'none',
                      transition: 'transform 0.2s ease',
                      flexShrink: 0
                    }}
                  />
                </button>
                {isOpen && (
                  <div style={{
                    padding: '0 1.25rem 1.15rem',
                    color: 'var(--text-secondary)',
                    fontSize: '0.9rem',
                    lineHeight: 1.6,
                    borderTop: '1px solid var(--border)',
                    paddingTop: '0.85rem'
                  }}>
                    {faq.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export default LandingPage;
