import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, Link } from 'react-router-dom';
import Navbar from './components/Navbar';
import RouteSEO from './components/RouteSEO';
import Footer from './components/Footer';
import ErrorBoundary from './components/ErrorBoundary';
import { ToastContainer } from './components/ui/Toast';
import { SkeletonCardGrid } from './components/ui/Skeleton';
import LandingPage from './pages/LandingPage';
import { sessionService } from './services/session';

// Self-healing dynamic import: if a new release changed chunk hashes, auto-refresh to fetch fresh assets
const lazyWithRetry = (componentImport) =>
  lazy(async () => {
    const hasRefreshed = sessionStorage.getItem('chunk_retry_refreshed');
    try {
      const component = await componentImport();
      sessionStorage.removeItem('chunk_retry_refreshed');
      return component;
    } catch (error) {
      if (!hasRefreshed) {
        sessionStorage.setItem('chunk_retry_refreshed', 'true');
        window.location.reload();
        return { default: () => null };
      }
      throw error;
    }
  });

const StudentDashboard = lazyWithRetry(() => import('./pages/StudentDashboard'));
const ArenaRouter = lazyWithRetry(() => import('./pages/ArenaRouter'));
const LeaderboardPage = lazyWithRetry(() => import('./pages/LeaderboardPage'));
const StudentHistory = lazyWithRetry(() => import('./pages/StudentHistory'));
const AdminDashboard = lazyWithRetry(() => import('./pages/admin/AdminDashboard'));
const CreateTournament = lazyWithRetry(() => import('./pages/admin/CreateTournament'));
const FeedbackPage = lazyWithRetry(() => import('./pages/FeedbackPage'));
const GeographyLanding = lazyWithRetry(() => import('./pages/GeographyLanding'));
const TypingLanding = lazyWithRetry(() => import('./pages/TypingLanding'));
const PuzzlesLanding = lazyWithRetry(() => import('./pages/PuzzlesLanding'));
const StrategyLanding = lazyWithRetry(() => import('./pages/StrategyLanding'));
const ComparePage = lazyWithRetry(() => import('./pages/ComparePage'));
const GuidesPage = lazyWithRetry(() => import('./pages/GuidesPage'));
const LiveQuizCreate = lazyWithRetry(() => import('./pages/livequiz/LiveQuizCreate'));
const LiveQuizHost = lazyWithRetry(() => import('./pages/livequiz/LiveQuizHost'));
const LiveQuizPresent = lazyWithRetry(() => import('./pages/livequiz/LiveQuizPresent'));
const LiveQuizCandidate = lazyWithRetry(() => import('./pages/livequiz/LiveQuizCandidate'));
const AboutPage = lazyWithRetry(() => import('./pages/InfoPages').then(m => ({ default: m.AboutPage })));
const ContactPage = lazyWithRetry(() => import('./pages/InfoPages').then(m => ({ default: m.ContactPage })));
const PrivacyPage = lazyWithRetry(() => import('./pages/InfoPages').then(m => ({ default: m.PrivacyPage })));

const PageLoader = () => (
  <div className="container" style={{ maxWidth: '1040px', padding: '2.5rem 1rem' }}>
    <SkeletonCardGrid count={3} minWidth="260px" />
  </div>
);

const NotFoundPage = () => (
  <div className="container" style={{ maxWidth: '580px', margin: '4rem auto', textAlign: 'center', padding: '2rem 1rem' }}>
    <div className="glass-panel" style={{ padding: '2.5rem 2rem' }}>
      <div className="font-mono-numbers" style={{ fontSize: '3rem', fontWeight: '800', color: 'var(--primary-text)', marginBottom: '0.5rem' }}>
        404
      </div>
      <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.6rem', marginBottom: '0.75rem' }}>
        Arena Route Not Found
      </h1>
      <p style={{ color: 'var(--text-secondary)', fontSize: '0.95rem', marginBottom: '1.75rem', lineHeight: 1.6 }}>
        The page or tournament link you requested does not exist or may have moved.
      </p>
      <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center', flexWrap: 'wrap' }}>
        <Link to="/" className="btn-ui btn-ui-primary" style={{ textDecoration: 'none' }}>
          Go to Home
        </Link>
        <Link to="/dashboard" className="btn-ui btn-ui-secondary" style={{ textDecoration: 'none' }}>
          Browse Competitions
        </Link>
      </div>
    </div>
  </div>
);

