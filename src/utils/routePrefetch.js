// Central route-chunk registry & smart hover/idle prefetcher so SPA navigation swaps instantly.

export const routeImporters = {
  dashboard: () => import('../pages/StudentDashboard'),
  arena: () => import('../pages/ArenaRouter'),
  leaderboard: () => import('../pages/LeaderboardPage'),
  history: () => import('../pages/StudentHistory'),
  adminDashboard: () => import('../pages/admin/AdminDashboard'),
  createTournament: () => import('../pages/admin/CreateTournament'),
  feedback: () => import('../pages/FeedbackPage'),
  geography: () => import('../pages/GeographyLanding'),
  typing: () => import('../pages/TypingLanding'),
  crossword: () => import('../pages/CrosswordLanding'),
  compare: () => import('../pages/ComparePage'),
  guides: () => import('../pages/GuidesPage'),
  liveQuizCreate: () => import('../pages/livequiz/LiveQuizCreate'),
  liveQuizHost: () => import('../pages/livequiz/LiveQuizHost'),
  liveQuizPresent: () => import('../pages/livequiz/LiveQuizPresent'),
  liveQuizCandidate: () => import('../pages/livequiz/LiveQuizCandidate'),
  infoPages: () => import('../pages/InfoPages')
};

const prefetched = new Set();

function resolveKey(path = '') {
  const clean = String(path).split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
  if (clean === '/dashboard') return 'dashboard';
  if (clean === '/leaderboard' || clean.startsWith('/leaderboard/')) return 'leaderboard';
  if (clean.startsWith('/arena/')) return 'arena';
  if (clean === '/history') return 'history';
  if (clean === '/geography') return 'geography';
  if (clean === '/typing') return 'typing';
  if (clean === '/crossword') return 'crossword';
  if (clean === '/feedback') return 'feedback';
  if (clean === '/compare') return 'compare';
  if (clean === '/guides') return 'guides';
  if (clean === '/about' || clean === '/contact' || clean === '/privacy') return 'infoPages';
  if (clean === '/tournament/create' || clean.startsWith('/tournament/edit/') || clean === '/admin/tournament/create' || clean.startsWith('/admin/tournament/edit/')) {
    return 'createTournament';
  }
  if (clean === '/admin/dashboard' || clean === '/admin' || clean === '/admin/login') return 'adminDashboard';
  if (clean === '/live-quiz/create') return 'liveQuizCreate';
  if (/^\/live-quiz\/[^/]+\/host/.test(clean)) return 'liveQuizHost';
  if (/^\/live-quiz\/[^/]+\/present/.test(clean)) return 'liveQuizPresent';
  if (clean === '/live-quiz' || clean.startsWith('/live-quiz/')) return 'liveQuizCandidate';
  return null;
}

export function prefetchRoute(pathOrKey) {
  const key = routeImporters[pathOrKey] ? pathOrKey : resolveKey(pathOrKey);
  if (!key || prefetched.has(key)) return;
  const loader = routeImporters[key];
  if (!loader) return;
  prefetched.add(key);
  try {
    loader().catch(() => {
      prefetched.delete(key);
    });
  } catch (_e) {
    prefetched.delete(key);
  }
}

export function getPrefetchHandlers(path) {
  return {
    onMouseEnter: () => prefetchRoute(path),
    onFocus: () => prefetchRoute(path),
    onTouchStart: () => prefetchRoute(path)
  };
}

export function scheduleIdleRoutePrefetch() {
  if (typeof window === 'undefined') return () => {};
  const conn = navigator?.connection;
  if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
    return () => {};
  }

  const run = () => {
    ['dashboard', 'leaderboard', 'typing', 'geography', 'crossword', 'liveQuizCandidate'].forEach((k) => {
      prefetchRoute(k);
    });
  };

  if (typeof window.requestIdleCallback === 'function') {
    const idleId = window.requestIdleCallback(run, { timeout: 2000 });
    return () => window.cancelIdleCallback?.(idleId);
  }

  const timerId = setTimeout(run, 1000);
  return () => clearTimeout(timerId);
}
