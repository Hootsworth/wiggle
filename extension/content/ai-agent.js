(() => {
  'use strict';

  class AIAgent {
    constructor() {
      this.fakeCursor = null;
      this.spotlight = null;
      this.isActive = false;
      this._init();
    }

    _init() {
      // Create Spotlight
      this.spotlight = document.createElement('div');
      this.spotlight.className = 'wa-spotlight';
      this.spotlight.innerHTML = `
        <div class="wa-spotlight-inner">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#6366f1" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          <input type="text" id="wa-agent-input" placeholder="What should the AI do? (e.g. 'Search for cats', 'Click the first link')" autocomplete="off" spellcheck="false" />
        </div>
      `;
      document.body.appendChild(this.spotlight);

      // Listen for Ctrl+K / Cmd+K
      document.addEventListener('keydown', (e) => {
        if (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey)) {
          if (document.documentElement.classList.contains('wiggle-ai-mode')) {
            e.preventDefault();
            this.spotlight.classList.add('active');
            setTimeout(() => this.spotlight.querySelector('input').focus(), 50);
          }
        }

        // Global Esc listeners
        if (e.key === 'Escape') {
          if (e.metaKey) {
            this._stopAgent(true); // Return home
          } else {
            this.spotlight.classList.remove('active');
            this._stopAgent(false);
          }
        }
      });

      this.spotlight.querySelector('input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.value.trim()) {
          this._startAgent(e.target.value.trim());
          this.spotlight.classList.remove('active');
          e.target.value = '';
        }
      });

      // Resume agent on page load
      chrome.storage.local.get(['waAgentActive', 'waAgentTask', 'waAgentStartUrl'], (res) => {
        if (res.waAgentActive) {
          this._resumeAgent(res.waAgentTask, res.waAgentStartUrl);
        }
      });
    }

    _startAgent(task) {
      chrome.storage.local.set({
        waAgentActive: true,
        waAgentTask: task,
        waAgentStartUrl: window.location.href,
        waAgentHistory: [] // To prevent infinite loops
      }, () => {
        this._resumeAgent(task, window.location.href);
      });
    }

    _stopAgent(returnHome) {
      chrome.storage.local.get(['waAgentActive', 'waAgentStartUrl'], (res) => {
        if (res.waAgentActive) {
          chrome.storage.local.set({ waAgentActive: false }, () => {
            this.isActive = false;
            document.body.classList.remove('wa-agent-border');
            if (this.fakeCursor) this.fakeCursor.remove();
            this.fakeCursor = null;
            
            if (returnHome && res.waAgentStartUrl) {
              window.location.href = res.waAgentStartUrl;
            }
          });
        }
      });
    }

    _injectSniperBadges() {
      this.sniperMap = new Map();
      this.sniperBadges = [];
      const elements = document.querySelectorAll('a, button, input, textarea, select, [role="button"], [tabindex="0"], label, .btn');
      let counter = 1;

      elements.forEach(el => {
        const rect = el.getBoundingClientRect();
        // Ignore invisible or tiny elements
        if (rect.width > 5 && rect.height > 5 && window.getComputedStyle(el).visibility !== 'hidden' && window.getComputedStyle(el).opacity !== '0') {
          // Check if it's visible in viewport
          if (rect.top >= 0 && rect.left >= 0 && rect.bottom <= (window.innerHeight || document.documentElement.clientHeight)) {
            const badge = document.createElement('div');
            badge.className = 'wa-sniper-badge';
            badge.textContent = String(counter);
            badge.style.left = `${rect.left + window.scrollX}px`;
            badge.style.top = `${rect.top + window.scrollY}px`;
            document.body.appendChild(badge);
            this.sniperBadges.push(badge);
            this.sniperMap.set(`E${counter}`, el); // Keep E prefix for compatibility
            counter++;
          }
        }
      });
      return this.sniperMap;
    }

    _removeSniperBadges() {
      this.sniperBadges?.forEach(b => b.remove());
      this.sniperBadges = [];
    }

    async _resumeAgent(task, startUrl) {
      this.isActive = true;
      document.body.classList.add('wa-agent-border');

      if (!this.fakeCursor) {
        this.fakeCursor = document.createElement('div');
        this.fakeCursor.className = 'wa-agent-cursor';
        document.body.appendChild(this.fakeCursor);
      }

      // Loop step
      if (!this.isActive) return;
      await new Promise(r => setTimeout(r, 1000)); // wait for DOM stability

      // Overwrite parseDOM with Sniper Vision
      const elementsMap = this._injectSniperBadges();
      this.elementsMap = elementsMap; // Save for execution

      if (elementsMap.size === 0) {
        this._showToast("Agent: No interactive elements found in view.");
        this._removeSniperBadges();
        this._stopAgent(false);
        return;
      }

      // Allow DOM to render badges
      await new Promise(r => setTimeout(r, 100));

      let screenshotUrl = null;
      try {
        const res = await new Promise(r => chrome.runtime.sendMessage({ type: 'capture-screenshot' }, r));
        screenshotUrl = res?.dataUrl || null;
      } catch (e) {}

      // Immediately remove badges so user doesn't see them long
      this._removeSniperBadges();

      const prompt = `You are an autonomous web agent. Look at the attached screenshot. I have overlaid tiny red numbered badges (e.g., '1', '2') over every clickable element. The user wants to: "${task}"
Current URL: ${window.location.href}

Decide the NEXT single action to progress the task. To interact with an element, use its badge number prefixed with 'E' (e.g., if badge is '5', id is 'E5').
Return ONLY valid JSON with no markdown formatting.
{
  "action": "click" | "type" | "done" | "scroll",
  "id": "E...", // e.g. E5
  "value": "text to type if action is type",
  "reason": "short explanation of what you are doing"
}`;

      try {
        const response = await new Promise(resolve => chrome.runtime.sendMessage({ type: 'llm-request', prompt: prompt, image: screenshotUrl }, resolve));
        
        if (response && response.success) {
          // LLMs sometimes wrap json in markdown
          const jsonMatch = response.text.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            const data = JSON.parse(jsonMatch[0]);
            this._showToast(`Agent: ${data.reason}`);

            const actionType = String(data.action).toLowerCase().trim();

            if (actionType === 'done') {
              this._showToast("Agent: Task Completed.");
              this._stopAgent(false);
              return;
            }

            if (actionType === 'scroll') {
              window.scrollBy({ top: window.innerHeight / 1.5, behavior: 'smooth' });
              setTimeout(() => {
                if (this.isActive) this._resumeAgent(task, startUrl);
              }, 1000);
              return;
            }

            // Clean the ID in case the LLM returned "[E4]" or " E4" instead of "E4"
            const cleanId = String(data.id || '').replace(/[^a-zA-Z0-9]/g, '');
            const target = elementsMap[cleanId];

            if (target) {
              const rect = target.getBoundingClientRect();
              const x = rect.left + rect.width / 2;
              const y = rect.top + rect.height / 2;
              
              // Move cursor
              this.fakeCursor.style.left = `${x}px`;
              this.fakeCursor.style.top = `${y}px`;

              // Simulate delay for movement
              setTimeout(() => {
                if (!this.isActive) return;
                
                if (actionType === 'click') {
                  this.fakeCursor.classList.add('clicking');
                  setTimeout(() => {
                    this.fakeCursor.classList.remove('clicking');
                    
                    target.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
                    target.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
                    target.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
                    target.click();
                    
                    // If no navigation happens, trigger next loop after 2.5s
                    setTimeout(() => {
                      if (this.isActive) this._resumeAgent(task, startUrl);
                    }, 2500);
                  }, 200);
                } else if (actionType === 'type') {
                  target.focus();
                  target.value = data.value || '';
                  target.dispatchEvent(new Event('input', { bubbles: true }));
                  target.dispatchEvent(new Event('change', { bubbles: true }));
                  
                  // Emulate hitting "Enter" to submit searches/forms
                  setTimeout(() => {
                    target.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true }));
                    if (target.form) target.form.submit();
                  }, 500);
                  
                  setTimeout(() => {
                    if (this.isActive) this._resumeAgent(task, startUrl);
                  }, 2000);
                } else {
                   // Fallback for unknown action
                   setTimeout(() => {
                     if (this.isActive) this._resumeAgent(task, startUrl);
                   }, 1000);
                }
              }, 600); // 600ms transition time
            } else {
               // Target not found
               this._showToast("Agent: Element ID not found (" + cleanId + "). Retrying...");
               setTimeout(() => {
                 if (this.isActive) this._resumeAgent(task, startUrl);
               }, 1000);
            }
          } else {
             // Invalid JSON
             setTimeout(() => {
               if (this.isActive) this._resumeAgent(task, startUrl);
             }, 1000);
          }
        }
      } catch (err) {
        console.error("Agent error", err);
        this._stopAgent(false);
      }
    }

    _parseDOM() {
      const elements = Array.from(document.querySelectorAll('a, button, input, textarea, [role="button"], [role="link"], select'));
      let domString = '';
      const elementsMap = {};
      
      let counter = 0;
      elements.forEach(el => {
        const rect = el.getBoundingClientRect();
        // Only get elements relatively in the viewport bounds
        if (rect.width > 0 && rect.height > 0 && rect.top >= -window.innerHeight && rect.top <= window.innerHeight * 2) {
          const id = `E${counter++}`;
          elementsMap[id] = el;
          const tag = el.tagName.toLowerCase();
          const type = el.type || '';
          let text = el.innerText || el.value || el.placeholder || el.getAttribute('aria-label') || '';
          text = text.replace(/\n/g, ' ').substring(0, 50).trim();
          
          if (text || type === 'text' || type === 'search') {
             domString += `[${id}] ${tag} ${type ? '('+type+')' : ''}: "${text}"\n`;
          }
        }
      });
      return { domString, elementsMap };
    }

    _showToast(msg) {
      let toast = document.getElementById('wa-agent-toast');
      if (!toast) {
        toast = document.createElement('div');
        toast.id = 'wa-agent-toast';
        document.body.appendChild(toast);
      }
      toast.innerText = msg;
      toast.classList.add('visible');
      // Extend visibility time so user can read agent intent
      setTimeout(() => toast.classList.remove('visible'), 4000);
    }
  }

  window.__aiAgent = new AIAgent();
})();
