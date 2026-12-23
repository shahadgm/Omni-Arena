import {
  db,
  auth,
  googleProvider,
  getSafeAuth,
  getSafeGoogleProvider
} from './firebase';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where
} from 'firebase/firestore';
import { signInWithPopup, signInWithCustomToken } from 'firebase/auth';
import { sessionService } from './session';

let verifiedAdminUid = null;
let tournamentsCache = null;
let tournamentsInFlight = null;
const tournamentDocCache = new Map();
const tournamentDocInFlight = new Map();
const leaderboardCache = new Map();
const leaderboardInFlight = new Map();
const historyCache = new Map();
let hostedTournamentsCache = null;

const TOURNAMENT_CACHE_TTL_MS = 2 * 60 * 1000;
const TOURNAMENT_STALE_TTL_MS = 15 * 60 * 1000;
const TOURNAMENT_DOC_TTL_MS = 30 * 1000;
const LEADERBOARD_TTL_MS = 20 * 1000;
const LEADERBOARD_STALE_TTL_MS = 10 * 60 * 1000;
const USER_LIST_TTL_MS = 45 * 1000;

const SESSION_TOURNAMENTS_KEY = 'omni_tournaments_cache_v1';
const LOCAL_TOURNAMENTS_KEY = 'omni_tournaments_swr_v1';

function readStorageJson(storage, key) {
  try {
    const raw = storage?.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_e) {
    return null;
  }
}

function writeStorageJson(storage, key, val) {
  try {
    storage?.setItem(key, JSON.stringify(val));
  } catch (_e) {}
}

function withTimeout(promise, ms = 10000, msg = 'Network request timed out. Please check your connection.') {
  let timerId = null;
  const timeoutPromise = new Promise((_, reject) => {
    timerId = setTimeout(() => reject(new Error(msg)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timerId) clearTimeout(timerId);
  });
}

export function invalidateTournamentsCache() {
  tournamentsCache = null;
  tournamentsInFlight = null;
  hostedTournamentsCache = null;
  tournamentDocCache.clear();
  tournamentDocInFlight.clear();
  try {
    sessionStorage.removeItem(SESSION_TOURNAMENTS_KEY);
    localStorage.removeItem(LOCAL_TOURNAMENTS_KEY);
  } catch (_e) {}
}

export function invalidateLeaderboardCache(competitionId = null) {
  if (competitionId) {
    leaderboardCache.delete(competitionId);
    leaderboardInFlight.delete(competitionId);
    try {
      sessionStorage.removeItem(`omni_lb_v1_${competitionId}`);
    } catch (_e) {}
  } else {
    leaderboardCache.clear();
    leaderboardInFlight.clear();
  }
}

export function invalidateUserDataCaches() {
  historyCache.clear();
  hostedTournamentsCache = null;
}

export async function callFn(name, payload = {}) {
  const activeAuth = getSafeAuth() || auth;
  const fbUser = activeAuth?.currentUser;
  const headers = { 'Content-Type': 'application/json' };
  if (fbUser && typeof fbUser.getIdToken === 'function') {
    const idToken = await fbUser.getIdToken();
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
  }

  const endpoint = import.meta.env.VITE_RPC_ENDPOINT || '/api/rpc';
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify({ action: name, data: payload })
  });

  let parsed = null;
  try {
    parsed = await response.json();
  } catch (_jsonErr) {
    throw new Error(`Backend RPC failed with HTTP ${response.status}`);
  }

  if (!response.ok || !parsed?.ok) {
    const err = new Error(parsed?.error?.message || `Request failed (${response.status})`);
    err.code = parsed?.error?.code || 'internal';
    throw err;
  }

  return parsed.result;
}

function cleanDisplayString(val, fallback = 'Contestant') {
  return String(val || '')
    .replace(/^guest:/, '')
    .replace(/_[a-f0-9]{6,16}$/i, '')
    .replace(/_[a-z0-9]{5,8}$/, '')
    .trim() || fallback;
}

