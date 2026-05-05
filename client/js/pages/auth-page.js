import { ui, auth } from '../app.js';

// If already logged in, redirect
if (auth.isLoggedIn()) {
  auth.fetchMe().then(user => { if (user) auth.redirectByRole(user.role); });
}

// Check for ?reset= token in URL
const urlParams = new URLSearchParams(window.location.search);
const resetToken = urlParams.get('reset');

if (resetToken) {
  document.getElementById('authCard').style.display = 'none';
  document.getElementById('resetSection').style.display = 'block';
}

// Tab switching
const loginTab = document.getElementById('loginTab');
const registerTab = document.getElementById('registerTab');
const loginPanel = document.getElementById('loginPanel');
const registerPanel = document.getElementById('registerPanel');

function showTab(tab) {
  const isLogin = tab === 'login';
  loginTab.classList.toggle('active', isLogin);
  registerTab.classList.toggle('active', !isLogin);
  loginTab.setAttribute('aria-selected', isLogin);
  registerTab.setAttribute('aria-selected', !isLogin);
  loginPanel.style.display = isLogin ? '' : 'none';
  registerPanel.style.display = isLogin ? 'none' : '';
}

loginTab?.addEventListener('click', () => showTab('login'));
registerTab?.addEventListener('click', () => showTab('register'));

// Handle ?tab=register and ?role= in URL
if (urlParams.get('tab') === 'register') showTab('register');
const preRole = urlParams.get('role');
if (preRole && document.getElementById('regRole')) {
  document.getElementById('regRole').value = preRole;
}

// Keep Google register button href in sync with role dropdown
const regRoleSelect = document.getElementById('regRole');
const googleRegisterBtn = document.getElementById('googleRegisterBtn');

function updateGoogleRegisterHref() {
  const role = regRoleSelect?.value || 'customer';
  if (googleRegisterBtn) googleRegisterBtn.href = `/api/auth/google?role=${role}`;
}

regRoleSelect?.addEventListener('change', updateGoogleRegisterHref);
updateGoogleRegisterHref();

// Eye toggle for all password inputs (using Lucide icons)
document.querySelectorAll('.eye-toggle').forEach(btn => {
  btn.addEventListener('click', () => {
    const input = document.getElementById(btn.dataset.target);
    if (!input) return;
    const isHidden = input.type === 'password';
    input.type = isHidden ? 'text' : 'password';
    const icon = btn.querySelector('i');
    if (icon) {
      icon.setAttribute('data-lucide', isHidden ? 'eye-off' : 'eye');
      lucide.createIcons({ nodes: [icon] });
    }
    btn.setAttribute('aria-label', isHidden ? 'Hide password' : 'Show password');
  });
});

// Login form
document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('loginBtn');
  const errEl = document.getElementById('loginError');
  errEl.style.display = 'none';

  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;

  ui.setLoading(btn, true, 'Signing in…');
  try {
    const user = await auth.login(email, password);
    ui.toast(`Welcome back, ${user.name}!`, 'success');
    auth.redirectByRole(user.role);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
    ui.setLoading(btn, false);
  }
});

// Register form
document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('registerBtn');
  const errEl = document.getElementById('registerError');
  errEl.style.display = 'none';

  const name = document.getElementById('regName').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value;
  const role = document.getElementById('regRole').value;

  ui.setLoading(btn, true, 'Creating account…');
  try {
    const user = await auth.register(name, email, password, role);
    ui.toast(`Account created! Welcome, ${user.name}!`, 'success');
    auth.redirectByRole(user.role);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
    ui.setLoading(btn, false);
  }
});

// Forgot password — open modal
document.getElementById('forgotPassLink')?.addEventListener('click', (e) => {
  e.preventDefault();
  const modal = document.getElementById('forgotModal');
  modal.style.display = 'flex';
  document.getElementById('forgotEmail').focus();
});

document.getElementById('closeForgotModal')?.addEventListener('click', () => {
  document.getElementById('forgotModal').style.display = 'none';
});

document.getElementById('forgotSubmitBtn')?.addEventListener('click', async () => {
  const email = document.getElementById('forgotEmail').value.trim();
  const msgEl = document.getElementById('forgotMsg');
  msgEl.style.display = 'none';
  if (!email) {
    msgEl.textContent = 'Please enter your email.';
    msgEl.style.color = 'var(--danger)';
    msgEl.style.display = 'block';
    return;
  }
  const btn = document.getElementById('forgotSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Sending…';
  try {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    msgEl.textContent = data.message || data.error;
    msgEl.style.color = res.ok ? 'var(--success)' : 'var(--danger)';
    msgEl.style.display = 'block';
  } catch {
    msgEl.textContent = 'Failed to send reset email. Try again.';
    msgEl.style.color = 'var(--danger)';
    msgEl.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Send Reset Link';
  }
});

// Reset password — shown when ?reset= in URL
document.getElementById('resetSubmitBtn')?.addEventListener('click', async () => {
  const newPassword = document.getElementById('resetNewPass').value;
  const msgEl = document.getElementById('resetMsg');
  msgEl.style.display = 'none';
  const btn = document.getElementById('resetSubmitBtn');
  btn.disabled = true;
  btn.textContent = 'Resetting…';
  try {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: resetToken, newPassword })
    });
    const data = await res.json();
    msgEl.textContent = data.message || data.error;
    msgEl.style.color = res.ok ? 'var(--success)' : 'var(--danger)';
    msgEl.style.display = 'block';
    if (res.ok) setTimeout(() => { window.location.href = '/auth.html'; }, 2000);
  } catch {
    msgEl.textContent = 'Failed to reset password. Try again.';
    msgEl.style.color = 'var(--danger)';
    msgEl.style.display = 'block';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Reset Password';
  }
});
