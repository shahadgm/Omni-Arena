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
import { routeImporters, scheduleIdleRoutePrefetch } from './utils/routePrefetch';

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

const StudentDashboard = lazyWithRetry(routeImporters.dashboard);
const ArenaRouter = lazyWithRetry(routeImporters.arena);
const LeaderboardPage = lazyWithRetry(routeImporters.leaderboard);
const StudentHistory = lazyWithRetry(routeImporters.history);
const AdminDashboard = lazyWithRetry(routeImporters.adminDashboard);
const CreateTournament = lazyWithRetry(routeImporters.createTournament);
const FeedbackPage = lazyWithRetry(routeImporters.feedback);
const GeographyLanding = lazyWithRetry(routeImporters.geography);
const TypingLanding = lazyWithRetry(routeImporters.typing);
const CrosswordLanding = lazyWithRetry(routeImporters.crossword);
const ComparePage = lazyWithRetry(routeImporters.compare);
const GuidesPage = lazyWithRetry(routeImporters.guides);
const LiveQuizCreate = lazyWithRetry(routeImporters.liveQuizCreate);
const LiveQuizHost = lazyWithRetry(routeImporters.liveQuizHost);
const LiveQuizPresent = lazyWithRetry(routeImporters.liveQuizPresent);
const LiveQuizCandidate = lazyWithRetry(routeImporters.liveQuizCandidate);
const AboutPage = lazyWithRetry(() => routeImporters.infoPages().then(m => ({ default: m.AboutPage })));
const ContactPage = lazyWithRetry(() => routeImporters.infoPages().then(m => ({ default: m.ContactPage })));
const PrivacyPage = lazyWithRetry(() => routeImporters.infoPages().then(m => ({ default: m.PrivacyPage })));

const PageLoader = () => {
  const [visible, setVisible] = React.useState(false);
  React.useEffect(() => {
    const t = setTimeout(() => setVisible(true), 150);
    return () => clearTimeout(t);
  }, []);
  if (!visible) return <div style={{ minHeight: '60vh' }} aria-hidden="true" />;
  return (
    <div className="container" style={{ maxWidth: '1040px', padding: '2.5rem 1rem' }}>
      <SkeletonCardGrid count={3} minWidth="260px" />
    </div>
  );
};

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
                <Route path="/crossword" element={<CrosswordLanding />} />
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

  React.useEffect(() => {
    return scheduleIdleRoutePrefetch();
  }, []);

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