async function syncTokenSession(userObj, { forceRefresh = true } = {}) {
  const activeAuth = getSafeAuth() || auth;
  const fbUser = activeAuth?.currentUser;
  let verifiedAdminClaim = false;
  let role = userObj?.role === 'guest' ? 'guest' : 'student';

  if (fbUser) {
    try {
      const tokenRes = await fbUser.getIdTokenResult(forceRefresh);
      const claims = tokenRes?.claims || {};
      if (claims.role === 'admin' && claims.isGuest !== true) {
        verifiedAdminClaim = true;
        verifiedAdminUid = fbUser.uid;
        role = 'admin';
      } else {
        verifiedAdminUid = null;
        role = claims.isGuest === true || claims.role === 'guest' ? 'guest' : 'student';
      }
    } catch (_err) {
      verifiedAdminUid = null;
    }
  } else {
    verifiedAdminUid = null;
  }

  const sessionUser = {
    uid: fbUser?.uid || userObj?.uid || userObj?.username,
    username: userObj?.username,
    displayName: cleanDisplayString(userObj?.displayName || userObj?.username),
    role,
    verifiedAdminClaim,
    authProvider: userObj?.authProvider || (role === 'guest' ? 'guest' : 'password')
  };

  sessionService.setSession(sessionUser);
  return sessionUser;
}

