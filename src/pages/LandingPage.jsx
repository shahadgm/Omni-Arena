import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import Card from '../components/ui/Card';
import Input from '../components/ui/Input';
import Button from '../components/ui/Button';
import {
  Trophy, Zap, Gamepad2, Shield, Lock, User, AlertCircle, UserPlus,
  Keyboard, HelpCircle, MapPin, Sparkles, Grid, ChevronDown, ChevronRight,
  Award, Calendar, ArrowRight, CheckCircle2, Globe
} from 'lucide-react';
import { sessionService } from '../services/session';

const FAQS = [
  {
    q: 'What is Omni Arena?',
    a: 'Omni Arena is a free online multi-discipline educational and competitive gaming platform. It combines live speed typing sprints, interactive geography map quizzes, crossword puzzles, knowledge trivia, and spatial logic games in one browser arena with real-time leaderboards.'
  },
  {
    q: 'Where can I find the official Omni Arena website?',
    a: 'The official Omni Arena website is hosted at https://omni-arena.vercel.app/. Every practice arena, daily challenge, and live tournament runs directly in your browser with no downloads or plugins.'
  },
  {
    q: 'What can I do on Omni Arena?',
    a: 'Contestants can compete in speed typing sprints across English, Arabic, and Nastaliq Urdu; master India and world geography on interactive vector maps; solve crossword grids, 9x9 Sudoku, Nonograms, and Shikaku puzzles; and track results on live Olympic podiums.'
  },
  {
    q: 'Is Omni Arena free to play online?',
    a: 'Yes. Omni Arena is 100% free to access and play online. Jump straight into practice arenas as a guest contestant, or create a free account to save personal match history and host tournaments.'
  },
  {
    q: 'How do I join or host a private tournament on Omni Arena?',
    a: 'Registered organizers and educators can create custom tournaments from the Host portal to generate a unique 6-character alphanumeric room code. Contestants enter that room code on the Competitions Dashboard to join timed events with anti-cheat monitoring.'
  }
];

const DISCIPLINES = [
  {
    to: '/typing',
    badgeClass: 'badge-disc-typing',
    badgeText: 'Speed Typing',
    icon: <Keyboard size={22} color="var(--disc-typing)" />,
    title: 'Typing Sprint Arena',
    desc: 'English, Arabic, and Nastaliq Urdu speed drills (1m–30m or custom text) with live Net WPM and accuracy telemetry.',
    cta: 'Explore Typing Arena'
  },
  {
    to: '/arena/practice-quiz-gk',
    badgeClass: 'badge-disc-quiz',
    badgeText: 'Live Quiz',
    icon: <HelpCircle size={22} color="var(--disc-quiz)" />,
    title: 'Knowledge Quiz Arena',
    desc: 'High-speed timed MCQs and written trivia rounds with instant scoring and organizer mark review.',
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
    to: '/puzzles',
    badgeClass: 'badge-disc-crossword',
    badgeText: 'Word Grid',
    icon: <Sparkles size={22} color="var(--disc-crossword)" />,
    title: 'Crossword Grids',
    desc: 'Intersecting clue grids with Across and Down navigation that challenge vocabulary and rapid recall.',
    cta: 'Explore Word Puzzles'
  },
  {
    to: '/puzzles',
    badgeClass: 'badge-disc-puzzle',
    badgeText: 'Logic Puzzles',
    icon: <Grid size={22} color="var(--disc-puzzle)" />,
    title: 'Sudoku, Nonograms & Shikaku',
    desc: 'Spatial and numerical deduction arenas featuring 9x9 Sudoku, Picross grids, and geometric rectangle partitioning.',
    cta: 'Explore Logic Games'
  }
];

