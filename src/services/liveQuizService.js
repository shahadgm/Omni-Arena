import {
  collection,
  doc,
  onSnapshot,
  query,
  where
} from 'firebase/firestore';
import { db } from './firebase';
import { callFn } from './db';

/**
 * Compute authoritative live countdown remaining milliseconds from synchronized server timer state.
 */
export function computeLiveRemainingMs(timer, nowMs = Date.now()) {
  if (!timer) return 0;
  if (timer.status === 'running') {
    const endsAt = Number(timer.endsAtMs) || 0;
    return Math.max(0, endsAt - nowMs);
  }
  if (timer.status === 'expired') return 0;
  return Math.max(0, Number(timer.remainingMs) || 0);
}

export function formatCountdownSec(ms) {
  const secs = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return mins > 0 ? `${mins}:${String(rem).padStart(2, '0')}` : `${rem}s`;
}

export const liveQuizService = {
  async createSession(payload) {
    return callFn('createLiveQuizSession', payload);
  },

  async getHostSessions() {
    const res = await callFn('getHostLiveQuizSessions');
    return res?.sessions || [];
  },

  async getHostState(sessionId) {
    return callFn('getLiveQuizHostState', { sessionId });
  },

  async lookupByCode(joinCode) {
    return callFn('getLiveQuizByCode', { joinCode: String(joinCode || '').trim().toUpperCase() });
  },

  async joinSession({ sessionId, joinCode, name, identifier }) {
    return callFn('joinLiveQuizSession', {
      ...(sessionId ? { sessionId } : {}),
      ...(joinCode ? { joinCode: String(joinCode).trim().toUpperCase() } : {}),
      name,
      identifier
    });
  },

  async controlRegistration(sessionId, action) {
    return callFn('controlLiveQuizRegistration', { sessionId, action });
  },

  async moderateParticipant(sessionId, targetUid, action) {
    return callFn('moderateLiveQuizParticipant', { sessionId, targetUid, action });
  },

  async controlSession(sessionId, action, extra = {}) {
    return callFn('controlLiveQuizSession', { sessionId, action, ...extra });
  },

  async submitAnswer(sessionId, questionIndex, answer) {
    return callFn('submitLiveQuizAnswer', { sessionId, questionIndex, answer });
  },

  async reportProctorEvent(sessionId, eventType) {
    return callFn('reportLiveQuizProctorEvent', { sessionId, eventType });
  },

  subscribeSession(sessionId, onUpdate, onError) {
    if (!sessionId) return () => {};
    return onSnapshot(
      doc(db, 'liveQuizSessions', sessionId),
      (snap) => {
        onUpdate(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  subscribeHostSecret(sessionId, onUpdate, onError) {
    if (!sessionId) return () => {};
    return onSnapshot(
      doc(db, 'liveQuizSecrets', sessionId),
      (snap) => {
        onUpdate(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  subscribeParticipant(sessionId, uid, onUpdate, onError) {
    if (!sessionId || !uid) return () => {};
    return onSnapshot(
      doc(db, 'liveQuizSessions', sessionId, 'participants', uid),
      (snap) => {
        onUpdate(snap.exists() ? { id: snap.id, ...snap.data() } : null);
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  subscribeAllParticipants(sessionId, onUpdate, onError) {
    if (!sessionId) return () => {};
    return onSnapshot(
      collection(db, 'liveQuizSessions', sessionId, 'participants'),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || (Number(a.joinedAtMs) || 0) - (Number(b.joinedAtMs) || 0));
        onUpdate(list);
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  },

  subscribeQuestionAnswers(sessionId, questionIndex, onUpdate, onError) {
    if (!sessionId || typeof questionIndex !== 'number' || questionIndex < 0) return () => {};
    const q = query(
      collection(db, 'liveQuizSessions', sessionId, 'answers'),
      where('questionIndex', '==', questionIndex)
    );
    return onSnapshot(
      q,
      (snap) => {
        onUpdate(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      },
      (err) => {
        if (onError) onError(err);
      }
    );
  }
};
