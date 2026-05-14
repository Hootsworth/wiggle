/**
 * AI Panel — The floating AI interaction panel that appears on text selection.
 */
(() => {
  'use strict';

  class AIPanel {
    constructor() {
      this.panel = null;
      this.selectedText = '';
      this.selectedImage = null; // Base64 data url
      this.isLoading = false;
      this.extensionId = chrome.runtime.id;
      this.history = []; // Session history
      this.isVoiceActive = false;
      this.recognition = null;
      this.activeDOMTarget = null;

      this._init();
      this._initSpeech();
    }

    _init() {
      document.addEventListener('mouseup', (e) => {
        if (!this.panel || !this.panel.contains(e.target)) {
          const selection = window.getSelection();
          const text = selection.toString().trim();
          if (text) {
            this.selectedText = text;
            this.selectedImage = null;
            if (selection.rangeCount > 0) {
               let node = selection.getRangeAt(0).commonAncestorContainer;
               if (node.nodeType === 3) node = node.parentNode;
               this.activeDOMTarget = node;
            }
            this._showContextMenu(e.clientX, e.clientY);
          } else {
            this.selectedText = '';
            const ctxMenu = document.querySelector('.wa-context-menu');
            if (ctxMenu && !ctxMenu.contains(e.target)) {
              ctxMenu.remove();
            }
          }
        }
      }, { capture: true });

      document.addEventListener('wiggle-ai-mode-changed', (e) => {
        if (!e.detail.active) this._hidePanel();
      });

      document.addEventListener('click', (e) => {
        if (!this.isRecording || e.target.closest('.wa-panel') || e.target.closest('#wa-agent-toast')) return;
        
        let selector = '';
        if (e.target.id) {
          selector = `#${e.target.id}`;
        } else if (e.target.className && typeof e.target.className === 'string') {
          selector = `${e.target.tagName.toLowerCase()}.${e.target.className.split(' ')[0]}`;
        } else {
          selector = e.target.tagName.toLowerCase();
        }
        
        this.macroSteps.push({ action: 'click', selector: selector });
        this._showToast(`Agent: Recorded Click on ${selector}`);
      }, true);

      // Auto-fill Detector
      const observer = new MutationObserver((mutations) => {
        mutations.forEach(m => {
          if (m.attributeName === 'class') {
            if (document.documentElement.classList.contains('wiggle-ai-mode')) {
               const inputs = document.querySelectorAll('input:not([type="hidden"]), textarea');
               if (inputs.length > 1) { // Probably a form
                 this._showToast("✨ Form Detected! Open Wiggle Chat and type /autofill to ghost-type securely.");
               }
            }
          }
        });
      });
      observer.observe(document.documentElement, { attributes: true });

      // Track the last clicked element silently for DOM Rewrite
      document.addEventListener('mousedown', (e) => {
         if (document.documentElement.classList.contains('wiggle-ai-mode')) {
            this.activeDOMTarget = e.target;
         }
      }, { capture: true });

      document.addEventListener('wiggle-text-selected', (e) => {
        const { text, x, y } = e.detail;
        this.selectedText = text;
        this.selectedImage = null;
        // activeDOMTarget is already set by mousedown!
        this._showContextMenu(x, y);
      });

      document.addEventListener('click', (e) => {
        if (document.documentElement.classList.contains('wiggle-ai-mode')) {
          if (e.target.tagName.toLowerCase() === 'img') {
            e.preventDefault();
            e.stopPropagation();
            this._handleImageClick(e.target, e.clientX, e.clientY);
          }
        }
      }, { capture: true });
      document.addEventListener('focusin', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable) {
          if (!this.panel || !this.panel.contains(e.target)) {
            this.lastActiveInput = e.target;
          }
        }
      });
    }

    _initSpeech() {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (SpeechRecognition) {
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = false;
        this.recognition.interimResults = false;

        this.recognition.onresult = (event) => {
          const transcript = event.results[0][0].transcript;
          if (this.panel) {
            const input = this.panel.querySelector('.wa-input');
            if (input) {
              input.value += (input.value ? ' ' : '') + transcript;
            }
          }
        };

        this.recognition.onend = () => {
          this.isVoiceActive = false;
          this._updateVoiceUI();
        };
      }
    }

    _handleImageClick(img, x, y) {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || img.width;
        canvas.height = img.naturalHeight || img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        this.selectedImage = canvas.toDataURL('image/jpeg');
      } catch (err) {
        console.warn('Wiggle AI: Canvas tainted by CORS, falling back to raw URL fetch.');
        this.selectedImage = img.src;
      }
      this.selectedText = ''; 
      this._showChatInterface(x, y);
    }

    _showContextMenu(x, y) {
      this._hidePanel();

      chrome.storage.local.get(['customShortcuts'], (res) => {
        const shortcutsStr = res.customShortcuts || 'Summarize, Explain, Translate';
        const shortcuts = shortcutsStr.split(',').map(s => s.trim()).filter(Boolean);

        this.panel = document.createElement('div');
        this.panel.className = 'wa-context-menu wa-visible';
        
        let html = `
          <button class="wa-ctx-btn" data-action="ask">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2.5"><path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            Ask
          </button>
        `;
        
        if (!this.selectedImage && this.selectedText) {
          const shortcuts = ['Ask AI', 'Summarize', 'Explain', 'Rewrite'];
          
          shortcuts.forEach(s => {
            html += `<button class="wa-ctx-btn" data-action="${s}">${s}</button>`;
          });
        }

        this.panel.innerHTML = html;
        this._applyAdaptiveTheme();
        this._positionPanel(x, y);
        document.body.appendChild(this.panel);

        this.panel.querySelectorAll('.wa-ctx-btn').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const action = btn.getAttribute('data-action');
            const panelX = parseInt(this.panel.style.left);
            const panelY = parseInt(this.panel.style.top);
            
            this._showChatInterface(panelX, panelY);
            
            if (action === 'Rewrite') {
              const input = this.panel.querySelector('.wa-input');
              if (input) {
                input.value = `/rewrite as a 5 year old`;
                input.focus();
                // Highlight text for quick replace
                input.setSelectionRange(9, 25);
              }
            } else if (action !== 'Ask AI') {
              this._askLLM(`Task: ${action}\n\nContext:\n"${this.selectedText}"`, true);
            }
          });
        });
      });
    }

    _showChatInterface(x, y) {
      if (this.panel) {
        this.panel.remove();
      }

      this.panel = document.createElement('div');
      this.panel.className = 'wa-panel wa-visible';
      this._applyAdaptiveTheme();
      
      let contextHTML = '';
      if (this.selectedImage) {
        contextHTML = `
          <div class="wa-context-preview">
            <img src="${this.selectedImage}" class="wa-img-preview" />
            <span>Image selected</span>
          </div>`;
      } else if (this.selectedText) {
        const trunc = this.selectedText.length > 50 ? this.selectedText.substring(0, 47) + '...' : this.selectedText;
        contextHTML = `
          <div class="wa-context-preview">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
            <span>"${this._escapeHTML(trunc)}"</span>
          </div>`;
      }

      this.panel.innerHTML = `
        <div class="wa-history-drawer">
          <div class="wa-history-header">Session History</div>
          <div class="wa-history-list" id="wa-history-list"></div>
        </div>

        <div class="wa-main-interface">
          <div class="wa-header">
            <div class="wa-logo" style="display: flex; align-items: center; gap: 6px;">
              <img src="${chrome.runtime.getURL('icons/logo.png')}" style="width: 20px; height: 20px; filter: drop-shadow(0 0 4px rgba(168, 85, 247, 0.4));" alt="Wiggle" />
              <span style="font-weight: 700;">Wiggle AI</span>
            </div>
            <div class="wa-header-actions">
              <button class="wa-icon-btn" data-action="history" title="History">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="12 8 12 12 14 14"/><circle cx="12" cy="12" r="10"/></svg>
              </button>
              <button class="wa-icon-btn" data-action="teach" title="Teach Agent (Record Skill)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="6"/><path d="M12 2v2M12 20v2M22 12h-2M4 12H2M19.07 4.93l-1.41 1.41M6.34 17.66l-1.41 1.41M19.07 19.07l-1.41-1.41M6.34 6.34L4.93 4.93"/></svg>
              </button>
              <button class="wa-icon-btn" data-action="extract" title="Smart Extract (CSV)">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3h18v18H3z"/><path d="M9 3v18"/><path d="M15 3v18"/><path d="M3 9h18"/><path d="M3 15h18"/></svg>
              </button>
              <button class="wa-icon-btn" data-action="expand" title="Expand Chat">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="15 3 21 3 21 9"></polyline><polyline points="9 21 3 21 3 15"></polyline><line x1="21" y1="3" x2="14" y2="10"></line><line x1="3" y1="21" x2="10" y2="14"></line></svg>
              </button>
              <button class="wa-icon-btn" data-action="settings" title="Settings">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path></svg>
              </button>
              <button class="wa-icon-btn" data-action="close" title="Close">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line></svg>
              </button>
            </div>
          </div>

          <div class="wa-content">
            <div class="wa-response-area" id="wa-response" style="display:none;"></div>
          </div>
          
          ${contextHTML}

          <div class="wa-input-area" style="flex-wrap: wrap;">
            <div id="wa-mention-chip" class="wa-mention-chip" style="display:none;">
              <span id="wa-mention-name"></span>
              <button id="wa-mention-close">&times;</button>
            </div>
            <div style="width: 100%; display: flex; align-items: center; gap: 12px; position: relative;">
              <div id="wa-mention-dropdown" class="wa-mention-dropdown" style="display:none;"></div>
              <button class="wa-mic-btn" id="wa-mic" title="Voice Dictation">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path><path d="M19 10v2a7 7 0 0 1-14 0v-2"></path><line x1="12" y1="19" x2="12" y2="23"></line><line x1="8" y1="23" x2="16" y2="23"></line></svg>
              </button>
              <input type="text" class="wa-input" placeholder="Message Wiggle AI (Type / for commands, @ for tabs)" autofocus />
              <button class="wa-send" data-action="custom-send">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>
              </button>
            </div>
          </div>
        </div>
      `;

      this._positionPanel(x, y);
      document.body.appendChild(this.panel);

      this.panel.querySelector('[data-action="close"]')?.addEventListener('click', () => this._hidePanel());
      this.panel.querySelector('[data-action="settings"]')?.addEventListener('click', () => {
        window.open(`chrome-extension://${this.extensionId}/popup/popup.html`, '_blank');
      });
      this.panel.querySelector('[data-action="history"]')?.addEventListener('click', () => {
        this.panel.classList.toggle('wa-drawer-open');
        this._renderHistory();
      });
      this.panel.querySelector('[data-action="expand"]')?.addEventListener('click', () => {
        this.panel.classList.toggle('wa-expanded');
      });
      this.panel.querySelector('[data-action="extract"]')?.addEventListener('click', () => {
        this._hidePanel();
        this._startExtractMode();
      });
      this.panel.querySelector('[data-action="teach"]')?.addEventListener('click', (e) => {
        if (!this.isRecording) {
          this.isRecording = true;
          this.macroSteps = [];
          e.currentTarget.style.color = '#ef4444'; // Red for recording
          e.currentTarget.title = "Stop Recording Macro";
          this._showToast("Agent: Teach Mode active. Click elements to record.");
        } else {
          this.isRecording = false;
          e.currentTarget.style.color = '';
          e.currentTarget.title = "Teach Agent (Record Skill)";
          this._saveMacro();
        }
      });

      // Voice
      const micBtn = this.panel.querySelector('#wa-mic');
      if (micBtn && this.recognition) {
        micBtn.addEventListener('click', () => {
          if (this.isVoiceActive) {
            this.recognition.stop();
          } else {
            this.recognition.start();
            this.isVoiceActive = true;
          }
          this._updateVoiceUI();
        });
      }

      // Drag Logic
      const header = this.panel.querySelector('.wa-header');
      if (header) {
        let isDragging = false;
        let startX, startY, initialLeft, initialTop;

        header.addEventListener('mousedown', (e) => {
          if (e.target.closest('button')) return;
          isDragging = true;
          startX = e.clientX;
          startY = e.clientY;
          const rect = this.panel.getBoundingClientRect();
          initialLeft = rect.left;
          initialTop = rect.top;
          this.panel.style.transition = 'none';
        });

        document.addEventListener('mousemove', (e) => {
          if (!isDragging) return;
          const dx = e.clientX - startX;
          const dy = e.clientY - startY;
          this.panel.style.left = `${initialLeft + dx}px`;
          this.panel.style.top = `${initialTop + dy}px`;
        });

        document.addEventListener('mouseup', () => {
          if (isDragging) {
            isDragging = false;
            this.panel.style.transition = '';
          }
        });
      }

      const input = this.panel.querySelector('.wa-input');
      const sendBtn = this.panel.querySelector('[data-action="custom-send"]');
      const dropdown = this.panel.querySelector('#wa-mention-dropdown');
      const chip = this.panel.querySelector('#wa-mention-chip');
      const chipName = this.panel.querySelector('#wa-mention-name');
      const chipClose = this.panel.querySelector('#wa-mention-close');

      let activeTabs = [];
      let mentionContext = null;

      // Handle @mentions
      input?.addEventListener('input', (e) => {
        const val = input.value;
        const match = val.match(/@([a-zA-Z0-9\s]*)$/);
        
        if (match && !mentionContext) {
          const query = match[1].toLowerCase();
          
          chrome.storage.local.get('waKnowledgeBase', (res) => {
            const kbDocs = res.waKnowledgeBase || [];
            if (activeTabs.length === 0) {
              chrome.runtime.sendMessage({ type: 'get-tabs' }, (tabRes) => {
                if (tabRes && tabRes.tabs) activeTabs = tabRes.tabs;
                renderDropdown(query, kbDocs);
              });
            } else {
              renderDropdown(query, kbDocs);
            }
          });
        } else {
          dropdown.style.display = 'none';
        }
      });

      const renderDropdown = (query, kbDocs = []) => {
        const filteredTabs = activeTabs.filter(t => t.title.toLowerCase().includes(query) && !t.url.startsWith('chrome'));
        const filteredKb = kbDocs.filter(k => k.title.toLowerCase().includes(query));
        
        if (filteredTabs.length === 0 && filteredKb.length === 0) {
          dropdown.style.display = 'none';
          return;
        }

        let html = '';
        filteredKb.slice(0, 3).forEach(k => {
          html += `
            <div class="wa-mention-item" data-title="${this._escapeHTML(k.title)}" data-type="kb" data-content="${this._escapeHTML(k.content)}">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#10b981" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg>
              <span>${this._escapeHTML(k.title)} (Local KB)</span>
            </div>
          `;
        });

        filteredTabs.slice(0, 5).forEach(t => {
          html += `
            <div class="wa-mention-item" data-id="${t.id}" data-title="${this._escapeHTML(t.title)}" data-type="tab">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><line x1="3" y1="9" x2="21" y2="9"></line><line x1="9" y1="21" x2="9" y2="9"></line></svg>
              <span>${this._escapeHTML(t.title.substring(0, 40))}</span>
            </div>
          `;
        });

        dropdown.innerHTML = html;
        dropdown.style.display = 'block';

        dropdown.querySelectorAll('.wa-mention-item').forEach(item => {
          item.addEventListener('click', () => {
            const type = item.getAttribute('data-type');
            if (type === 'kb') {
              mentionContext = { type: 'kb', title: item.getAttribute('data-title'), content: item.getAttribute('data-content') };
            } else {
              mentionContext = { type: 'tab', id: parseInt(item.getAttribute('data-id')), title: item.getAttribute('data-title') };
            }
            input.value = input.value.replace(/@[a-zA-Z0-9\s]*$/, '').trim();
            dropdown.style.display = 'none';
            chipName.textContent = '@' + mentionContext.title.substring(0, 25) + '...';
            chip.style.display = 'flex';
            input.focus();
          });
        });
      };

      chipClose?.addEventListener('click', () => {
        mentionContext = null;
        chip.style.display = 'none';
      });

      const sendCustom = async () => {
        const query = input?.value?.trim();
        if (query) {
          let prompt = query;
          input.value = '';
          dropdown.style.display = 'none';
          
          if (query.startsWith('/run ')) {
             const macroName = query.replace('/run ', '').trim();
             chrome.storage.local.get(['waMacros'], (res) => {
               const macros = res.waMacros || {};
               if (macros[macroName]) {
                 this._runMacro(macros[macroName]);
               } else {
                 this._showToast(`Agent: Skill '${macroName}' not found.`);
               }
             });
             return;
          }

          if (query.startsWith('/history ')) {
            const histQuery = query.replace('/history ', '').trim();
            this._showChatInterface(parseInt(this.panel.style.left) || window.innerWidth/2, parseInt(this.panel.style.top) || 20);
            const responseEl = this.panel?.querySelector('#wa-response');
            if (responseEl) {
              responseEl.style.display = 'block';
              responseEl.innerHTML = `<div class="wa-loading"><div class="wa-spinner"></div><span>Searching Semantic Memory...</span></div>`;
            }
            chrome.storage.local.get(['waSemanticHistory'], (res) => {
               const hist = res.waSemanticHistory || [];
               const histContext = hist.map(h => `URL: ${h.url}\nTITLE: ${h.title}\nCONTENT: ${h.text}`).join('\n\n');
               this._askLLM(`Task: Semantic Browser History Search.\nSearch Query: "${histQuery}"\n\nSearch through the following browser history pages and find the one that best matches the query. Provide a summary of the page and a clickable markdown link to the URL.\n\nBrowser History:\n${histContext}`);
            });
            return;
          }

          if (query.startsWith('/code ')) {
             const codeQuery = query.replace('/code ', '').trim();
             this._askLLM(`Task: Javascript Execution Sandbox.\nWrite ONLY raw executable javascript to solve this: ${codeQuery}\nOutput ONLY JS code, no markdown, no explanation.`);
             return;
          }

          if (query.startsWith('/inject ')) {
             const injectQuery = query.replace('/inject ', '').trim();
             this._askLLM(`Task: DOM Hallucination.\n${injectQuery}\nWrite ONLY raw javascript that uses document.body.appendChild or similar to inject the requested fully functional UI element into the DOM. Style it beautifully. Output ONLY JS code, no markdown, no explanation.`);
             return;
          }

          if (query.startsWith('/rewrite ') || query.startsWith('rewrite ')) {
             const rewriteQuery = query.replace('/rewrite ', '').replace('rewrite ', '').trim();
             this._askLLM(`Task: Rewrite the following text:\n"${this.selectedText}"\n\nInstruction: ${rewriteQuery}\nOutput ONLY the rewritten text. Do not output quotes, markdown formatting, or explanation.`, true);
             return;
          }

          if (query.startsWith('/autofill')) {
            const inputs = Array.from(document.querySelectorAll('input:not([type="hidden"]), textarea, select'));
            if (inputs.length === 0) {
               this._showToast("Agent: No input fields found on this page.");
               return;
            }
            
            // Map inputs
            const inputData = inputs.map((el, index) => {
               el.setAttribute('data-wa-autofill-id', index);
               return `[ID: ${index}] Name: ${el.name || el.id}, Placeholder: ${el.placeholder}, Type: ${el.type}`;
            }).join('\n');

            this._showChatInterface(parseInt(this.panel.style.left) || window.innerWidth/2, parseInt(this.panel.style.top) || 20);
            const responseEl = this.panel?.querySelector('#wa-response');
            if (responseEl) {
              responseEl.style.display = 'block';
              responseEl.innerHTML = `<div class="wa-loading"><div class="wa-spinner"></div><span>Ghost Typing into ${inputs.length} fields...</span></div>`;
            }

            this._askLLM(`Task: Ghost Auto-Fill Form.
I have a form with the following fields:
${inputData}

Determine the correct value for each field based on the User Long-Term Memory Profile. If unknown, leave blank or make a highly educated guess.
Return ONLY a valid JSON object where keys are the field IDs (e.g., "0", "1") and values are the text strings to type. DO NOT use markdown backticks.`);
            return;
          }

          if (query.startsWith('/chatvideo')) {
            if (!window.location.href.includes('youtube.com/watch')) {
              this._showToast("Agent: This feature only works on YouTube video pages.");
              return;
            }
            this._showChatInterface(parseInt(this.panel.style.left) || window.innerWidth/2, parseInt(this.panel.style.top) || 20);
            const responseEl = this.panel?.querySelector('#wa-response');
            if (responseEl) {
              responseEl.style.display = 'block';
              responseEl.innerHTML = `<div class="wa-loading"><div class="wa-spinner"></div><span>Extracting Hidden Subtitles...</span></div>`;
            }

            try {
              const html = document.body.innerHTML;
              const match = html.match(/"captionTracks":\[\{"baseUrl":"([^"]+)"/);
              if (match && match[1]) {
                const url = match[1].replace(/\\u0026/g, '&');
                const xmlRes = await fetch(url);
                const xmlText = await xmlRes.text();
                const parser = new DOMParser();
                const xmlDoc = parser.parseFromString(xmlText, "text/xml");
                const textNodes = xmlDoc.getElementsByTagName('text');
                let transcript = '';
                for (let i = 0; i < textNodes.length; i++) {
                  transcript += textNodes[i].textContent + ' ';
                }
                this._askLLM(`Task: Video Chat.\nThe user is asking a question about a video they are currently watching. Here is the full transcript of the video extracted directly from YouTube:\n\n${transcript.substring(0, 10000)}\n\nUser Question: ${query.replace('/chatvideo', '').trim()}`);
              } else {
                responseEl.innerHTML = `<div class="wa-text"><strong>❌ Extraction Failed</strong><br>No captions found for this video.</div>`;
              }
            } catch(e) {
              responseEl.innerHTML = `<div class="wa-text"><strong>❌ Extraction Error</strong><br>${this._escapeHTML(e.message)}</div>`;
            }
            return;
          }

          if (query.startsWith('/research ')) {
             const researchQuery = query.replace('/research ', '').trim();
             this._showChatInterface(parseInt(this.panel.style.left) || window.innerWidth/2, parseInt(this.panel.style.top) || 20);
             const responseEl = this.panel?.querySelector('#wa-response');
             if (responseEl) {
               responseEl.style.display = 'block';
               responseEl.innerHTML = `<div class="wa-loading"><div class="wa-spinner"></div><span>Deploying Swarm to Web...</span></div>`;
             }
             
             chrome.runtime.sendMessage({ type: 'swarm-research', query: researchQuery }, (res) => {
               if (res && res.success) {
                 this._askLLM(`Task: Swarm Research Report.\nI have deployed background agents to search the web for "${researchQuery}". Here are the extracted snippets from the live web:\n\n${res.data}\n\nSynthesize this into a beautifully formatted, concise research report for the user. Present the facts as an expert.`);
               } else {
                 responseEl.innerHTML = `<div class="wa-text"><strong>❌ Swarm Failed</strong><br>Could not retrieve data.</div>`;
               }
             });
             return;
          }

          if (mentionContext) {
            this.isLoading = true;
            const responseEl = this.panel?.querySelector('#wa-response');
            if (responseEl) {
              responseEl.style.display = 'block';
              responseEl.innerHTML = `<div class="wa-loading"><div class="wa-spinner"></div><span>Extracting @${this._escapeHTML(mentionContext.title.substring(0,15))}...</span></div>`;
            }

            try {
              let extractedText = '';
              if (mentionContext.type === 'kb') {
                extractedText = mentionContext.content;
              } else {
                const res = await new Promise(resolve => chrome.runtime.sendMessage({ type: 'get-tab-content', tabId: mentionContext.id }, resolve));
                extractedText = res?.content || 'No content found.';
              }
              prompt = `Reference Document Context ("${mentionContext.title}"):\n${extractedText}\n\nUser Request: ${query}`;
            } catch (e) {
              console.error(e);
            }
            
            mentionContext = null;
            chip.style.display = 'none';
            this.isLoading = false;
          } else if (this.selectedText) {
            prompt = `Context: "${this.selectedText}"\n\nUser: ${query}`;
          }

          this._askLLM(prompt);
        }
      };

      sendBtn?.addEventListener('click', sendCustom);
      input?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') sendCustom();
      });
      
      setTimeout(() => input?.focus(), 50);
    }

    _startExtractMode() {
      const overlay = document.createElement('div');
      overlay.className = 'wa-extract-overlay';
      document.body.appendChild(overlay);

      let startX, startY;
      let selectionBox = null;
      let isDragging = false;

      const onMouseDown = (e) => {
        isDragging = true;
        startX = e.clientX;
        startY = e.clientY;
        selectionBox = document.createElement('div');
        selectionBox.className = 'wa-extract-box';
        selectionBox.style.left = startX + 'px';
        selectionBox.style.top = startY + 'px';
        overlay.appendChild(selectionBox);
      };

      const onMouseMove = (e) => {
        if (!isDragging) return;
        const currentX = e.clientX;
        const currentY = e.clientY;
        selectionBox.style.width = Math.abs(currentX - startX) + 'px';
        selectionBox.style.height = Math.abs(currentY - startY) + 'px';
        selectionBox.style.left = Math.min(startX, currentX) + 'px';
        selectionBox.style.top = Math.min(startY, currentY) + 'px';
      };

      const onMouseUp = (e) => {
        if (!isDragging) return;
        isDragging = false;
        
        const rect = selectionBox.getBoundingClientRect();
        
        document.removeEventListener('mousedown', onMouseDown);
        document.removeEventListener('mousemove', onMouseMove);
        document.removeEventListener('mouseup', onMouseUp);
        overlay.remove();

        this._processExtraction(rect);
      };

      document.addEventListener('mousedown', onMouseDown);
      document.addEventListener('mousemove', onMouseMove);
      document.addEventListener('mouseup', onMouseUp);
    }

    _processExtraction(rect) {
      if (rect.width < 10 || rect.height < 10) return; // Ignore accidental clicks
      
      const elements = Array.from(document.querySelectorAll('*'));
      let extractedText = '';
      
      elements.forEach(el => {
        if (el.children.length > 5) return;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && 
            r.right >= rect.left && r.left <= rect.right && 
            r.bottom >= rect.top && r.top <= rect.bottom) {
          
          if (el.tagName === 'IMG' && el.src) extractedText += `[Image: ${el.src}]\n`;
          else if (el.tagName === 'A' && el.href) extractedText += `[Link: ${el.innerText} -> ${el.href}]\n`;
          else if (el.innerText && el.children.length === 0) extractedText += `${el.innerText}\n`;
        }
      });

      if (!extractedText.trim()) return;

      this._showChatInterface(rect.left + rect.width / 2, rect.bottom + 20);
      this._askLLM(`Task: Smart Data Extraction. Convert the following unstructured text extracted from a user-selected region of a webpage into a perfectly formatted, structured CSV format. The first row must be column headers. Output ONLY raw CSV text, do NOT output markdown code blocks. Do not explain anything.\n\nData:\n${extractedText.substring(0, 8000)}`);
    }

    _saveMacro() {
      if (this.macroSteps.length === 0) return;
      const macroName = prompt("Name this Skill (e.g., 'Daily Login'):");
      if (!macroName) return;
      
      chrome.storage.local.get(['waMacros'], (res) => {
        const macros = res.waMacros || {};
        macros[macroName] = this.macroSteps;
        chrome.storage.local.set({ waMacros: macros }, () => {
          this._showToast(`Agent: Skill '${macroName}' saved!`);
        });
      });
    }

    async _runMacro(steps) {
      this._showToast(`Agent: Running Skill...`);
      for (const step of steps) {
        await new Promise(r => setTimeout(r, 800));
        const el = document.querySelector(step.selector);
        if (el) {
          const oldShadow = el.style.boxShadow;
          el.style.boxShadow = '0 0 0 4px #10b981';
          el.click();
          setTimeout(() => el.style.boxShadow = oldShadow, 300);
        } else {
          this._showToast(`Agent: Element ${step.selector} not found!`);
        }
      }
      this._showToast(`Agent: Skill execution complete.`);
    }

    async _animateTextReplace(element, newText) {
      if (!element) return;
      const words = newText.split(' ');
      element.innerHTML = '';
      
      for (let i = 0; i < words.length; i++) {
         const span = document.createElement('span');
         span.textContent = words[i] + ' ';
         span.style.opacity = '0';
         span.style.transform = 'translateY(10px)';
         span.style.display = 'inline-block';
         span.style.transition = 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)';
         span.style.color = '#c084fc';
         element.appendChild(span);
         
         void span.offsetWidth; // Reflow
         
         span.style.opacity = '1';
         span.style.transform = 'translateY(0)';
         
         await new Promise(r => setTimeout(r, 40)); 
      }
      
      // Revert colors slowly after completion
      setTimeout(() => {
         Array.from(element.children).forEach(c => {
           c.style.transition = 'color 1s ease';
           c.style.color = '';
         });
      }, 1500);
    }

    _applyAdaptiveTheme() {
      try {
        const bg = window.getComputedStyle(document.body).backgroundColor;
        const rgb = bg.match(/\d+/g);
        if (rgb && rgb.length >= 3) {
          const brightness = (parseInt(rgb[0]) * 299 + parseInt(rgb[1]) * 587 + parseInt(rgb[2]) * 114) / 1000;
          if (brightness > 180) {
            this.panel.classList.add('wa-light-theme');
            return;
          }
        }
      } catch (e) {}
      this.panel.classList.remove('wa-light-theme');
    }

    _updateVoiceUI() {
      const micBtn = this.panel?.querySelector('#wa-mic');
      if (!micBtn) return;
      if (this.isVoiceActive) {
        micBtn.classList.add('wa-mic-active');
      } else {
        micBtn.classList.remove('wa-mic-active');
      }
    }

    _renderHistory() {
      const list = this.panel?.querySelector('#wa-history-list');
      if (!list) return;
      
      if (this.history.length === 0) {
        list.innerHTML = `<div style="color:var(--text-muted);font-size:12px;padding:12px;">No history in this session.</div>`;
        return;
      }

      list.innerHTML = this.history.map(item => `
        <div class="wa-history-item">
          <strong>You:</strong> ${this._escapeHTML(item.prompt.substring(0, 40))}...<br>
          <span style="color:#6366f1">AI:</span> ${this._escapeHTML(item.response.substring(0, 40))}...
        </div>
      `).join('');
    }

    _positionPanel(x, y) {
      const viewW = window.innerWidth;
      const viewH = window.innerHeight;
      
      this.panel.style.visibility = 'hidden';
      document.body.appendChild(this.panel);
      const rect = this.panel.getBoundingClientRect();
      
      let left = x - rect.width / 2;
      let top = y + 20;

      if (left < 16) left = 16;
      if (left + rect.width > viewW - 16) left = viewW - rect.width - 16;
      if (top + rect.height > viewH - 16) top = y - rect.height - 20;

      this.panel.style.left = left + 'px';
      this.panel.style.top = top + 'px';
      this.panel.style.visibility = 'visible';
    }

    async _askLLM(prompt, replaceInPlace = false) {
      if (this.isLoading) return;
      this.isLoading = true;

      const responseEl = this.panel?.querySelector('#wa-response');
      if (!responseEl) return;

      responseEl.style.display = 'block';
      responseEl.innerHTML = `
        <div class="wa-loading">
          <div class="wa-spinner"></div>
          <span>Thinking...</span>
        </div>
      `;

      // Build Memory Context
      let contextualPrompt = prompt;

      const storageRes = await new Promise(r => chrome.storage.local.get(['waUserMemory'], r));
      if (storageRes.waUserMemory) {
        contextualPrompt = `User Long-Term Memory Profile:\n${storageRes.waUserMemory}\n\n${contextualPrompt}`;
      }

      if (this.history.length > 0) {
        const recentHistory = this.history.slice(-4); // Last 4 interactions
        contextualPrompt = "Here is the conversation history so far for context:\n\n";
        recentHistory.forEach(h => {
          contextualPrompt += `User: ${h.prompt}\nAI: ${h.response}\n\n`;
        });
        if (storageRes.waUserMemory) {
           contextualPrompt += `User Long-Term Memory Profile:\n${storageRes.waUserMemory}\n\n`;
        }
        contextualPrompt += `Current User Request:\n${prompt}`;
      }

      try {
        const response = await new Promise((resolve) => {
          chrome.runtime.sendMessage({
            type: 'llm-request',
            prompt: contextualPrompt, // Send memory injected prompt
            image: this.selectedImage
          }, resolve);
        });

        if (response && response.success) {
          // Add to session history
          this.history.push({ prompt: prompt, response: response.text });
          if (this.panel.classList.contains('wa-drawer-open')) this._renderHistory();

          // CODE EXECUTION LOGIC
          if (prompt.includes('Task: Javascript Execution Sandbox.')) {
            try {
               const jsCode = response.text.replace(/```javascript|```js|```/g, '').trim();
               let result = eval(jsCode);
               responseEl.innerHTML = `<div class="wa-text"><strong>💻 Execution Complete</strong><br><pre>${this._escapeHTML(String(result))}</pre></div>`;
            } catch(e) {
               responseEl.innerHTML = `<div class="wa-text"><strong>❌ Sandbox Error</strong><br>${this._escapeHTML(e.message)}</div>`;
            }
            return;
          }

          // DOM INJECTION LOGIC
          if (prompt.includes('Task: DOM Hallucination.')) {
            try {
               const jsCode = response.text.replace(/```javascript|```js|```/g, '').trim();
               const script = document.createElement('script');
               script.textContent = jsCode;
               document.body.appendChild(script);
               responseEl.innerHTML = `<div class="wa-text"><strong>🪄 Reality Altered!</strong><br>Check the webpage.</div>`;
            } catch(e) {
               responseEl.innerHTML = `<div class="wa-text"><strong>❌ Injection Failed</strong><br>${this._escapeHTML(e.message)}</div>`;
            }
            return;
          }

          // CSV EXTRACTOR DOWNLOAD LOGIC
          if (prompt.includes('Task: Smart Data Extraction')) {
            const csvText = response.text.replace(/```csv|```/g, '').trim();
            const blob = new Blob([csvText], { type: 'text/csv' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `wiggle_extract_${Date.now()}.csv`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            responseEl.innerHTML = `<div class="wa-text"><strong>✅ Extraction Complete</strong><br>CSV file downloaded successfully!</div>`;
            return;
          }

          // GHOST AUTO-FILL LOGIC
          if (prompt.includes('Task: Ghost Auto-Fill Form.')) {
            try {
               const jsonText = response.text.replace(/```json|```/g, '').trim();
               const autofillData = JSON.parse(jsonText);
               let filled = 0;
               for (const id in autofillData) {
                  const el = document.querySelector(`[data-wa-autofill-id="${id}"]`);
                  if (el && autofillData[id]) {
                     el.value = autofillData[id];
                     el.dispatchEvent(new Event('input', {bubbles:true}));
                     el.dispatchEvent(new Event('change', {bubbles:true}));
                     el.style.boxShadow = '0 0 0 2px #c084fc';
                     filled++;
                  }
               }
               responseEl.innerHTML = `<div class="wa-text"><strong>✨ Ghost Auto-Fill Complete!</strong><br>Filled ${filled} fields securely.</div>`;
            } catch(e) {
               responseEl.innerHTML = `<div class="wa-text"><strong>❌ Auto-Fill Failed</strong><br>${this._escapeHTML(e.message)}</div>`;
            }
            return;
          }

          // REWRITE REPLACEMENT LOGIC
          if (prompt.includes('Task: Rewrite the following text:')) {
             if (this.activeDOMTarget) {
                // Strip markdown formatting if the model included it
                const cleanText = response.text.replace(/```[a-z]*|```/g, '').trim();
                this._animateTextReplace(this.activeDOMTarget, cleanText);
                responseEl.innerHTML = `<div class="wa-text"><strong>🪄 DOM Rewritten!</strong><br>The page has been modified.</div>`;
             } else {
                responseEl.innerHTML = `<div class="wa-text">${this._formatResponse(response.text)}</div>`;
             }
             return;
          }

          // IN-PLACE REPLACEMENT LOGIC
          if (replaceInPlace && this.lastActiveInput) {
            try {
              if (this.lastActiveInput.isContentEditable) {
                this.lastActiveInput.innerText = this.lastActiveInput.innerText.replace(this.selectedText, response.text);
              } else {
                this.lastActiveInput.value = this.lastActiveInput.value.replace(this.selectedText, response.text);
              }
              this.lastActiveInput.dispatchEvent(new Event('input', {bubbles:true}));
            } catch(e) {
              console.error("Wiggle AI: In-place text replacement failed.", e);
            }
          }

          // Wooshing Animation
          responseEl.innerHTML = `<div class="wa-text">${this._formatResponse(response.text)}</div>`;
          
        } else {
          const errMsg = response?.error || 'Unknown error occurred.';
          responseEl.innerHTML = `
            <div class="wa-error">
              <strong>API Error</strong><br>
              ${this._escapeHTML(errMsg)}
              <br><br>
              <a href="chrome-extension://${this.extensionId}/popup/popup.html" target="_blank" style="color:#60a5fa; text-decoration:underline;">Open Settings</a>
            </div>
          `;
        }
      } catch (err) {
        responseEl.innerHTML = `<div class="wa-error">Extension Error: ${this._escapeHTML(err.message)}</div>`;
      }

      this.isLoading = false;
    }

    _formatResponse(text) {
      return this._escapeHTML(text)
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code>$1</code>')
        .replace(/\n/g, '<br>');
    }

    _escapeHTML(str) {
      const div = document.createElement('div');
      div.textContent = str;
      return div.innerHTML;
    }

    _hidePanel() {
      if (this.panel) {
        const panelToHide = this.panel;
        panelToHide.classList.remove('wa-visible');
        setTimeout(() => {
          panelToHide.remove();
          if (this.panel === panelToHide) {
            this.panel = null;
          }
        }, 200);
      }
    }
  }

  window.__aiPanel = new AIPanel();
})();