const AppContent = ({ theme, toggleTheme }) => {
  const location = useLocation();
  const isLiveMatch = location.pathname.startsWith('/arena/');
  const isPresentView = /^\/live-quiz\/[^/]+\/present\/?$/.test(location.pathname);

  return (
    <>
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <RouteSEO />
      {!isPresentView && <Navbar theme={theme} toggleTheme={toggleTheme} />}
      <div className={`page-wrapper${isLiveMatch ? ' is-live-match' : ''}`} style={{ display: 'flex', flexDirection: 'column', minHeight: isPresentView ? '100vh' : 'calc(100vh - 64px)' }}>
        <main id="main-content" tabIndex={-1} style={{ flex: 1, width: '100%', outline: 'none' }}>
          <ErrorBoundary>
            <Suspense fallback={<PageLoader />}>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/geography" element={<GeographyLanding />} />
                <Route path="/typing" element={<TypingLanding />} />
                <Route path="/puzzles" element={<PuzzlesLanding />} />
                <Route path="/strategy" element={<StrategyLanding />} />
                <Route path="/dashboard" element={<StudentDashboard />} />
                <Route path="/arena/:id" element={<ArenaRouter />} />
                <Route path="/leaderboard" element={<LeaderboardPage />} />
                <Route path="/leaderboard/:id" element={<LeaderboardPage />} />
                <Route path="/history" element={<StudentHistory />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/guides" element={<GuidesPage />} />
                <Route path="/feedback" element={<FeedbackPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/contact" element={<ContactPage />} />
                <Route path="/privacy" element={<PrivacyPage />} />
                
                <Route path="/tournament/create" element={<CreateTournament />} />
                <Route path="/tournament/edit/:id" element={<CreateTournament />} />
                <Route path="/live-quiz" element={<LiveQuizCandidate />} />
                <Route path="/live-quiz/create" element={<LiveQuizCreate />} />
                <Route path="/live-quiz/:sessionId" element={<LiveQuizCandidate />} />
                <Route path="/live-quiz/:sessionId/host" element={<LiveQuizHost />} />
                <Route path="/live-quiz/:sessionId/present" element={<LiveQuizPresent />} />
                <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="/admin/login" element={<Navigate to="/admin/dashboard" replace />} />
                <Route path="/admin/dashboard" element={<AdminDashboard />} />
                <Route path="/admin/tournament/create" element={<CreateTournament />} />
                <Route path="/admin/tournament/edit/:id" element={<CreateTournament />} />
                
                <Route path="*" element={<NotFoundPage />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
        {!isLiveMatch && !isPresentView && <Footer />}
      </div>
      <ToastContainer />
    </>
  );
};

const App = () => {
  const [theme, setTheme] = React.useState(() => {
    return localStorage.getItem('omni-theme') || 'dark';
  });

  React.useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('omni-theme', theme);
  }, [theme]);

  // Synchronize Firebase Auth custom claims (role/admin status) when an authenticated session is active
  React.useEffect(() => {
    if (!sessionService.isAuthenticated()) return undefined;
    let unsubscribe = null;
    let cancelled = false;
    (async () => {
      try {
        const [{ getSafeAuth, auth }, { authService }] = await Promise.all([
          import('./services/firebase'),
          import('./services/db')
        ]);
        if (cancelled) return;
        const activeAuth = getSafeAuth() || auth;
        if (activeAuth && typeof activeAuth.onAuthStateChanged === 'function') {
          unsubscribe = activeAuth.onAuthStateChanged((fbUser) => {
            if (fbUser) {
              authService.refreshAdminClaim().catch(() => {});
            }
          });
        }
      } catch (_err) {
        // Non-blocking sync
      }
    })();
    return () => {
      cancelled = true;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  return (
    <Router>
      <AppContent theme={theme} toggleTheme={toggleTheme} />
    </Router>
  );
};

export default App;
