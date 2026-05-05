import { ui, auth } from '../app.js';
import { ProductManager } from '../classes/ProductManager.js';

if (!auth.guardPage('owner')) throw new Error('redirect');

const pm = new ProductManager(auth);
let editingProductId = null;
let uploadTargetProductId = null;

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

// Navigation
document.querySelectorAll('.nav-item[data-page]').forEach(btn => {
  btn.addEventListener('click', () => {
    ui.switchPage(btn.dataset.page);
    if (btn.dataset.page === 'analytics') loadAnalytics();
    if (btn.dataset.page === 'profile') loadProfile();
  });
});

document.getElementById('logoutBtn')?.addEventListener('click', () => auth.logout());

// Load products
async function loadProducts() {
  const grid = document.getElementById('productGrid');
  grid.innerHTML = '<div class="text-center"><div class="spinner"></div></div>';
  try {
    const products = await pm.fetchMine();

    let totalQuestions = 0;
    let manualsCount = 0;
    const manualStatuses = await Promise.all(products.map(p => pm.getManual(p._id)));
    manualStatuses.forEach(m => { if (m) manualsCount++; });
    products.forEach(p => { totalQuestions += p.questionCount || 0; });

    document.getElementById('statProducts').textContent = products.length;
    document.getElementById('statManuals').textContent = manualsCount;
    document.getElementById('statQuestions').textContent = totalQuestions;

    grid.innerHTML = '';
    if (!products.length) {
      grid.innerHTML = `<div class="card text-center" style="grid-column:1/-1;">
        <p class="text-muted">No products yet. Click <strong>+ Add Product</strong> to get started.</p>
      </div>`;
      return;
    }

    products.forEach((p, i) => {
      const manual = manualStatuses[i];
      const card = document.createElement('div');
      card.className = 'product-card';
      card.innerHTML = `
        <div class="product-card-header">
          <div>
            <h3>${esc(p.name)}</h3>
            <span class="badge badge-muted">${p.category}</span>
          </div>
          <div class="product-card-actions">
            <button class="btn btn-ghost btn-sm edit-btn" data-id="${p._id}" aria-label="Edit product">✏️</button>
            <button class="btn btn-ghost btn-sm delete-btn" data-id="${p._id}" aria-label="Delete product">🗑️</button>
          </div>
        </div>
        <p class="text-sm text-muted">${esc(p.description || 'No description')}</p>
        <div class="flex justify-between text-sm mt-1 text-muted">
          <span>💬 ${p.questionCount || 0} questions</span>
          <span>${manual ? `✅ ${manual.fileType === 'markdown' ? 'Markdown' : 'PDF'} uploaded` : '⚠️ No manual'}</span>
        </div>
        <div class="manual-upload-area ${manual ? 'has-manual' : ''} upload-trigger"
             data-id="${p._id}" data-name="${esc(p.name)}"
             role="button" tabindex="0"
             aria-label="${manual ? 'Replace manual' : 'Upload manual'}">
          ${manual
            ? `<div>✅ <strong>${esc(manual.originalName)}</strong></div>
               <div class="text-sm text-muted">${manual.totalPages} pages · ${manual.chunkCount || '?'} chunks</div>
               <div class="text-sm" style="color:var(--success)">Click to replace</div>`
            : `<div>📄 Upload Manual</div>
               <div class="text-sm text-muted">PDF, Markdown, or .txt</div>`}
        </div>`;
      grid.appendChild(card);
    });

    // Edit
    grid.querySelectorAll('.edit-btn').forEach(btn => {
      btn.addEventListener('click', () => openEditProduct(btn.dataset.id, products));
    });
    // Delete
    grid.querySelectorAll('.delete-btn').forEach(btn => {
      btn.addEventListener('click', () => confirmDelete(btn.dataset.id));
    });
    // Upload
    grid.querySelectorAll('.upload-trigger').forEach(area => {
      area.addEventListener('click', () => openUploadModal(area.dataset.id, area.dataset.name));
      area.addEventListener('keydown', e => {
        if (e.key === 'Enter') openUploadModal(area.dataset.id, area.dataset.name);
      });
    });
  } catch {
    grid.innerHTML = '<div class="text-center text-muted">Failed to load products.</div>';
  }
}

function esc(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Product modal
function openAddProduct() {
  editingProductId = null;
  document.getElementById('productModalTitle').textContent = 'Add Product';
  document.getElementById('productId').value = '';
  document.getElementById('productName').value = '';
  document.getElementById('productCategory').value = 'Home Appliance';
  document.getElementById('productDescription').value = '';
  document.getElementById('productFormError').style.display = 'none';
  ui.showModal('productModal');
}

function openEditProduct(id, products) {
  const p = products.find(x => x._id === id);
  if (!p) return;
  editingProductId = id;
  document.getElementById('productModalTitle').textContent = 'Edit Product';
  document.getElementById('productId').value = id;
  document.getElementById('productName').value = p.name;
  document.getElementById('productCategory').value = p.category;
  document.getElementById('productDescription').value = p.description || '';
  document.getElementById('productFormError').style.display = 'none';
  ui.showModal('productModal');
}

document.getElementById('addProductBtn')?.addEventListener('click', openAddProduct);
document.getElementById('closeProductModal')?.addEventListener('click', () => ui.hideModal('productModal'));
document.getElementById('cancelProductBtn')?.addEventListener('click', () => ui.hideModal('productModal'));

async function generateDescription() {
  const name = document.getElementById('productName').value.trim();
  if (!name) {
    ui.toast('Enter a product name first', 'warning');
    document.getElementById('productName').focus();
    return;
  }

  const descEl = document.getElementById('productDescription');
  if (descEl.value.trim()) {
    const ok = confirm('Replace the existing description with an AI-generated one?');
    if (!ok) return;
  }

  const btn = document.getElementById('generateDescBtn');
  const category = document.getElementById('productCategory').value;

  ui.setLoading(btn, true, '✨ Generating…');
  try {
    const res = await auth.authFetch('/api/products/generate-description', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, category })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed');
    descEl.value = data.description;
    descEl.focus();
    ui.toast('Description generated!', 'success');
  } catch (err) {
    ui.toast(err.message, 'error');
  } finally {
    ui.setLoading(btn, false);
  }
}

