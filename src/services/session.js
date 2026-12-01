// Lightweight synchronous UI session cache.
// Authoritative identity & role enforcement happens on Firebase Auth ID Token Custom Claims and Cloud Functions;
// never trust client storage for security decisions.

export const SESSION_EVENT = 'omni-session-change';

function notifySessionChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SESSION_EVENT));
  }
}

export const sessionService = {
  getCurrentUser() {
    try {
      const stored = localStorage.getItem('user');
      if (stored) {
        const u = JSON.parse(stored);
        if (u) {
          return {
            ...u,
            displayName: (u.displayName || u.username || '')
              .replace(/^guest:/, '')
              .replace(/_[a-f0-9]{6,16}$/i, '')
              .replace(/_[a-z0-9]{5,8}$/, '')
          };
        }
      }
    } catch (_e) {
      // Malformed JSON ignored
    }

    const studentId = localStorage.getItem('studentId');
    if (studentId) {
      const isGuest = studentId.startsWith('guest:');
      const plain = (localStorage.getItem('displayName') || studentId)
        .replace(/^guest:/, '')
        .replace(/_[a-f0-9]{6,16}$/i, '')
        .replace(/_[a-z0-9]{5,8}$/, '');
      return {
        username: studentId,
        displayName: plain,
        role: isGuest ? 'guest' : 'student'
      };
    }
    return null;
  },

  isGuest() {
    const user = this.getCurrentUser();
    if (!user) return false;
    const studentId = localStorage.getItem('studentId') || '';
    return user.role === 'guest' || Boolean(user.username && user.username.startsWith('guest:')) || studentId.startsWith('guest:');
  },

  isAuthenticated() {
    return !!this.getCurrentUser();
  },

  // UI hint only; backend Cloud Functions and Firestore Rules enforce custom claim role === 'admin'
  isAdmin() {
    if (this.isGuest()) return false;
    const user = this.getCurrentUser();
    return Boolean(user && user.role === 'admin' && user.verifiedAdminClaim === true);
  },

  setSession(sessionUser) {
    if (!sessionUser) return null;
    localStorage.setItem('studentId', sessionUser.username);
    localStorage.setItem('displayName', sessionUser.displayName || sessionUser.username);
    localStorage.setItem('user', JSON.stringify(sessionUser));
    localStorage.removeItem('isAdmin');
    notifySessionChange();
    return sessionUser;
  },

  async logout() {
    localStorage.removeItem('studentId');
    localStorage.removeItem('displayName');
    localStorage.removeItem('user');
    localStorage.removeItem('isAdmin');
    localStorage.removeItem('omni_device_token');
    try {
      sessionStorage.clear();
      const { getSafeAuth, auth } = await import('./firebase');
      const activeAuth = getSafeAuth() || auth;
      if (activeAuth && typeof activeAuth.signOut === 'function') {
        await activeAuth.signOut().catch(() => {});
      }
    } catch (_e) {
      // Storage / auth cleanup fallback
    }
    notifySessionChange();
  }
};
