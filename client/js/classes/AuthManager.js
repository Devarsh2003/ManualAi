export class AuthManager {
  constructor() {
    this._user = null;
    this._token = null;
  }

  get token() {
    if (!this._token) this._token = localStorage.getItem('token');
    return this._token;
  }

  get user() {
    if (!this._user) {
      const raw = localStorage.getItem('user');
      if (raw) this._user = JSON.parse(raw);
    }
    return this._user;
  }

  isLoggedIn() {
    return !!this.token;
  }

  saveSession(token, user) {
    this._token = token;
    this._user = user;
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  }

  clearSession() {
    this._token = null;
    this._user = null;
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }

  async register(name, email, password, role) {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, email, password, role })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Registration failed');
    this.saveSession(data.token, data.user);
    return data.user;
  }

  async login(email, password) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Login failed');
    this.saveSession(data.token, data.user);
    return data.user;
  }

  async fetchMe() {
    if (!this.token) return null;
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${this.token}` }
    });
    if (!res.ok) {
      this.clearSession();
      return null;
    }
    const data = await res.json();
    this._user = data.user;
    localStorage.setItem('user', JSON.stringify(data.user));
    return data.user;
  }

  logout() {
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    this.clearSession();
    window.location.href = '/logout.html';
  }

  authHeaders() {
    return { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' };
  }

  async authFetch(url, options = {}) {
    const res = await fetch(url, {
      ...options,
      headers: { ...(options.headers || {}), Authorization: `Bearer ${this.token}` }
    });
    if (res.status === 401) {
      this.clearSession();
      window.location.href = '/auth.html';
      return null;
    }
    return res;
  }

  redirectByRole(role) {
    const routes = { customer: '/dashboard.html', owner: '/owner.html', admin: '/admin.html' };
    window.location.href = routes[role] || '/dashboard.html';
  }

  guardPage(requiredRole) {
    if (!this.isLoggedIn()) {
      window.location.href = '/auth.html';
      return false;
    }
    const user = this.user;
    if (requiredRole && user?.role !== requiredRole) {
      this.redirectByRole(user?.role);
      return false;
    }
    return true;
  }
}
