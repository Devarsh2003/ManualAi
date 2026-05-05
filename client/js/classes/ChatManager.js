export class ChatManager {
  constructor(auth, ui) {
    this._auth = auth;
    this._ui = ui;
    this._product = null;
    this._pendingImage = null;
    this._recognition = null;
    this._isListening = false;
    this._isVoiceInput = false;
    this._timerInterval = null;
    this._timerSeconds = 0;
    this._messageIndex = 0;

    this._messagesEl      = document.getElementById('chatMessages');
    this._inputEl         = document.getElementById('chatInput');
    this._sendBtn         = document.getElementById('sendBtn');
    this._voiceBtn        = document.getElementById('voiceBtn');
    this._imageBtn        = document.getElementById('imageBtn');
    this._imageInput      = document.getElementById('imageInput');
    this._imagePreviewArea  = document.getElementById('imagePreviewArea');
    this._imagePreviewThumb = document.getElementById('imagePreviewThumb');
    this._imagePreviewName  = document.getElementById('imagePreviewName');
    this._removeImageBtn  = document.getElementById('removeImageBtn');
    this._chatEmpty       = document.getElementById('chatEmpty');
    this._voiceOverlay    = document.getElementById('voiceOverlay');
    this._voiceTimerEl    = document.getElementById('voiceTimer');
    this._voiceStopBtn    = document.getElementById('voiceStopBtn');
    this._voiceWaveform   = document.getElementById('voiceWaveform');
    this._capturedBadge   = null;
    this._restartAttempts = 0;

    this._bindInputEvents();
    this._initVoice();
  }

  setProduct(product) {
    this._product = product;
    this._messageIndex = 0;
    this._clearPendingImage();
    if (this._inputEl) {
      this._inputEl.disabled = false;
      this._inputEl.placeholder = `Ask about ${product.name}…`;
    }
    if (this._sendBtn) this._sendBtn.disabled = false;
    if (this._voiceBtn) this._voiceBtn.disabled = false;
    if (this._imageBtn) this._imageBtn.disabled = false;
  }

  clearMessages() {
    if (!this._messagesEl) return;
    this._messagesEl.innerHTML = '';
    if (this._chatEmpty) {
      this._chatEmpty.style.display = '';
      this._messagesEl.appendChild(this._chatEmpty);
    }
  }

  renderHistory(messages) {
    if (!this._messagesEl) return;
    this._messagesEl.innerHTML = '';
    if (this._chatEmpty) this._chatEmpty.style.display = 'none';
    messages.forEach(m => this._appendMessage(m.role, m.content, m.imageUrl, m.suggestedQuestions, false, m.isVoice));
    this._messageIndex = messages.length;
    this._scrollBottom();
  }

  _appendMessage(role, content, imageUrl = null, suggestedQuestions = [], scroll = true, isVoice = false) {
    if (this._chatEmpty) this._chatEmpty.style.display = 'none';

    const wrap = document.createElement('div');
    wrap.className = `message ${role}`;

    const avatar = document.createElement('div');
    avatar.className = 'avatar';
    avatar.style.cssText = 'width:32px;height:32px;font-size:.75rem;flex-shrink:0;align-self:flex-start;';
    avatar.textContent = role === 'user' ? (this._auth.user?.name?.[0] || '?') : '🤖';
    if (role === 'user') avatar.style.background = 'var(--primary)';
    else avatar.style.background = 'var(--bg-input)';

    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';

    if (imageUrl) {
      const img = document.createElement('img');
      img.src = imageUrl;
      img.className = 'message-image';
      img.alt = 'Uploaded image';
      bubble.appendChild(img);
    }

    const contentEl = document.createElement('div');
    if (role === 'assistant') {
      const mainContent = content.replace(/\*\*You might also ask:\*\*[\s\S]*$/, '').trim();
      contentEl.innerHTML = this._ui.renderMarkdown(mainContent);
    } else {
      contentEl.textContent = content;
      if (isVoice) {
        const tag = document.createElement('span');
        tag.className = 'voice-msg-tag';
        tag.textContent = '🎙️ voice';
        contentEl.appendChild(tag);
      }
    }
    bubble.appendChild(contentEl);

    const time = document.createElement('div');
    time.className = 'message-time';
    time.textContent = this._ui.formatRelative(new Date().toISOString());
    bubble.appendChild(time);

    if (role === 'assistant') {
      const feedback = document.createElement('div');
      feedback.className = 'message-feedback';
      const idx = this._messageIndex++;
      ['👍', '👎'].forEach((emoji, i) => {
        const btn = document.createElement('button');
        btn.className = 'feedback-btn';
        btn.textContent = emoji;
        btn.setAttribute('aria-label', i === 0 ? 'Helpful' : 'Not helpful');
        btn.addEventListener('click', () => {
          feedback.querySelectorAll('.feedback-btn').forEach(b => b.classList.remove('active'));
          btn.classList.add('active');
          this._sendFeedback(idx, i === 0 ? 'up' : 'down');
        });
        feedback.appendChild(btn);
      });
      bubble.appendChild(feedback);

      if (suggestedQuestions?.length) {
        const sqWrap = document.createElement('div');
        sqWrap.className = 'suggested-questions';
        suggestedQuestions.forEach(q => {
          const btn = document.createElement('button');
          btn.className = 'suggested-q';
          btn.textContent = q;
          btn.addEventListener('click', () => {
            if (this._inputEl) this._inputEl.value = q;
            this._sendMessage();
          });
          sqWrap.appendChild(btn);
        });
        bubble.appendChild(sqWrap);
      }
    }

    wrap.appendChild(avatar);
    wrap.appendChild(bubble);
    this._messagesEl.appendChild(wrap);

    if (scroll) this._scrollBottom();
    return wrap;
  }

  _addTypingIndicator() {
    const wrap = document.createElement('div');
    wrap.className = 'message assistant';
    wrap.id = 'typingIndicator';
    wrap.innerHTML = `
      <div class="avatar" style="width:32px;height:32px;font-size:.75rem;flex-shrink:0;align-self:flex-start;background:var(--bg-input);">🤖</div>
      <div class="message-bubble">
        <div class="typing-dots"><span></span><span></span><span></span></div>
      </div>`;
    this._messagesEl.appendChild(wrap);
    this._scrollBottom();
    return wrap;
  }

  async _sendMessage() {
    if (!this._product || !this._inputEl) return;
    const question = this._inputEl.value.trim();
    if (!question) return;

    const isVoice = this._isVoiceInput;
    this._isVoiceInput = false;
    if (this._capturedBadge) this._capturedBadge.classList.remove('visible');

    this._inputEl.value = '';
    this._inputEl.style.height = 'auto';
    this._sendBtn.disabled = true;

    this._appendMessage('user', question, this._pendingImage?.preview || null, [], true, isVoice);

    const typing = this._addTypingIndicator();

    try {
      let data;
      if (this._pendingImage) {
        const form = new FormData();
        form.append('image', this._pendingImage.file);
        form.append('question', question);
        form.append('productId', this._product._id);
        form.append('isVoice', isVoice);
        const res = await this._auth.authFetch('/api/chat/image', { method: 'POST', body: form });
        data = res ? await res.json() : null;
      } else {
        const res = await this._auth.authFetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ question, productId: this._product._id, isVoice })
        });
        data = res ? await res.json() : null;
      }

      typing.remove();
      this._clearPendingImage();

      if (data?.answer) {
        const msgWrap = this._appendMessage('assistant', data.answer, null, data.suggestedQuestions);
        if (data.offerWebSearch) {
          this._appendWebSearchBtn(msgWrap.querySelector('.message-bubble'), question);
        }
      } else {
        const msg = data?.error || 'Sorry, something went wrong. Please try again.';
        this._appendMessage('assistant', msg);
      }
    } catch (err) {
      typing.remove();
      this._appendMessage('assistant', 'Connection error. Please check your network and try again.');
    } finally {
      this._sendBtn.disabled = false;
    }
  }

  async _sendFeedback(messageIndex, feedback) {
    if (!this._product) return;
    await this._auth.authFetch('/api/chat/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ productId: this._product._id, messageIndex, feedback })
    });
  }

  _clearPendingImage() {
    this._pendingImage = null;
    if (this._imagePreviewArea) this._imagePreviewArea.classList.remove('visible');
    if (this._imageInput) this._imageInput.value = '';
  }

  _bindInputEvents() {
    if (this._sendBtn) {
      this._sendBtn.addEventListener('click', () => this._sendMessage());
    }
    if (this._inputEl) {
      this._inputEl.addEventListener('keydown', e => {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); this._sendMessage(); }
      });
      this._inputEl.addEventListener('input', () => {
        this._inputEl.style.height = 'auto';
        this._inputEl.style.height = Math.min(this._inputEl.scrollHeight, 120) + 'px';
        // If user edits the textarea manually, clear voice flag
        if (this._isVoiceInput && this._inputEl.value === '') {
          this._isVoiceInput = false;
          if (this._capturedBadge) this._capturedBadge.classList.remove('visible');
        }
      });
    }
    if (this._imageBtn) {
      this._imageBtn.addEventListener('click', () => this._imageInput?.click());
    }
    if (this._imageInput) {
      this._imageInput.addEventListener('change', e => {
        const file = e.target.files[0];
        if (!file) return;
        const preview = URL.createObjectURL(file);
        this._pendingImage = { file, preview };
        if (this._imagePreviewThumb) this._imagePreviewThumb.src = preview;
        if (this._imagePreviewName) this._imagePreviewName.textContent = file.name;
        if (this._imagePreviewArea) this._imagePreviewArea.classList.add('visible');
      });
    }
    if (this._removeImageBtn) {
      this._removeImageBtn.addEventListener('click', () => this._clearPendingImage());
    }
  }

  _initVoice() {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (this._voiceBtn) {
        this._voiceBtn.title = 'Voice input not supported in this browser';
        this._voiceBtn.style.opacity = '.4';
        this._voiceBtn.disabled = true;
      }
      return;
    }

    // Inject "🎙️ Voice" captured badge into .chat-actions before Send button
    this._capturedBadge = document.createElement('span');
    this._capturedBadge.className = 'voice-captured-badge';
    this._capturedBadge.innerHTML = '🎙️ Voice <button class="voice-badge-dismiss" aria-label="Clear voice input" title="Clear voice input">×</button>';
    this._capturedBadge.querySelector('.voice-badge-dismiss').addEventListener('click', () => {
      this._isVoiceInput = false;
      if (this._inputEl) this._inputEl.value = '';
      this._capturedBadge.classList.remove('visible');
    });
    this._sendBtn?.parentElement?.insertBefore(this._capturedBadge, this._sendBtn);

    // Wire overlay stop button and Esc key
    this._voiceStopBtn?.addEventListener('click', () => this._stopListening(false));
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && this._isListening) this._stopListening(true);
    });

    this._recognition = new SpeechRec();
    this._recognition.lang = 'en-US';
    this._recognition.continuous = false;
    this._recognition.interimResults = false;

    this._recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      if (this._inputEl) {
        this._inputEl.value = transcript;
        this._inputEl.style.height = 'auto';
        this._inputEl.style.height = Math.min(this._inputEl.scrollHeight, 120) + 'px';
      }
      this._isVoiceInput = true;
      if (this._capturedBadge) this._capturedBadge.classList.add('visible');
      this._stopListening(false);
    };

    this._recognition.onerror = (e) => {
      this._stopListening(true);
      const messages = {
        'not-allowed': 'Microphone access denied. Click the 🔒 icon in your address bar and allow microphone.',
        'no-speech':   'No speech detected. Please try again.',
        'network':     'Speech recognition needs internet. Check your connection.',
        'aborted':     '',
      };
      const msg = messages[e.error];
      if (msg) this._ui.toast(msg, e.error === 'not-allowed' ? 'error' : 'warning');
    };

    this._recognition.onend = () => {
      if (!this._isListening) return;
      if (this._restartAttempts < 3) {
        this._restartAttempts++;
        try { this._recognition.start(); return; } catch {}
      }
      this._stopListening(false);
    };

    if (this._voiceBtn) {
      this._voiceBtn.addEventListener('click', async () => {
        if (this._isListening) { this._stopListening(true); return; }

        // Warn Brave users
        if (navigator.brave) {
          this._ui.toast('Brave detected — if voice fails, disable Shields for this page or try Chrome', 'warning');
        }

        // Check mic permission
        if (navigator.permissions) {
          try {
            const perm = await navigator.permissions.query({ name: 'microphone' });
            if (perm.state === 'denied') {
              this._ui.toast('Microphone access denied. Click the 🔒 icon in your address bar and allow microphone.', 'error');
              return;
            }
          } catch {}
        }

        this._startListening();
      });
    }
  }

  _startListening() {
    if (!this._recognition) return;
    this._restartAttempts = 0;
    this._isListening = true;
    if (this._voiceBtn) {
      this._voiceBtn.classList.add('active');
      this._voiceBtn.title = 'Recording… click to cancel';
      this._voiceBtn.innerHTML = '⏹️';
    }
    if (this._voiceOverlay) this._voiceOverlay.classList.add('active');
    if (this._voiceWaveform) this._voiceWaveform.classList.remove('paused');
    this._startTimer();
    this._recognition.start();
  }

  _stopListening(cancelled = false) {
    this._isListening = false;
    if (this._voiceBtn) {
      this._voiceBtn.classList.remove('active');
      this._voiceBtn.title = 'Voice input';
      this._voiceBtn.innerHTML = '<i data-lucide="mic"></i>';
      if (window.lucide) window.lucide.createIcons();
    }
    if (this._voiceOverlay) this._voiceOverlay.classList.remove('active');
    if (this._voiceWaveform) this._voiceWaveform.classList.add('paused');
    this._stopTimer();
    if (cancelled) {
      this._isVoiceInput = false;
      if (this._capturedBadge) this._capturedBadge.classList.remove('visible');
    }
    try { this._recognition?.stop(); } catch {}
  }

  _startTimer() {
    this._timerSeconds = 0;
    this._updateTimerDisplay();
    this._timerInterval = setInterval(() => {
      this._timerSeconds++;
      this._updateTimerDisplay();
      if (this._timerSeconds >= 60) this._stopListening(false);
    }, 1000);
  }

  _stopTimer() {
    clearInterval(this._timerInterval);
    this._timerInterval = null;
  }

  _updateTimerDisplay() {
    if (!this._voiceTimerEl) return;
    const m = Math.floor(this._timerSeconds / 60);
    const s = this._timerSeconds % 60;
    this._voiceTimerEl.textContent = `${m}:${String(s).padStart(2, '0')}`;
  }

  _appendWebSearchBtn(bubble, question) {
    const btn = document.createElement('button');
    btn.className = 'web-search-offer-btn';
    btn.textContent = '🌐 Search the web for this';
    btn.addEventListener('click', async () => {
      btn.disabled = true;
      btn.textContent = '🔍 Searching…';
      await this._doWebSearch(question, bubble);
    });
    bubble.appendChild(btn);
  }

  async _doWebSearch(question, offerBubble) {
    const typing = this._addTypingIndicator();
    try {
      const res = await this._auth.authFetch('/api/chat/web-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, productId: this._product._id })
      });
      const data = res ? await res.json() : null;
      typing.remove();
      if (data?.answer) {
        const msgWrap = this._appendMessage('assistant', data.answer, null, []);
        if (data.sources?.length) {
          this._appendSources(msgWrap.querySelector('.message-bubble'), data.sources);
        }
        offerBubble?.querySelector('.web-search-offer-btn')?.remove();
      } else {
        this._appendMessage('assistant', data?.error || 'Web search failed. Please try again.');
      }
    } catch {
      typing.remove();
      this._appendMessage('assistant', 'Connection error during web search.');
    }
  }

  _appendSources(bubble, sources) {
    const wrap = document.createElement('div');
    wrap.className = 'web-search-sources';
    wrap.innerHTML = '<div class="web-sources-label">🌐 Sources</div>';
    sources.forEach(s => {
      const a = document.createElement('a');
      a.className = 'web-source-item';
      a.href = s.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = s.title;
      wrap.appendChild(a);
    });
    bubble.appendChild(wrap);
  }

  _scrollBottom() {
    if (this._messagesEl) {
      this._messagesEl.scrollTop = this._messagesEl.scrollHeight;
    }
  }
}
