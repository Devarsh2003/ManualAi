import { UIManager } from './classes/UIManager.js';
import { AuthManager } from './classes/AuthManager.js';

const ui = new UIManager();
const auth = new AuthManager();

ui.initTheme();

// Handle Google OAuth token in URL after redirect
const params = new URLSearchParams(window.location.search);
const oauthToken = params.get('token');
const oauthRole = params.get('role');

if (oauthToken) {
  auth.saveSession(oauthToken, { role: oauthRole || 'customer' });
  auth.fetchMe().then(user => {
    if (user) {
      const clean = window.location.pathname;
      window.history.replaceState({}, '', clean);
      auth.redirectByRole(user.role);
    }
  });
}

// Export singletons for page scripts
window.__app = { ui, auth };

export { ui, auth };