const LandingPage = () => {
  const [tab, setTab] = useState('contestant'); // 'contestant' | 'account'
  const [accountMode, setAccountMode] = useState('login'); // 'login' | 'register'
  const [openFaq, setOpenFaq] = useState(null);
  const [activeSession, setActiveSession] = useState(() => sessionService.getCurrentUser());
  const [publicCompetitions, setPublicCompetitions] = useState([]);
  const [competitionsLoaded, setCompetitionsLoaded] = useState(false);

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
    try {
      const { authService } = await import('../services/db');
      const banCheck = await authService.checkUserBanStatus(cleanId);
      if (banCheck.isBanned) {
        setError(`Access Denied: Contestant "${cleanId}" is permanently banned. (${banCheck.reason})`);
        setLoading(false);
        return;
      }
      if (banCheck.isSuspended) {
        const untilStr = new Date(banCheck.suspendedUntil).toLocaleString();
        setError(`Access Restricted: Contestant "${cleanId}" is suspended until ${untilStr}. (${banCheck.reason})`);
        setLoading(false);
        return;
      }

      const exists = await authService.checkUsernameExists(cleanId);
      if (exists) {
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
    <div className="container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', maxWidth: '1080px', padding: '2rem 1rem 3rem' }}>
      <style>{`
        .hero-title {
          font-size: clamp(2.1rem, 5.5vw, 3.5rem);
          line-height: 1.12;
          margin-bottom: 1rem;
          font-weight: 700;
          letter-spacing: -0.025em;
        }
      `}</style>

      {/* Hero Section */}
      <header style={{ textAlign: 'center', marginBottom: '2.5rem', maxWidth: '760px' }}>
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '0.5rem',
          padding: '0.35rem 0.9rem',
          borderRadius: '999px',
          background: 'rgba(99, 102, 241, 0.1)',
          border: '1px solid rgba(99, 102, 241, 0.28)',
          marginBottom: '1.15rem',
          fontSize: '0.825rem',
          color: 'var(--primary-text)',
          fontWeight: '600'
        }}>
          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: 'var(--success)' }}></span>
          Omni Arena · Competitive Gaming &amp; Skill Platform
        </div>

        <h1 className="hero-title" style={{ fontFamily: 'var(--font-display)' }}>
          Think Fast. Play Smart. <br />
          <span className="text-gradient">Dominate the Arena.</span>
        </h1>

        <p style={{ fontSize: '1.1rem', color: 'var(--text-secondary)', maxWidth: '640px', margin: '0 auto', lineHeight: 1.6 }}>
          Challenge your mind, sharpen your skills and compete across multiple disciplines on the official <strong>Omni Arena</strong> platform—featuring speed typing, geography maps, crosswords, quizzes, and logic puzzles.
        </p>
      </header>

      {/* Primary Entry Card */}
      <Card style={{ width: '100%', maxWidth: '470px', padding: '1.85rem' }}>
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
                Welcome back, {activeSession.displayName}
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
              style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                backgroundColor: 'var(--surface-2)',
                padding: '0.35rem',
                borderRadius: '10px',
                marginBottom: '1.25rem',
                border: '1px solid var(--border)'
              }}
            >
              <button
                type="button"
                role="tab"
                id="contestant-tab"
                aria-selected={tab === 'contestant'}
                aria-controls="contestant-panel"
                onClick={() => { setTab('contestant'); setError(''); }}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: '7px',
                  border: 'none',
                  background: tab === 'contestant' ? 'var(--primary-solid)' : 'transparent',
                  color: tab === 'contestant' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: '600',
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <User size={16} /> Contestant
              </button>
              <button
                type="button"
                role="tab"
                id="account-tab"
                aria-selected={tab === 'account'}
                aria-controls="account-panel"
                onClick={() => { setTab('account'); setError(''); }}
                style={{
                  padding: '0.65rem 0.75rem',
                  borderRadius: '7px',
                  border: 'none',
                  background: tab === 'account' ? 'var(--primary-solid)' : 'transparent',
                  color: tab === 'account' ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: '600',
                  fontSize: '0.9rem',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.45rem',
                  transition: 'all 0.15s ease'
                }}
              >
                <Shield size={16} /> Account / Host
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

      {/* Live & Upcoming Public Competitions (Real Firestore Data) */}
      <section style={{ marginTop: '4rem', width: '100%' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem', marginBottom: '1.5rem' }}>
          <div>
            <h2 style={{ fontSize: '1.65rem', fontWeight: '800', fontFamily: 'var(--font-display)', marginBottom: '0.35rem' }}>
              Available Public Competitions
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', margin: 0 }}>
              {publicCompetitions.length > 0
                ? 'Active and upcoming public arenas open for immediate competition.'
                : 'Practice arenas are open 24/7 while new scheduled tournaments appear here.'}
            </p>
          </div>
          <Link to="/leaderboard" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none', padding: '0.55rem 1rem', fontSize: '0.85rem' }}>
            <Award size={16} color="var(--gold)" /> View Standings Directory
          </Link>
        </div>

        {!competitionsLoaded ? (
          <Card style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            Loading available competitions...
          </Card>
        ) : publicCompetitions.length > 0 ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.15rem' }}>
            {publicCompetitions.map((t) => {
              const now = Date.now();
              const isLive = new Date(t.startTime).getTime() <= now;
              return (
                <Card key={t.id} hoverEffect style={{ padding: '1.35rem', justifyContent: 'space-between' }}>
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', gap: '0.5rem' }}>
                      <span className={`badge-disc badge-disc-${t.gameType === 'quiz' ? 'quiz' : t.gameType === 'map' ? 'map' : t.gameType === 'crossword' ? 'crossword' : ['nonogram', 'shikaku', 'sudoku'].includes(t.gameType) ? 'puzzle' : 'typing'}`}>
                        {(t.gameType || 'typing').toUpperCase()}
                      </span>
                      <span style={{
                        fontSize: '0.72rem',
                        fontWeight: '700',
                        padding: '0.2rem 0.55rem',
                        borderRadius: '6px',
                        background: isLive ? 'rgba(16, 185, 129, 0.14)' : 'rgba(99, 102, 241, 0.14)',
                        color: isLive ? 'var(--success)' : 'var(--primary-text)'
                      }}>
                        {isLive ? 'LIVE NOW' : 'UPCOMING'}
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
                      onClick={() => navigate(activeSession ? `/arena/${t.id}` : '/dashboard')}
                      style={{ flex: 1, padding: '0.55rem 0.85rem', fontSize: '0.85rem' }}
                    >
                      {isLive ? 'Join Match' : 'View Lobby'} <ChevronRight size={15} />
                    </Button>
                    <Button
                      variant="secondary"
                      onClick={() => navigate(`/leaderboard/${t.id}`)}
                      style={{ padding: '0.55rem 0.75rem', fontSize: '0.85rem' }}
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
          <Card style={{ padding: '1.5rem', background: 'var(--surface-2)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: '700', marginBottom: '0.25rem' }}>No Scheduled Public Tournaments Right Now</h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', margin: 0 }}>
                  Jump into an unranked solo practice arena or check past tournament results on the Standings directory.
                </p>
              </div>
              <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
                <Link to="/typing" className="btn-ui btn-ui-primary" style={{ textDecoration: 'none', padding: '0.55rem 1rem', fontSize: '0.85rem' }}>
                  Practice Typing
                </Link>
                <Link to="/geography" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none', padding: '0.55rem 1rem', fontSize: '0.85rem' }}>
                  Explore Maps
                </Link>
              </div>
            </div>
          </Card>
        )}
      </section>

      {/* 5 Disciplines Showcase Section */}
      <section style={{ marginTop: '4rem', width: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <h2 style={{ fontSize: '1.75rem', fontWeight: '800', fontFamily: 'var(--font-display)', marginBottom: '0.4rem' }}>
            Explore All Game Categories
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Choose a discipline to start practicing immediately or train for live competitions.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
          {DISCIPLINES.map((item, idx) => (
            <Link key={idx} to={item.to} style={{ textDecoration: 'none' }}>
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
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>Organizers share instant PINs for private rounds</div>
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
              desc: 'Train on typing drills, maps, crosswords, and logic grids—or enter a host’s 6-character room PIN on your dashboard.'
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