export const dbService = {
  getCachedTournamentsSync(maxItems = 100) {
    const now = Date.now();
    if (tournamentsCache && Array.isArray(tournamentsCache.data) && now - tournamentsCache.ts < TOURNAMENT_STALE_TTL_MS) {
      return tournamentsCache.data.slice(0, maxItems);
    }
    const ss = readStorageJson(typeof sessionStorage !== 'undefined' ? sessionStorage : null, SESSION_TOURNAMENTS_KEY);
    if (ss && Array.isArray(ss.data) && now - ss.ts < TOURNAMENT_STALE_TTL_MS) {
      tournamentsCache = ss;
      return ss.data.slice(0, maxItems);
    }
    const ls = readStorageJson(typeof localStorage !== 'undefined' ? localStorage : null, LOCAL_TOURNAMENTS_KEY);
    if (ls && Array.isArray(ls.data) && now - ls.ts < TOURNAMENT_STALE_TTL_MS) {
      tournamentsCache = ls;
      return ls.data.slice(0, maxItems);
    }
    return null;
  },

  async getTournaments(maxItems = 100, { forceRefresh = false } = {}) {
    if (
      !forceRefresh &&
      tournamentsCache &&
      tournamentsCache.maxItems >= maxItems &&
      Date.now() - tournamentsCache.ts < TOURNAMENT_CACHE_TTL_MS
    ) {
      return tournamentsCache.data.slice(0, maxItems);
    }

    if (!forceRefresh) {
      const ss = readStorageJson(typeof sessionStorage !== 'undefined' ? sessionStorage : null, SESSION_TOURNAMENTS_KEY);
      if (ss && Array.isArray(ss.data) && Date.now() - ss.ts < TOURNAMENT_CACHE_TTL_MS && (ss.maxItems || 100) >= maxItems) {
        tournamentsCache = ss;
        return ss.data.slice(0, maxItems);
      }
    }

    if (!forceRefresh && tournamentsInFlight) {
      const list = await tournamentsInFlight;
      return list.slice(0, maxItems);
    }

    const fetchPromise = (async () => {
      const q = query(collection(db, 'tournaments'), limit(Math.max(maxItems, 100)));
      const snapshot = await withTimeout(
        getDocs(q),
        10000,
        'Timed out loading tournaments from server.'
      );
      const tournaments = [];
      const fetchedAt = Date.now();
      snapshot.forEach((docSnap) => {
        const docObj = { id: docSnap.id, ...docSnap.data() };
        tournaments.push(docObj);
        tournamentDocCache.set(docSnap.id, { data: docObj, ts: fetchedAt });
      });
      const cacheObj = { data: tournaments, maxItems: Math.max(maxItems, 100), ts: fetchedAt };
      tournamentsCache = cacheObj;
      writeStorageJson(typeof sessionStorage !== 'undefined' ? sessionStorage : null, SESSION_TOURNAMENTS_KEY, cacheObj);
      writeStorageJson(typeof localStorage !== 'undefined' ? localStorage : null, LOCAL_TOURNAMENTS_KEY, cacheObj);
      return tournaments;
    })();

    tournamentsInFlight = fetchPromise;
    try {
      const list = await fetchPromise;
      return list.slice(0, maxItems);
    } catch (error) {
      console.error('Error fetching tournaments:', error);
      throw error;
    } finally {
      if (tournamentsInFlight === fetchPromise) {
        tournamentsInFlight = null;
      }
    }
  },

  async getAdminPage({ scope = 'tournaments', limit: pageLimit = 50, cursor = null } = {}) {
    const res = await callFn('adminGetData', {
      scope,
      limit: pageLimit,
      ...(cursor ? { cursor } : {})
    });
    const keyMap = {
      tournaments: ['tournaments', 'tournamentsPage'],
      users: ['users', 'usersPage'],
      feedback: ['feedback', 'feedbackPage']
    };
    const [itemsKey, pageKey] = keyMap[scope] || ['tournaments', 'tournamentsPage'];
    return {
      items: res[itemsKey] || [],
      page: res[pageKey] || { hasMore: false, nextCursor: null, limit: pageLimit }
    };
  },

  async getAdminTournaments(pageLimit = 100) {
    const res = await callFn('adminGetData', { scope: 'tournaments', limit: pageLimit });
    return res.tournaments || [];
  },

  async getAdminTournament(id) {
    const isAdmin = this.isCurrentSessionAdmin ? this.isCurrentSessionAdmin() : (verifiedAdminUid && (getSafeAuth() || auth)?.currentUser?.uid === verifiedAdminUid);
    return callFn(isAdmin ? 'adminGetTournament' : 'hostGetTournament', { tournamentId: id });
  },

  getCachedHostedTournamentsSync() {
    if (hostedTournamentsCache && Date.now() - hostedTournamentsCache.ts < TOURNAMENT_STALE_TTL_MS) {
      return hostedTournamentsCache.data;
    }
    return null;
  },

  async getHostedTournaments({ forceRefresh = false } = {}) {
    if (!forceRefresh && hostedTournamentsCache && Date.now() - hostedTournamentsCache.ts < USER_LIST_TTL_MS) {
      return hostedTournamentsCache.data;
    }
    const res = await callFn('hostGetTournaments');
    const list = res?.tournaments || [];
    hostedTournamentsCache = { data: list, ts: Date.now() };
    return list;
  },

  async createTournament(tournament) {
    invalidateTournamentsCache();
    const isAdmin = verifiedAdminUid && (getSafeAuth() || auth)?.currentUser?.uid === verifiedAdminUid;
    return callFn(isAdmin ? 'adminCreateTournament' : 'hostCreateTournament', { tournament });
  },

  async updateTournament(id, updatedData) {
    invalidateTournamentsCache();
    const isAdmin = verifiedAdminUid && (getSafeAuth() || auth)?.currentUser?.uid === verifiedAdminUid;
    return callFn(isAdmin ? 'adminUpdateTournament' : 'hostUpdateTournament', { tournamentId: id, updates: updatedData });
  },

  async deleteTournament(id) {
    invalidateTournamentsCache();
    const isAdmin = verifiedAdminUid && (getSafeAuth() || auth)?.currentUser?.uid === verifiedAdminUid;
    return callFn(isAdmin ? 'adminDeleteTournament' : 'hostDeleteTournament', { tournamentId: id });
  },

  async resetLeaderboard(competitionId) {
    invalidateTournamentsCache();
    invalidateLeaderboardCache(competitionId);
    return callFn('adminResetLeaderboard', { competitionId });
  },

  async allowStudentRetake(competitionId, studentId) {
    invalidateTournamentsCache();
    invalidateLeaderboardCache(competitionId);
    return callFn('adminAllowStudentRetake', { competitionId, studentId });
  },

  async consumeRetake(_competitionId, _studentId) {
    // Retake tokens are consumed atomically server-side in startTournamentAttempt / submitTournamentResult
    return true;
  },

  getCachedTournamentSync(id) {
    if (!id) return null;
    const cached = tournamentDocCache.get(id);
    if (cached && Date.now() - cached.ts < TOURNAMENT_STALE_TTL_MS) {
      return cached.data;
    }
    const list = this.getCachedTournamentsSync(200);
    if (Array.isArray(list)) {
      const found = list.find((t) => t.id === id);
      if (found) return found;
    }
    return null;
  },

  async getTournament(id, { forceRefresh = false } = {}) {
    if (!id) return null;
    if (!forceRefresh) {
      const cached = tournamentDocCache.get(id);
      if (cached && Date.now() - cached.ts < TOURNAMENT_DOC_TTL_MS) {
        return cached.data;
      }
      if (tournamentDocInFlight.has(id)) {
        return tournamentDocInFlight.get(id);
      }
    }

    const fetchPromise = (async () => {
      try {
        const docRef = doc(db, 'tournaments', id);
        const docSnap = await withTimeout(getDoc(docRef), 10000, 'Timed out loading tournament.');
        if (docSnap.exists()) {
          const data = { id: docSnap.id, ...docSnap.data() };
          tournamentDocCache.set(id, { data, ts: Date.now() });
          return data;
        }
        return null;
      } catch (error) {
        console.error('Error getting tournament:', error);
        return null;
      } finally {
        tournamentDocInFlight.delete(id);
      }
    })();

    tournamentDocInFlight.set(id, fetchPromise);
    return fetchPromise;
  },

  async checkPrivateAccess(tournamentId) {
    const activeAuth = getSafeAuth() || auth;
    const uid = activeAuth?.currentUser?.uid;
    if (!uid || !tournamentId) return false;
    try {
      const snap = await getDoc(doc(db, 'tournamentAccess', `${tournamentId}_${uid}`));
      return snap.exists();
    } catch (_err) {
      return false;
    }
  },

  async joinTournamentByCode(code, tournamentId = null) {
    return callFn('joinTournamentByCode', {
      code: String(code || '').trim().toUpperCase(),
      ...(tournamentId ? { tournamentId } : {})
    });
  },

  async startTournamentAttempt(competitionId) {
    return callFn('startTournamentAttempt', { competitionId });
  },

  async saveResult(competitionId, result) {
    invalidateLeaderboardCache(competitionId);
    historyCache.clear();
    return callFn('submitTournamentResult', {
      competitionId,
      submission: result || {}
    });
  },

  async submitBlindTyping(competitionId, { attemptId, typedText, sectionTexts = null, clientEvents, abandoned = false } = {}) {
    invalidateLeaderboardCache(competitionId);
    historyCache.clear();
    return callFn('submitBlindTyping', {
      competitionId,
      attemptId,
      typedText: typedText ?? '',
      ...(Array.isArray(sectionTexts) ? { sectionTexts } : {}),
      clientEvents: Array.isArray(clientEvents) ? clientEvents : [],
      abandoned: Boolean(abandoned)
    });
  },

  async logBlindTypingEvent(competitionId, attemptId, eventType) {
    return callFn('logBlindTypingEvent', { competitionId, attemptId, eventType });
  },

  async logTournamentEvent(competitionId, attemptId, eventType) {
    return callFn('logTournamentEvent', { competitionId, attemptId, eventType });
  },

  async adminGetBlindTypingResults(competitionId) {
    return callFn('adminGetBlindTypingResults', { competitionId });
  },

  async adminToggleBlindResultsRelease(competitionId, released) {
    invalidateTournamentsCache();
    return callFn('adminToggleBlindResultsRelease', { competitionId, released: Boolean(released) });
  },

  async grantQuizMark(entryId, questionIndex) {
    return callFn('adminGrantQuizMark', { entryId, questionIndex });
  },

  async updateResult(id, updatedData) {
    if (updatedData && typeof updatedData.questionIndex === 'number') {
      return this.grantQuizMark(id, updatedData.questionIndex);
    }
    throw new Error('Direct client result edits are disabled. Use grantQuizMark.');
  },

  async hasParticipated(competitionId, _studentId, { skipLeaderboard = false } = {}) {
    const activeAuth = getSafeAuth() || auth;
    const fbUser = activeAuth?.currentUser;
    const currentUser = sessionService.getCurrentUser();
    const studentHandle = currentUser?.username || fbUser?.uid;
    if (!studentHandle) return false;
    try {
      if (fbUser?.uid) {
        const attemptQ = query(
          collection(db, 'tournamentAttempts'),
          where('competitionId', '==', competitionId),
          where('uid', '==', fbUser.uid),
          where('status', '==', 'completed'),
          limit(1)
        );
        const attemptSnap = await getDocs(attemptQ);
        if (!attemptSnap.empty) {
          return true;
        }
      }
      if (skipLeaderboard) {
        return false;
      }
      const q = query(
        collection(db, 'leaderboardEntries'),
        where('competitionId', '==', competitionId),
        where('studentId', '==', studentHandle),
        limit(1)
      );
      const snapshot = await getDocs(q);
      return !snapshot.empty;
    } catch (error) {
      console.error('Error checking participation:', error);
      return false;
    }
  },

  getCachedLeaderboardSync(competitionId) {
    if (!competitionId) return null;
    const now = Date.now();
    const mem = leaderboardCache.get(competitionId);
    if (mem && now - mem.ts < LEADERBOARD_STALE_TTL_MS) {
      return mem.data;
    }
    const ss = readStorageJson(typeof sessionStorage !== 'undefined' ? sessionStorage : null, `omni_lb_v1_${competitionId}`);
    if (ss && Array.isArray(ss.data) && now - ss.ts < LEADERBOARD_STALE_TTL_MS) {
      leaderboardCache.set(competitionId, ss);
      return ss.data;
    }
    return null;
  },

  async getLeaderboard(competitionId, maxEntries = 200, { includeOwnDetails = true, forceRefresh = false, asHost = false } = {}) {
    if (!competitionId) return [];
    const now = Date.now();
    const cacheKey = asHost ? `${competitionId}__host` : competitionId;
    if (!forceRefresh) {
      const mem = leaderboardCache.get(cacheKey);
      if (mem && now - mem.ts < LEADERBOARD_TTL_MS) {
        return mem.data;
      }
      if (leaderboardInFlight.has(cacheKey)) {
        return leaderboardInFlight.get(cacheKey);
      }
    }

    const fetchPromise = (async () => {
      try {
        const activeAuth = getSafeAuth() || auth;
        const fbUser = activeAuth?.currentUser;
        const isManager = authService.isAdmin();

        if (asHost && !isManager && fbUser && !competitionId.startsWith('practice-')) {
          const res = await callFn('hostGetLeaderboard', { competitionId, limit: maxEntries });
          const hostEntries = Array.isArray(res?.entries) ? res.entries : [];
          leaderboardCache.set(cacheKey, { data: hostEntries, ts: Date.now() });
          return hostEntries;
        }

        const lbQuery = query(
          collection(db, 'leaderboardEntries'),
          where('competitionId', '==', competitionId),
          limit(maxEntries)
        );

        const detailPromise = (fbUser && (isManager || includeOwnDetails))
          ? getDocs(
              isManager
                ? query(collection(db, 'results'), where('competitionId', '==', competitionId), limit(maxEntries))
                : query(collection(db, 'results'), where('competitionId', '==', competitionId), where('uid', '==', fbUser.uid), limit(5))
            ).catch(() => null)
          : Promise.resolve(null);

        const [snapshot, detailSnap] = await Promise.all([getDocs(lbQuery), detailPromise]);
        const rawData = [];
        snapshot.forEach((docSnap) => {
          rawData.push({ id: docSnap.id, ...docSnap.data() });
        });

        if (detailSnap) {
          const detailMap = new Map();
          detailSnap.forEach((d) => detailMap.set(d.id, d.data()));
          rawData.forEach((row) => {
            const full = detailMap.get(row.id);
            if (full) {
              if (full.quizDetails) row.quizDetails = full.quizDetails;
              if (isManager && full.mapDetails) row.mapDetails = full.mapDetails;
            }
          });
        }

        const compareEntries = (a, b) => {
          const scoreDiff = (b.score || 0) - (a.score || 0);
          if (scoreDiff !== 0) return scoreDiff;
          const accDiff = (b.accuracy || 0) - (a.accuracy || 0);
          if (accDiff !== 0) return accDiff;
          const progDiff = (b.progress || 0) - (a.progress || 0);
          if (progDiff !== 0) return progDiff;
          if (typeof a.timeElapsed === 'number' && typeof b.timeElapsed === 'number' && a.timeElapsed !== b.timeElapsed) {
            return a.timeElapsed - b.timeElapsed;
          }
          const charsDiff = (b.charsTyped || 0) - (a.charsTyped || 0);
          if (charsDiff !== 0) return charsDiff;
          return (b.wpm || 0) - (a.wpm || 0);
        };

        rawData.sort(compareEntries);

        const seen = new Set();
        const deduped = rawData.filter((entry) => {
          const key = (entry.studentId || entry.id).toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });

        const cacheEntry = { data: deduped, ts: Date.now() };
        leaderboardCache.set(cacheKey, cacheEntry);
        if (!asHost) {
          writeStorageJson(typeof sessionStorage !== 'undefined' ? sessionStorage : null, `omni_lb_v1_${competitionId}`, cacheEntry);
        }
        return deduped;
      } catch (error) {
        console.error('Error fetching leaderboard:', error);
        return [];
      } finally {
        leaderboardInFlight.delete(cacheKey);
      }
    })();

    leaderboardInFlight.set(cacheKey, fetchPromise);
    return fetchPromise;
  },

  getCachedStudentHistorySync(studentId) {
    if (!studentId || studentId.startsWith('guest:')) return null;
    const cached = historyCache.get(studentId);
    if (cached && Date.now() - cached.ts < TOURNAMENT_STALE_TTL_MS) {
      return cached.data;
    }
    return null;
  },

  async getStudentHistory(studentId, maxItems = 100, { forceRefresh = false } = {}) {
    if (!studentId || studentId.startsWith('guest:') || authService.isGuest()) {
      return [];
    }
    const activeAuth = getSafeAuth() || auth;
    const fbUser = activeAuth?.currentUser;
    if (!fbUser) return [];

    if (!forceRefresh) {
      const cached = historyCache.get(studentId);
      if (cached && Date.now() - cached.ts < USER_LIST_TTL_MS) {
        return cached.data;
      }
    }

    try {
      const [snapUid, snapReleasedBlind] = await Promise.all([
        getDocs(query(collection(db, 'results'), where('uid', '==', fbUser.uid), limit(maxItems))),
        getDocs(
          query(
            collection(db, 'blindTypingResults'),
            where('uid', '==', fbUser.uid),
            where('resultsReleased', '==', true),
            limit(maxItems)
          )
        ).catch(() => ({ forEach: () => {} }))
      ]);
      const historyMap = new Map();
      snapUid.forEach((docSnap) => historyMap.set(docSnap.id, { id: docSnap.id, ...docSnap.data() }));
      snapReleasedBlind.forEach((docSnap) => historyMap.set(docSnap.id, { id: docSnap.id, ...docSnap.data() }));

      if (historyMap.size === 0) {
        const qLegacy = query(collection(db, 'results'), where('studentId', '==', studentId), limit(maxItems));
        const snapLegacy = await getDocs(qLegacy);
        snapLegacy.forEach((docSnap) => historyMap.set(docSnap.id, { id: docSnap.id, ...docSnap.data() }));
      }

      const sorted = Array.from(historyMap.values()).sort((a, b) => new Date(b.date) - new Date(a.date));
      historyCache.set(studentId, { data: sorted, ts: Date.now() });
      return sorted;
    } catch (error) {
      console.error('Error fetching student history:', error);
      return [];
    }
  },

  async getTournamentByCode(code) {
    if (!code) return null;
    try {
      return await this.joinTournamentByCode(code);
    } catch (error) {
      console.error('Error finding tournament by code:', error);
      throw error;
    }
  },

  async getUserTournaments(username, maxItems = 100) {
    if (!username) return [];
    try {
      const trimmed = username.trim();
      const lower = trimmed.toLowerCase();
      const variants = trimmed === lower ? [lower] : [trimmed, lower];
      const q = query(collection(db, 'tournaments'), where('createdBy', 'in', variants), limit(maxItems));
      const snap = await getDocs(q);
      return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch (error) {
      console.error('Error fetching user tournaments:', error);
      return [];
    }
  },

  async submitFeedback(data) {
    try {
      const currentUser = sessionService.getCurrentUser();
      const plainName = cleanDisplayString(data.name || currentUser?.displayName || 'Anonymous', 'Anonymous').slice(0, 60);
      return await callFn('submitFeedback', {
        type: data.type || 'suggestion',
        category: String(data.category || 'general').slice(0, 50),
        title: data.title ? data.title.trim().slice(0, 200) : '',
        message: String(data.message || '').trim().slice(0, 3000),
        rating: data.rating ? parseInt(data.rating, 10) : null,
        name: plainName,
        deviceInfo: typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 140) : ''
      });
    } catch (error) {
      console.error('Error submitting feedback:', error);
      throw error;
    }
  },

  async getFeedbackList(pageLimit = 50) {
    const res = await callFn('adminGetData', { scope: 'feedback', limit: pageLimit });
    return res.feedback || [];
  },

  async updateFeedbackStatus(feedbackId, status) {
    return callFn('adminUpdateFeedbackStatus', { feedbackId, status });
  },

  async getRecentReviews(maxItems = 3) {
    try {
      const res = await callFn('getPublicReviews', { limitCount: maxItems });
      return res.reviews || [];
    } catch (error) {
      console.error('Error fetching public reviews:', error);
      return [];
    }
  },

  async getUsers(pageLimit = 50) {
    const res = await callFn('adminGetData', { scope: 'users', limit: pageLimit });
    return res.users || [];
  },

  async suspendUser(username, durationHours, reason) {
    return callFn('adminModerateUser', { username, action: 'suspend', durationHours, reason });
  },

  async banUser(username, reason) {
    return callFn('adminModerateUser', { username, action: 'ban', reason });
  },

  async reactivateUser(username) {
    return callFn('adminModerateUser', { username, action: 'reactivate' });
  },

  async deleteUser(username) {
    return callFn('adminModerateUser', { username, action: 'delete' });
  },

  async uploadQuizImage(dataUrl) {
    return callFn('uploadQuizImage', { dataUrl });
  }
};

