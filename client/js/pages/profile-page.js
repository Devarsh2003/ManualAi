import { ui, auth } from '../app.js';

if (!auth.guardPage()) throw new Error('redirect');

async function init() {
  const user = await auth.fetchMe();
  if (!user) return;

  document.getElementById('profileAvatar').textContent = user.avatar
    ? ''
    : ui.initials(user.name);
  if (user.avatar) {
    const img = document.createElement('img');
    img.src = user.avatar;
    img.alt = user.name;
    img.referrerPolicy = 'no-referrer';
    img.onerror = () => { document.getElementById('profileAvatar').textContent = ui.initials(user.name); };
    document.getElementById('profileAvatar').appendChild(img);
  }

  document.getElementById('profileName').textContent = user.name;
  document.getElementById('profileEmail').textContent = user.email;
  document.getElementById('profileRole').textContent = user.role.charAt(0).toUpperCase() + user.role.slice(1);
  document.getElementById('profileJoined').textContent = ui.formatDate(user.createdAt);
  document.getElementById('profileAuthMethod').textContent = user.authMethod === 'google' ? 'Google' : 'Email & Password';

  document.getElementById('editName').value = user.name;

  if (user.authMethod === 'google') {
    document.getElementById('passwordSection').style.display = 'none';
  }

  const backLink = document.getElementById('backLink');
  if (backLink) {
    const routes = { customer: '/dashboard.html', owner: '/owner.html', admin: '/admin.html' };
    backLink.href = routes[user.role] || '/dashboard.html';
  }
}

document.getElementById('profileForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  const errEl = document.getElementById('profileFormError');
  errEl.style.display = 'none';
  const name = document.getElementById('editName').value.trim();
  if (!name) { errEl.textContent = 'Name is required'; errEl.style.display = 'block'; return; }

  ui.setLoading(btn, true, 'Saving…');
  try {
    const res = await auth.authFetch('/api/auth/me', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    if (res?.ok) {
      await auth.fetchMe();
      ui.toast('Profile updated!', 'success');
      document.getElementById('profileName').textContent = name;
    }
  } catch {
    errEl.textContent = 'Failed to update profile';
    errEl.style.display = 'block';
  } finally {
    ui.setLoading(btn, false);
  }
});

document.getElementById('passwordForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = e.target.querySelector('button[type="submit"]');
  const errEl = document.getElementById('passwordFormError');
  errEl.style.display = 'none';
  const current = document.getElementById('currentPassword').value;
  const next = document.getElementById('newPassword').value;
  if (!current || !next) { errEl.textContent = 'Both fields are required'; errEl.style.display = 'block'; return; }
  if (next.length < 6) { errEl.textContent = 'New password must be at least 6 characters'; errEl.style.display = 'block'; return; }

  ui.setLoading(btn, true, 'Updating…');
  try {
    const res = await auth.authFetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ currentPassword: current, newPassword: next })
    });
    const data = await res.json();
    if (res?.ok) {
      ui.toast('Password updated!', 'success');
      e.target.reset();
    } else {
      errEl.textContent = data.error || 'Failed to update password';
      errEl.style.display = 'block';
    }
  } catch {
    errEl.textContent = 'Connection error';
    errEl.style.display = 'block';
  } finally {
    ui.setLoading(btn, false);
  }
});

document.getElementById('logoutBtn')?.addEventListener('click', () => auth.logout());

init();
