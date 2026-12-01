// Lightweight synchronous session helpers backed by localStorage.
// Avoids pulling Firebase SDK into the initial "/" critical bundle.

export const sessionService = {
  getCurrentUser() {
    try {
      const stored = localStorage.getItem('user');
      if (stored) {
        const u = JSON.parse(stored);
        if (u) {
          u.displayName = (u.displayName || u.username || '')
            .replace(/^guest:/, '')
            .replace(/_[a-z0-9]{5,8}$/, '');
          return u;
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
        .replace(/_[a-z0-9]{5,8}$/, '');
      return {
        username: studentId,
        displayName: plain,
        role: localStorage.getItem('isAdmin') === 'true' ? 'admin' : (isGuest ? 'guest' : 'student')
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

  isAdmin() {
    if (this.isGuest()) return false;
    const user = this.getCurrentUser();
    if (!user) return false;
    const uName = (user.username || '').toLowerCase();
    return (
      uName === 'admin' ||
      uName === 'shahad' ||
      uName === 'shahadgm' ||
      user.role === 'admin' ||
      localStorage.getItem('isAdmin') === 'true'
    );
  },

  getOrCreateDeviceToken() {
    let token = localStorage.getItem('omni_device_token');
    if (!token) {
      token = Math.random().toString(36).substring(2, 8);
      localStorage.setItem('omni_device_token', token);
    }
    return token;
  },

  setGuestContestant(name) {
    const cleanName = (name || '').trim();
    if (!cleanName) return null;
    const token = this.getOrCreateDeviceToken();
    const guestId = `guest:${cleanName.toLowerCase()}_${token}`;
    localStorage.setItem('studentId', guestId);
    localStorage.setItem('displayName', cleanName);
    const sessionUser = {
      username: guestId,
      displayName: cleanName,
      role: 'guest'
    };
    localStorage.setItem('user', JSON.stringify(sessionUser));
    localStorage.setItem('isAdmin', 'false');
    try {
      sessionStorage.clear();
    } catch (_e) {}
    return sessionUser;
  },

  async logout() {
    localStorage.removeItem('studentId');
    localStorage.removeItem('displayName');
    localStorage.removeItem('user');
    localStorage.removeItem('isAdmin');
    try {
      sessionStorage.clear();
      const { getSafeAuth, auth } = await import('./firebase');
      const activeAuth = getSafeAuth() || auth;
      if (activeAuth && typeof activeAuth.signOut === 'function') {
        activeAuth.signOut().catch(() => {});
      }
    } catch (_e) {}
  }
};
