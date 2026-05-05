export class UIManager {
  constructor() {
    this._toastContainer = null;
  }

  initTheme() {
    const saved = localStorage.getItem('theme') || 'light';
    document.documentElement.setAttribute('data-theme', saved);
    this._bindToggle();
  }

  toggleDarkMode() {
    const current = document.documentElement.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
  }

  _bindToggle() {
    const btn = document.getElementById('themeToggle');
    if (btn) btn.addEventListener('click', () => this.toggleDarkMode());
  }

  toast(message, type = 'info', duration = 3500) {
    if (!this._toastContainer) {
      this._toastContainer = document.getElementById('toast-container');
    }
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    el.setAttribute('role', 'alert');
    this._toastContainer.appendChild(el);
    setTimeout(() => el.remove(), duration);
  }

  setLoading(btn, loading, text = 'Loading…') {
    if (!btn) return;
    if (loading) {
      btn.dataset.originalText = btn.textContent;
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner" style="width:16px;height:16px;"></span> ${text}`;
    } else {
      btn.disabled = false;
      btn.textContent = btn.dataset.originalText || btn.textContent;
    }
  }

  showModal(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'flex';
  }

  hideModal(id) {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  }

  switchPage(pageId) {
    document.querySelectorAll('.page-section').forEach(s => s.style.display = 'none');
    const target = document.getElementById(`page-${pageId}`);
    if (target) target.style.display = '';

    document.querySelectorAll('.nav-item').forEach(n => {
      n.classList.toggle('active', n.dataset.page === pageId);
      n.setAttribute('aria-current', n.dataset.page === pageId ? 'page' : 'false');
    });
  }

  formatDate(dateStr) {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric', month: 'short', day: 'numeric'
    });
  }

  formatRelative(dateStr) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return this.formatDate(dateStr);
  }

  initials(name = '') {
    return name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase() || '?';
  }

  renderMarkdown(text) {
    let html = text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

    // Fenced code blocks
    html = html.replace(/```[^\n]*\n?([\s\S]*?)```/g, '<pre><code>$1</code></pre>');

    // Headings
    html = html.replace(/^### (.+)$/gm, '<h3>$1</h3>');
    html = html.replace(/^## (.+)$/gm, '<h2>$1</h2>');
    html = html.replace(/^# (.+)$/gm, '<h1>$1</h1>');

    // Bold + italic (order matters)
    html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/\*(.+?)\*/g, '<em>$1</em>');

    // Inline code
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');

    // Unordered lists — group consecutive "- " lines into one <ul>
    html = html.replace(/((?:^- .+(?:\n|$))+)/gm, (match) => {
      const items = match.trim().split('\n')
        .map(l => `<li>${l.replace(/^- /, '').trim()}</li>`)
        .join('');
      return `<ul>${items}</ul>`;
    });

    // Ordered lists — group consecutive "N. " lines into one <ol>
    html = html.replace(/((?:^\d+\. .+(?:\n|$))+)/gm, (match) => {
      const items = match.trim().split('\n')
        .map(l => `<li>${l.replace(/^\d+\. /, '').trim()}</li>`)
        .join('');
      return `<ol>${items}</ol>`;
    });

    // Wrap remaining text blocks in <p>, preserving block elements
    const blocks = html.split(/\n{2,}/);
    html = blocks.map(block => {
      block = block.trim();
      if (!block) return '';
      if (/^<(h[1-6]|ul|ol|pre)/.test(block)) return block;
      return `<p>${block.replace(/\n/g, '<br>')}</p>`;
    }).filter(Boolean).join('');

    return html;
  }
}