export const authService = {
  async register(username, password, displayName) {
    const cleanUsername = (username || '').trim().toLowerCase();
    const cleanDisplayName = (displayName || '').trim() || cleanUsername;

    if (!/^[a-zA-Z0-9_-]{3,30}$/.test(cleanUsername)) {
      throw new Error('Username must be 3-30 characters long and can only contain letters, numbers, hyphens, and underscores.');
    }
    if (!password || password.length < 8) {
      throw new Error('Password must be at least 8 characters long.');
    }

    const activeAuth = getSafeAuth() || auth;
    if (!activeAuth) throw new Error('Firebase Authentication is unavailable.');

    const data = await callFn('authRegister', {
      username: cleanUsername,
      password,
      displayName: cleanDisplayName
    });

    await signInWithCustomToken(activeAuth, data.customToken);
    return syncTokenSession(data.user, { forceRefresh: false });
  },

  async login(username, password) {
    const cleanUsername = (username || '').trim().toLowerCase();
    if (!cleanUsername || !password) {
      throw new Error('Please enter both username and password.');
    }

    const activeAuth = getSafeAuth() || auth;
    if (!activeAuth) throw new Error('Firebase Authentication is unavailable.');

    const data = await callFn('authLogin', {
      username: cleanUsername,
      password
    });

    await signInWithCustomToken(activeAuth, data.customToken);
    return syncTokenSession(data.user, { forceRefresh: false });
  },

  async checkContestantAvailability(username) {
    const clean = (username || '').trim().toLowerCase();
    if (!clean) return { exists: false, isBanned: false, isSuspended: false, reason: '' };
    try {
      const res = await callFn('checkUsernameAvailability', { username: clean });
      return {
        exists: Boolean(res.exists),
        isBanned: Boolean(res.isBanned),
        isSuspended: Boolean(res.isSuspended),
        suspendedUntil: res.suspendedUntil || null,
        reason: res.isBanned ? 'Banned by administrator.' : (res.isSuspended ? 'Temporarily suspended.' : '')
      };
    } catch (_error) {
      return { exists: false, isBanned: false, isSuspended: false, reason: '' };
    }
  },

  async checkUsernameExists(username) {
    const clean = (username || '').trim().toLowerCase();
    if (!clean) return false;
    try {
      const res = await callFn('checkUsernameAvailability', { username: clean });
      return Boolean(res.exists);
    } catch (_error) {
      return false;
    }
  },

  async checkUserBanStatus(username) {
    const clean = (username || '').trim().toLowerCase();
    if (!clean) return { isBanned: false, isSuspended: false };
    try {
      const res = await callFn('checkUsernameAvailability', { username: clean });
      return {
        isBanned: Boolean(res.isBanned),
        isSuspended: Boolean(res.isSuspended),
        reason: res.isBanned ? 'Banned by administrator.' : (res.isSuspended ? 'Temporarily suspended.' : '')
      };
    } catch (_err) {
      return { isBanned: false, isSuspended: false };
    }
  },

  async loginWithGoogle() {
    try {
      const activeAuth = getSafeAuth() || auth;
      const activeProvider = getSafeGoogleProvider() || googleProvider;

      if (!activeAuth || !activeProvider) {
        throw new Error('Google Sign-In is unavailable. Please check if an ad-blocker or browser shield is blocking authentication.');
      }

      await signInWithPopup(activeAuth, activeProvider);
      const data = await callFn('authSyncGoogle');
      return await syncTokenSession(data.user, { forceRefresh: true });
    } catch (error) {
      console.error('Error signing in with Google:', error);
      const activeAuth = getSafeAuth() || auth;
      if (error?.code === 'permission-denied' || error?.code === 'functions/permission-denied') {
        await activeAuth?.signOut?.().catch(() => {});
      }
      if (error.code === 'auth/unauthorized-domain') {
        const domain = (typeof window !== 'undefined' && window.location.hostname) ? window.location.hostname : 'your-site.vercel.app';
        throw new Error(`Domain "${domain}" is not authorized. Please add "${domain}" to Firebase Console -> Authentication -> Settings -> Authorized domains.`);
      }
      if (error.code === 'auth/popup-closed-by-user') {
        throw new Error('Sign-in popup was closed before completing.');
      }
      if (error.code === 'auth/cancelled-popup-request') {
        throw new Error('Sign-in popup was cancelled.');
      }
      if (error.code === 'auth/popup-blocked') {
        throw new Error('Sign-in popup was blocked by your browser. Please allow popups for this site.');
      }
      if (error.code === 'auth/operation-not-allowed') {
        throw new Error('Google Sign-In is not enabled yet in Firebase Console. Please enable Google under Authentication -> Sign-in method.');
      }
      throw error;
    }
  },

  async loginAdmin(username, password) {
    const user = await this.login(username, password);
    if (!user.verifiedAdminClaim || user.role !== 'admin') {
      await this.logout();
      throw new Error('Administrator privileges required.');
    }
    return user;
  },

  async refreshAdminClaim() {
    const activeAuth = getSafeAuth() || auth;
    const fbUser = activeAuth?.currentUser;
    if (!fbUser) {
      verifiedAdminUid = null;
      return false;
    }
    try {
      const tokenRes = await fbUser.getIdTokenResult(true);
      const claims = tokenRes?.claims || {};
      const isValidAdmin = claims.role === 'admin' && claims.isGuest !== true;
      verifiedAdminUid = isValidAdmin ? fbUser.uid : null;
      const existing = sessionService.getCurrentUser() || {};
      await syncTokenSession(
        {
          ...existing,
          uid: fbUser.uid,
          username: claims.username || existing.username || fbUser.uid,
          displayName: claims.displayName || existing.displayName || fbUser.displayName,
          role: isValidAdmin ? 'admin' : (claims.isGuest ? 'guest' : 'student')
        },
        { forceRefresh: false }
      );
      return isValidAdmin;
    } catch (_err) {
      verifiedAdminUid = null;
      return false;
    }
  },

  async logout() {
    verifiedAdminUid = null;
    invalidateUserDataCaches();
    invalidateLeaderboardCache();
    await sessionService.logout();
  },

  async setGuestContestant(name) {
    const cleanName = (name || '').trim();
    if (!cleanName) return null;
    const activeAuth = getSafeAuth() || auth;
    if (!activeAuth) throw new Error('Firebase Authentication is unavailable.');

    let deviceId = '';
    try {
      deviceId = localStorage.getItem('omni_device_id') || '';
      if (!deviceId) {
        deviceId = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
        localStorage.setItem('omni_device_id', deviceId);
      }
    } catch (_e) {}

    const data = await callFn('createGuestSession', { displayName: cleanName, deviceId });
    await signInWithCustomToken(activeAuth, data.customToken);
    return syncTokenSession(data.user, { forceRefresh: false });
  },

  getCurrentUser() {
    return sessionService.getCurrentUser();
  },

  isGuest() {
    return sessionService.isGuest();
  },

  getUid() {
    const activeAuth = getSafeAuth() || auth;
    return activeAuth?.currentUser?.uid || sessionService.getCurrentUser()?.uid || null;
  },

  canHost() {
    return this.isAuthenticated() && !this.isGuest();
  },

  isAuthenticated() {
    return sessionService.isAuthenticated();
  },

  isAdmin() {
    if (this.isGuest()) return false;
    const activeAuth = getSafeAuth() || auth;
    const fbUser = activeAuth?.currentUser;
    if (fbUser && verifiedAdminUid && fbUser.uid === verifiedAdminUid) {
      return true;
    }
    return sessionService.isAdmin();
  }
};
