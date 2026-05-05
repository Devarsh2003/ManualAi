export class ProductManager {
  constructor(auth) {
    this._auth = auth;
    this._products = [];
    this._activeProduct = null;
    this._onSelect = null;
  }

  onSelect(cb) { this._onSelect = cb; }

  async fetchAll({ search = '', category = 'All' } = {}) {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category && category !== 'All') params.set('category', category);
    const url = `/api/products?${params}`;
    const res = this._auth ? await this._auth.authFetch(url) : await fetch(url);
    if (!res) return [];
    const data = await res.json();
    this._products = data.products || [];
    return this._products;
  }

  async fetchMine() {
    const res = await this._auth.authFetch('/api/products/owner/mine');
    if (!res) return [];
    const data = await res.json();
    this._products = data.products || [];
    return this._products;
  }

  async create(payload) {
    const res = await this._auth.authFetch('/api/products', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res) return null;
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to create product');
    return data.product;
  }

  async update(id, payload) {
    const res = await this._auth.authFetch(`/api/products/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res) return null;
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Failed to update product');
    return data.product;
  }

  async delete(id) {
    const res = await this._auth.authFetch(`/api/products/${id}`, { method: 'DELETE' });
    if (!res) return false;
    return res.ok;
  }

  async uploadManual(productId, file) {
    const form = new FormData();
    form.append('manual', file);
    form.append('productId', productId);
    const res = await this._auth.authFetch('/api/manuals/upload', {
      method: 'POST',
      body: form
    });
    if (!res) return null;
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Upload failed');
    return data.manual;
  }

  async getManual(productId) {
    const res = await fetch(`/api/manuals/${productId}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.manual;
  }

  selectProduct(product) {
    this._activeProduct = product;
    if (this._onSelect) this._onSelect(product);
  }

  get activeProduct() { return this._activeProduct; }

  renderProductItem(product, isSelected = false) {
    const item = document.createElement('div');
    item.className = `product-item${isSelected ? ' selected' : ''}`;
    item.setAttribute('role', 'listitem');
    item.setAttribute('tabindex', '0');
    item.innerHTML = `
      <div class="product-item-name">${this._esc(product.name)}</div>
      <div class="product-item-meta">${product.category} · ${product.userQuestionCount !== undefined ? product.userQuestionCount : (product.questionCount || 0)} questions</div>
    `;
    item.addEventListener('click', () => this.selectProduct(product));
    item.addEventListener('keydown', e => { if (e.key === 'Enter') this.selectProduct(product); });
    return item;
  }

  _esc(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