document.getElementById('generateDescBtn')?.addEventListener('click', generateDescription);

document.getElementById('productForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('saveProductBtn');
  const errEl = document.getElementById('productFormError');
  errEl.style.display = 'none';
  const payload = {
    name: document.getElementById('productName').value.trim(),
    category: document.getElementById('productCategory').value,
    description: document.getElementById('productDescription').value.trim()
  };
  ui.setLoading(btn, true, 'Saving…');
  try {
    if (editingProductId) {
      await pm.update(editingProductId, payload);
      ui.toast('Product updated!', 'success');
    } else {
      await pm.create(payload);
      ui.toast('Product created!', 'success');
    }
    ui.hideModal('productModal');
    loadProducts();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.style.display = 'block';
    ui.setLoading(btn, false);
  }
});

// Delete
async function confirmDelete(id) {
  if (!confirm('Delete this product and its manual? This cannot be undone.')) return;
  const ok = await pm.delete(id);
  if (ok) {
    ui.toast('Product deleted', 'success');
    loadProducts();
  } else {
    ui.toast('Failed to delete product', 'error');
  }
}

// Upload modal
function openUploadModal(productId, productName) {
  uploadTargetProductId = productId;
  document.getElementById('uploadModalTitle').textContent = 'Upload Manual';
  document.getElementById('uploadProductName').textContent = `Product: ${productName}`;
  document.getElementById('uploadProgress').style.display = 'none';
  document.getElementById('uploadError').style.display = 'none';
  document.getElementById('manualDropZone').innerHTML = `
    <div style="font-size:2.5rem;margin-bottom:.5rem;">📄</div>
    <p><strong>Click to upload</strong> or drag and drop</p>
    <p class="text-sm">PDF, Markdown (.md), or Text (.txt) — max 50MB</p>
    <p class="text-sm text-muted mt-1">Markdown recommended for best AI performance</p>`;
  document.getElementById('manualFileInput').value = '';
  ui.showModal('uploadModal');
}

document.getElementById('closeUploadModal')?.addEventListener('click', () => ui.hideModal('uploadModal'));

document.getElementById('manualDropZone')?.addEventListener('click', () => {
  document.getElementById('manualFileInput')?.click();
});

document.getElementById('manualFileInput')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if (!file || !uploadTargetProductId) return;

  const dropZone = document.getElementById('manualDropZone');
  const progress = document.getElementById('uploadProgress');
  const errEl = document.getElementById('uploadError');

  dropZone.style.display = 'none';
  progress.style.display = 'flex';
  errEl.style.display = 'none';

  try {
    const manual = await pm.uploadManual(uploadTargetProductId, file);
    progress.style.display = 'none';
    ui.hideModal('uploadModal');
    ui.toast(`Manual uploaded! ${manual.chunkCount} chunks indexed.`, 'success');
    loadProducts();
  } catch (err) {
    progress.style.display = 'none';
    dropZone.style.display = 'block';
    errEl.textContent = err.message;
    errEl.style.display = 'block';
  }
});

// Analytics
async function loadAnalytics() {
  const container = document.getElementById('analyticsContent');
  container.innerHTML = '<div class="spinner"></div>';
  try {
    const products = await pm.fetchMine();
    if (!products.length) {
      container.innerHTML = '<p class="text-muted">No products yet.</p>';
      return;
    }
    products.sort((a, b) => (b.questionCount || 0) - (a.questionCount || 0));
    const total = products.reduce((s, p) => s + (p.questionCount || 0), 0);
    container.innerHTML = `
      <div class="stats-row">
        <div class="stat-card"><div class="stat-value">${products.length}</div><div class="stat-label">Products</div></div>
        <div class="stat-card"><div class="stat-value">${total}</div><div class="stat-label">Total Questions</div></div>
      </div>
      <h3 class="mt-2 mb-2">Questions per Product</h3>
      <div class="table-wrap">
        <table class="data-table">
          <thead><tr><th>Product</th><th>Category</th><th>Questions</th></tr></thead>
          <tbody>${products.map(p => `
            <tr>
              <td>${esc(p.name)}</td>
              <td><span class="badge badge-muted">${p.category}</span></td>
              <td><strong>${p.questionCount || 0}</strong></td>
            </tr>`).join('')}
          </tbody>
        </table>
      </div>`;
  } catch {
    container.innerHTML = '<p class="text-muted">Failed to load analytics.</p>';
  }
}

// Profile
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
        <span class="badge badge-primary mt-1">Owner</span>
      </div>
    </div>
    <div class="card mt-2">
      <h3 class="mb-2">Account Info</h3>
      <div class="flex justify-between text-sm mb-1"><span class="text-muted">Joined</span><span>${ui.formatDate(user.createdAt)}</span></div>
      <div class="flex justify-between text-sm"><span class="text-muted">Sign-in method</span><span>${user.authMethod}</span></div>
    </div>
    ${changePassHtml}
    <button class="btn btn-danger mt-2" id="profileLogoutBtn">Sign Out</button>`;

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
