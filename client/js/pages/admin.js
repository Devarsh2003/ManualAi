import { ui, auth } from '../app.js';

if (!auth.guardPage('admin')) throw new Error('redirect');

let adminId = null;

async function initUser() {
  const user = await auth.fetchMe();
  if (!user) return;
  adminId = user._id;
  const avatar = document.getElementById('sidebarAvatar');
  const name = document.getElementById('sidebarName');
  if (avatar) avatar.textContent = ui.initials(user.name);
  if (name) name.textContent = user.name;
}

// Navigation
document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
  btn.addEventListener('click', () => {
    ui.switchPage(btn.dataset.page);
    if (btn.dataset.page === 'users') loadUsers();
    if (btn.dataset.page === 'owners') loadOwners();
    if (btn.dataset.page === 'products') loadAdminProducts();
  });
});

document.getElementById('logoutBtn')?.addEventListener('click', () => auth.logout());
document.getElementById('refreshStatsBtn')?.addEventListener('click', loadStats);

function esc(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Stats
async function loadStats() {
  try {
    const res = await auth.authFetch('/api/admin/stats');
    if (!res) return;
    const data = await res.json();
    const s = data.stats;
    document.getElementById('statTotalUsers').textContent = s.totalUsers;
    document.getElementById('statOwners').textContent = s.owners;
    document.getElementById('statCustomers').textContent = s.customers;
    document.getElementById('statTotalProducts').textContent = s.totalProducts;
    document.getElementById('statTotalManuals').textContent = s.totalManuals;
    document.getElementById('statTotalConvos').textContent = s.totalConversations;

    const tbody = document.getElementById('topProductsBody');
    tbody.innerHTML = data.topProducts.length ? data.topProducts.map(p => `
      <tr>
        <td><strong>${esc(p.name)}</strong></td>
        <td>${esc(p.ownerId?.name || '—')}</td>
        <td><span class="badge badge-muted">${p.category}</span></td>
        <td>${p.questionCount}</td>
      </tr>`).join('') : '<tr><td colspan="4" class="text-center text-muted">No data</td></tr>';
  } catch {
    ui.toast('Failed to load stats', 'error');
  }
}

// Users
let usersPage = 1;
const USER_LIMIT = 15;

async function loadUsers(page = 1) {
  usersPage = page;
  const search = document.getElementById('userSearch')?.value || '';
  const role = document.getElementById('roleFilter')?.value || '';
  const params = new URLSearchParams({ page, limit: USER_LIMIT });
  if (search) params.set('search', search);
  if (role) params.set('role', role);

  const tbody = document.getElementById('usersTableBody');
  tbody.innerHTML = '<tr><td colspan="7" class="text-center"><div class="spinner" style="margin:auto;"></div></td></tr>';
  try {
    const res = await auth.authFetch(`/api/admin/users?${params}`);
    const data = await res.json();
    tbody.innerHTML = data.users.length ? data.users.map(u => {
      const isSelf = u._id === adminId;
      return `<tr>
        <td><strong>${esc(u.name)}</strong></td>
        <td class="text-sm text-muted">${esc(u.email)}</td>
        <td><span class="badge ${u.role === 'owner' ? 'badge-primary' : 'badge-muted'}">${u.role}</span></td>
        <td class="text-sm">${u.authMethod}</td>
        <td><span class="badge ${u.isActive ? 'badge-success' : 'badge-danger'}">${u.isActive ? 'Active' : 'Banned'}</span></td>
        <td class="text-sm text-muted">${ui.formatDate(u.createdAt)}</td>
        <td>
          ${isSelf ? '<span class="text-sm text-muted">—</span>' : `
          <button class="btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-outline'} toggle-user"
                  data-id="${u._id}" data-active="${u.isActive}">
            ${u.isActive ? 'Ban' : 'Activate'}
          </button>`}
        </td>
      </tr>`;
    }).join('') : '<tr><td colspan="7" class="text-center text-muted">No users found</td></tr>';

    tbody.querySelectorAll('.toggle-user').forEach(btn => {
      btn.addEventListener('click', () => toggleUser(btn.dataset.id, btn.dataset.active === 'true'));
    });

    // Pagination
    const pagination = document.getElementById('usersPagination');
    pagination.innerHTML = '';
    if (data.pages > 1) {
      for (let i = 1; i <= data.pages; i++) {
        const b = document.createElement('button');
        b.className = `btn btn-sm ${i === usersPage ? 'btn-primary' : 'btn-outline'}`;
        b.textContent = i;
        b.addEventListener('click', () => loadUsers(i));
        pagination.appendChild(b);
      }
    }
  } catch {
    tbody.innerHTML = '<tr><td colspan="7" class="text-center text-muted">Failed to load users</td></tr>';
  }
}

// Ban with reason modal
let pendingToggle = null;

async function toggleUser(id, currentlyActive) {
  if (!currentlyActive) {
    await doToggle(id, false, '');
    return;
  }
  pendingToggle = { id, currentlyActive };
  document.getElementById('banReasonInput').value = '';
  document.getElementById('banReasonModal').style.display = 'flex';
}

document.getElementById('confirmBanBtn')?.addEventListener('click', async () => {
  if (!pendingToggle) return;
  const reason = document.getElementById('banReasonInput').value.trim();
  document.getElementById('banReasonModal').style.display = 'none';
  await doToggle(pendingToggle.id, pendingToggle.currentlyActive, reason);
  pendingToggle = null;
});

document.getElementById('cancelBanBtn')?.addEventListener('click', () => {
  document.getElementById('banReasonModal').style.display = 'none';
  pendingToggle = null;
});

async function doToggle(id, currentlyActive, reason) {
  try {
    const res = await auth.authFetch(`/api/admin/users/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !currentlyActive, reason })
    });
    if (res?.ok) {
      ui.toast(`User ${currentlyActive ? 'banned' : 'activated'}`, 'success');
      loadUsers(usersPage);
    } else {
      const data = await res.json();
      ui.toast(data.error || 'Failed to update user', 'error');
    }
  } catch {
    ui.toast('Failed to update user', 'error');
  }
}

let searchTimeout;
document.getElementById('userSearch')?.addEventListener('input', () => {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => loadUsers(1), 350);
});
document.getElementById('roleFilter')?.addEventListener('change', () => loadUsers(1));

// Owners
async function loadOwners() {
  const tbody = document.getElementById('ownersTableBody');
  tbody.innerHTML = '<tr><td colspan="6" class="text-center"><div class="spinner" style="margin:auto;"></div></td></tr>';
  try {
    const res = await auth.authFetch('/api/admin/users?role=owner&limit=100');
    const data = await res.json();
    const owners = data.users;

    const productCounts = await Promise.all(owners.map(async o => {
      const r = await auth.authFetch(`/api/admin/users/${o._id}`);
      if (!r) return 0;
      const d = await r.json();
      return d.products?.length || 0;
    }));

    tbody.innerHTML = owners.length ? owners.map((o, i) => `
      <tr>
        <td><strong>${esc(o.name)}</strong></td>
        <td class="text-sm text-muted">${esc(o.email)}</td>
        <td class="text-sm">${o.authMethod}</td>
        <td><span class="badge ${o.isActive ? 'badge-success' : 'badge-danger'}">${o.isActive ? 'Active' : 'Banned'}</span></td>
        <td>${productCounts[i]}</td>
        <td>
          <button class="btn btn-sm ${o.isActive ? 'btn-danger' : 'btn-outline'} toggle-owner"
                  data-id="${o._id}" data-active="${o.isActive}">
            ${o.isActive ? 'Ban' : 'Activate'}
          </button>
        </td>
      </tr>`).join('') : '<tr><td colspan="6" class="text-center text-muted">No owners found</td></tr>';

    tbody.querySelectorAll('.toggle-owner').forEach(btn => {
      btn.addEventListener('click', () => toggleUser(btn.dataset.id, btn.dataset.active === 'true'));
    });
  } catch {
    tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Failed to load owners</td></tr>';
  }
}

// All products — uses admin endpoint with owner search + sort
async function loadAdminProducts() {
  const tbody = document.getElementById('productsTableBody');
  tbody.innerHTML = '<tr><td colspan="5" class="text-center"><div class="spinner" style="margin:auto;"></div></td></tr>';
  const ownerSearch = document.getElementById('adminProductOwnerSearch')?.value || '';
  const sort = document.getElementById('adminProductSort')?.value || 'questions';
  const params = new URLSearchParams({ sort });
  if (ownerSearch) params.set('ownerSearch', ownerSearch);
  try {
    const res = await auth.authFetch(`/api/admin/products?${params}`);
    const data = await res.json();
    const products = data.products || [];
    tbody.innerHTML = products.length ? products.map(p => `
      <tr>
        <td><strong>${esc(p.name)}</strong></td>
        <td class="text-sm text-muted">${esc(p.ownerId?.name || '—')}</td>
        <td><span class="badge badge-muted">${p.category}</span></td>
        <td>${p.questionCount || 0}</td>
        <td>${p.hasManual ? '<span class="badge badge-success">Yes</span>' : '<span class="badge badge-danger">None</span>'}</td>
      </tr>`).join('') : '<tr><td colspan="5" class="text-center text-muted">No products</td></tr>';
  } catch {
    tbody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">Failed to load products</td></tr>';
  }
}

let productSearchTimeout;
document.getElementById('adminProductOwnerSearch')?.addEventListener('input', () => {
  clearTimeout(productSearchTimeout);
  productSearchTimeout = setTimeout(loadAdminProducts, 350);
});
document.getElementById('adminProductSort')?.addEventListener('change', loadAdminProducts);

// Init
initUser();
loadStats();
