import { ui, auth } from '../app.js';
import { ProductManager } from '../classes/ProductManager.js';
import { ChatManager } from '../classes/ChatManager.js';

if (!auth.guardPage('customer')) throw new Error('redirect');

const pm = new ProductManager(auth);
const chat = new ChatManager(auth, ui);

// Sidebar user info
async function initUser() {
  const user = await auth.fetchMe();
  if (!user) return;
  const avatar = document.getElementById('sidebarAvatar');
  const name = document.getElementById('sidebarName');
  if (avatar) {
    if (user.avatar) avatar.innerHTML = `<img src="${user.avatar}" alt="${user.name}" referrerpolicy="no-referrer" onerror="this.parentElement.textContent='${ui.initials(user.name)}'" />`;
    else avatar.textContent = ui.initials(user.name);
  }
  if (name) name.textContent = user.name;
}

// Page navigation
document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
  btn.addEventListener('click', () => {
    ui.switchPage(btn.dataset.page);
    if (btn.dataset.page === 'profile') loadProfile();
  });
});

// Logout
document.getElementById('logoutBtn')?.addEventListener('click', () => auth.logout());

// Product list
let searchTimeout;
const productList = document.getElementById('productList');
let activeCategory = 'All';

async function loadProducts() {
  const search = document.getElementById('productSearch')?.value || '';
  productList.innerHTML = '<div class="text-center text-muted text-sm">Loading…</div>';
  try {
    const products = await pm.fetchAll({ search, category: activeCategory });
    productList.innerHTML = '';
    if (!products.length) {
      productList.innerHTML = '<div class="text-center text-muted text-sm mt-2">No products found.</div>';
      return;
    }
    products.forEach(p => {
      const item = pm.renderProductItem(p, pm.activeProduct?._id === p._id);
      productList.appendChild(item);
    });
  } catch {
    productList.innerHTML = '<div class="text-center text-muted text-sm">Failed to load products.</div>';
  }
}

document.getElementById('productSearch')?.addEventListener('input', () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(loadProducts, 350);
});

document.querySelectorAll('.category-chip').forEach(chip => {
  chip.addEventListener('click', () => {
    document.querySelectorAll('.category-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    activeCategory = chip.dataset.category;
    loadProducts();
  });
});

// Product selection
pm.onSelect(async (product) => {
  // Update header
  document.getElementById('chatProductTitle').textContent = product.name;
  document.getElementById('chatHeaderTitle').textContent = product.name;
  document.getElementById('chatHeaderSub').textContent = product.category;

  // Load manual info
  const manual = await pm.getManual(product._id);
  const infoEl = document.getElementById('chatManualInfo');
  if (infoEl) {
    infoEl.textContent = manual
      ? `Manual: ${manual.originalName} (${manual.totalPages} pages)`
      : 'No manual uploaded yet';
  }

  // Activate chat
  chat.setProduct(product);
  chat.clearMessages();

  // Load history
  try {
    const res = await auth.authFetch(`/api/chat/history/${product._id}`);
    if (res) {
      const data = await res.json();
      if (data.messages?.length) chat.renderHistory(data.messages);
    }
  } catch {}

  // Re-render product list to show selection
  loadProducts();
});

// Profile tab
async function loadProfile() {
  const container = document.getElementById('profileContent');
  const user = await auth.fetchMe();
  if (!user) return;
  const isLocal = user.authMethod === 'local';
  const changePassHtml = isLocal ? `
    <div class="card mt-2" id="changePassCard">
      <h3 class="mb-2">Change Password</h3>
      <div class="form-group">
        <label class="form-label">Current Password</label>
        <input type="password" class="form-input" id="currentPass" />
      </div>
      <div class="form-group mt-1">
        <label class="form-label">New Password</label>
        <input type="password" class="form-input" id="newPass" />
      </div>
      <div id="changePassError" class="text-sm mt-1" style="color:var(--danger);display:none;"></div>
      <button class="btn btn-primary mt-2" id="changePassBtn">Update Password</button>
    </div>` : `
    <div class="card mt-2">
      <p class="text-sm text-muted">Password change is not available for Google accounts.</p>
    </div>`;

  container.innerHTML = `
    <div class="profile-header card">
      <div class="avatar avatar-lg">${user.avatar ? `<img src="${user.avatar}" alt="${user.name}" referrerpolicy="no-referrer" />` : ui.initials(user.name)}</div>
      <div>
        <h2>${user.name}</h2>
        <p class="text-muted">${user.email}</p>
        <span class="badge badge-muted mt-1">Customer</span>
      </div>
    </div>
    <div class="card mt-2">
      <h3 class="mb-2">Account Info</h3>
      <div class="flex justify-between text-sm mb-1"><span class="text-muted">Joined</span><span>${ui.formatDate(user.createdAt)}</span></div>
      <div class="flex justify-between text-sm"><span class="text-muted">Sign-in method</span><span>${user.authMethod}</span></div>
    </div>
    ${changePassHtml}
    <button class="btn btn-danger mt-2" id="profileLogoutBtn">Sign Out</button>
  `;

  document.getElementById('profileLogoutBtn')?.addEventListener('click', () => auth.logout());

  document.getElementById('changePassBtn')?.addEventListener('click', async () => {
    const btn = document.getElementById('changePassBtn');
    const errEl = document.getElementById('changePassError');
    errEl.style.display = 'none';
    const currentPassword = document.getElementById('currentPass').value;
    const newPassword = document.getElementById('newPass').value;
    ui.setLoading(btn, true, 'Updating…');
    try {
      const res = await auth.authFetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      ui.toast('Password updated!', 'success');
      document.getElementById('currentPass').value = '';
      document.getElementById('newPass').value = '';
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = 'block';
    } finally {
      ui.setLoading(btn, false);
    }
  });
}

// Init
initUser();
loadProducts();
