/**
 * AI Cursor — Manages the custom cursor state and visual feedback
 * Activates on wiggle, provides selection-based AI interactions.
 */
(() => {
  'use strict';

  class AICursor {
    constructor() {
      this.isAIMode = false;
      this.cursorOverlay = null;
      this.glowTrail = [];
      this.maxTrailLength = 12;
      this.animFrame = null;

      this._init();
    }

    _init() {
      // Listen for wiggle events
      document.addEventListener('wiggle-detected', (e) => {
        this.toggle(e.detail);
      });

      // Listen for Escape to deactivate
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && this.isAIMode) {
          this.deactivate();
        }
      });

      // Track mouse for glow trail
      document.addEventListener('mousemove', (e) => {
        if (!this.isAIMode) return;
        this._updateTrail(e.clientX, e.clientY);
      }, { passive: true });

      // Handle text selection in AI mode
      document.addEventListener('mouseup', (e) => {
        if (!this.isAIMode) return;
        
        // Ignore clicks inside our AI panel/UI to prevent re-triggering
        if (e.target.closest('.wa-panel') || e.target.closest('.wa-context-menu')) {
          return;
        }

        const selection = window.getSelection();
        const text = selection?.toString().trim();
        if (text && text.length > 0) {
          setTimeout(() => {
            this._onTextSelected(text, e.clientX, e.clientY);
          }, 50);
        }
      });
    }

    toggle(detail) {
      if (this.isAIMode) {
        this.deactivate();
      } else {
        this.activate(detail);
      }
    }

    activate(detail) {
      if (this.isAIMode) return;
      this.isAIMode = true;

      // Add AI mode class to document
      document.documentElement.classList.add('wiggle-ai-mode');

      // Create activation burst effect
      this._createActivationBurst(detail?.x || 0, detail?.y || 0);

      // Show status indicator
      this._showStatusIndicator();

      // Start trail rendering
      this._renderTrail();

      // Notify panel
      document.dispatchEvent(new CustomEvent('wiggle-ai-mode-changed', {
        detail: { active: true }
      }));
    }

    deactivate() {
      if (!this.isAIMode) return;
      this.isAIMode = false;

      document.documentElement.classList.remove('wiggle-ai-mode');

      // Remove status indicator
      const indicator = document.getElementById('wiggle-status-indicator');
      if (indicator) {
        indicator.classList.add('wiggle-fade-out');
        setTimeout(() => indicator.remove(), 300);
      }

      // Clear trail
      this.glowTrail = [];
      const trailContainer = document.getElementById('wiggle-trail-container');
      if (trailContainer) trailContainer.remove();

      if (this.animFrame) {
        cancelAnimationFrame(this.animFrame);
        this.animFrame = null;
      }

      // Notify panel
      document.dispatchEvent(new CustomEvent('wiggle-ai-mode-changed', {
        detail: { active: false }
      }));
    }

    _createActivationBurst(x, y) {
      const burst = document.createElement('div');
      burst.className = 'wiggle-activation-burst';
      burst.style.left = x + 'px';
      burst.style.top = y + 'px';
      document.body.appendChild(burst);

      // Create sparkle particles
      for (let i = 0; i < 8; i++) {
        const particle = document.createElement('div');
        particle.className = 'wiggle-sparkle';
        const angle = (i / 8) * Math.PI * 2;
        const dist = 30 + Math.random() * 40;
        particle.style.setProperty('--tx', Math.cos(angle) * dist + 'px');
        particle.style.setProperty('--ty', Math.sin(angle) * dist + 'px');
        particle.style.left = x + 'px';
        particle.style.top = y + 'px';
        particle.style.animationDelay = (i * 0.03) + 's';
        document.body.appendChild(particle);
        setTimeout(() => particle.remove(), 800);
      }

      setTimeout(() => burst.remove(), 600);
    }

    _showStatusIndicator() {
      let indicator = document.getElementById('wiggle-status-indicator');
      if (indicator) indicator.remove();

      indicator = document.createElement('div');
      indicator.id = 'wiggle-status-indicator';
      indicator.innerHTML = `
        <div class="wiggle-status-dot"></div>
        <span class="wiggle-status-text">AI Mode</span>
        <span class="wiggle-status-hint">Select text to interact · ESC to exit</span>
      `;
      document.body.appendChild(indicator);
    }

    _updateTrail(x, y) {
      this.glowTrail.push({ x, y, t: performance.now() });
      if (this.glowTrail.length > this.maxTrailLength) {
        this.glowTrail.shift();
      }
    }

    _renderTrail() {
      if (!this.isAIMode) return;

      let container = document.getElementById('wiggle-trail-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'wiggle-trail-container';
        document.body.appendChild(container);
      }

      // Clear old dots
      container.innerHTML = '';

      const now = performance.now();
      this.glowTrail = this.glowTrail.filter(p => now - p.t < 300);

      this.glowTrail.forEach((point, i) => {
        const age = (now - point.t) / 300;
        const opacity = (1 - age) * 0.6;
        const scale = (1 - age) * 0.8 + 0.2;

        const dot = document.createElement('div');
        dot.className = 'wiggle-trail-dot';
        dot.style.left = point.x + 'px';
        dot.style.top = point.y + 'px';
        dot.style.opacity = opacity;
        dot.style.transform = `translate(-50%, -50%) scale(${scale})`;
        container.appendChild(dot);
      });

      this.animFrame = requestAnimationFrame(() => this._renderTrail());
    }

    _onTextSelected(text, x, y) {
      document.dispatchEvent(new CustomEvent('wiggle-text-selected', {
        detail: { text, x, y }
      }));
    }
  }

  window.__aiCursor = new AICursor();
})();
