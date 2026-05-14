/**
 * Wiggle Demo — Interactive demo page with wiggle detection, 
 * custom cursor, AI mode simulation, and panel interactions.
 */
(() => {
  'use strict';

  // ─── Custom Cursor ───
  const cursor = document.getElementById('custom-cursor');
  const trailEl = document.getElementById('cursor-trail');
  let mouseX = 0, mouseY = 0, cursorX = 0, cursorY = 0;
  const trail = [];
  const MAX_TRAIL = 15;

  document.addEventListener('mousemove', e => {
    mouseX = e.clientX;
    mouseY = e.clientY;
  }, { passive: true });

  function animateCursor() {
    cursorX += (mouseX - cursorX) * 0.15;
    cursorY += (mouseY - cursorY) * 0.15;
    cursor.style.transform = `translate(${cursorX}px, ${cursorY}px)`;

    if (isAIMode) {
      trail.push({ x: mouseX, y: mouseY, t: performance.now() });
      if (trail.length > MAX_TRAIL) trail.shift();
      const now = performance.now();
      trailEl.innerHTML = trail
        .filter(p => now - p.t < 250)
        .map((p, i, arr) => {
          const age = (now - p.t) / 250;
          const o = (1 - age) * 0.4;
          const s = (1 - age) * 0.6 + 0.3;
          return `<div style="position:fixed;left:${p.x}px;top:${p.y}px;width:8px;height:8px;border-radius:50%;background:radial-gradient(circle,rgba(167,139,250,${o}),transparent);transform:translate(-50%,-50%) scale(${s});pointer-events:none"></div>`;
        }).join('');
    } else {
      trailEl.innerHTML = '';
    }
    requestAnimationFrame(animateCursor);
  }
  animateCursor();

  // ─── Wiggle Detection ───
  const SWING_DIST = 30, REQUIRED_SWINGS = 4, TIME_WINDOW = 600, COOLDOWN = 1200;
  let positions = [], dirChanges = [], lastDir = null, lastWiggle = 0, anchorY = null;

  document.addEventListener('mousemove', e => {
    const now = performance.now();
    if (now - lastWiggle < COOLDOWN) return;
    const pos = { x: e.clientX, y: e.clientY, t: now };
    positions = positions.filter(p => now - p.t < TIME_WINDOW);
    positions.push(pos);
    if (positions.length < 2) return;

    const prev = positions[positions.length - 2];
    const dx = pos.x - prev.x;
    const dir = dx > 0 ? 'r' : dx < 0 ? 'l' : null;
    if (!dir) return;

    if (anchorY === null) anchorY = pos.y;
    if (Math.abs(pos.y - anchorY) > 60) { resetWiggle(); return; }

    if (lastDir && dir !== lastDir) {
      const last = dirChanges.length ? dirChanges[dirChanges.length - 1] : positions[0];
      if (Math.abs(pos.x - last.x) >= SWING_DIST) {
        dirChanges.push(pos);
        dirChanges = dirChanges.filter(c => now - c.t < TIME_WINDOW);
        if (dirChanges.length >= REQUIRED_SWINGS) {
          lastWiggle = now;
          resetWiggle();
          toggleAIMode();
        }
      }
    }
    lastDir = dir;
  }, { passive: true });

  function resetWiggle() {
    positions = []; dirChanges = []; lastDir = null; anchorY = null;
  }

  // ─── AI Mode ───
  let isAIMode = false;
  const modeIndicator = document.getElementById('demo-mode-indicator');
  const modeDot = document.getElementById('demo-mode-dot');
  const modeText = document.getElementById('demo-mode-text');
  const hintText = document.getElementById('demo-hint-text');
  const demoContent = document.getElementById('demo-content');
  const panel = document.getElementById('demo-ai-panel');

  function toggleAIMode() {
    isAIMode = !isAIMode;
    cursor.classList.toggle('ai-active', isAIMode);
    modeDot.classList.toggle('active', isAIMode);
    demoContent.classList.toggle('ai-active', isAIMode);
    modeText.textContent = isAIMode ? 'AI Mode Active' : 'Normal Mode';
    hintText.textContent = isAIMode ? 'Select text below · ESC to exit' : 'Wiggle cursor to activate →';
    modeText.style.color = isAIMode ? '#c4b5fd' : '';

    if (isAIMode) createBurst(mouseX, mouseY);
    if (!isAIMode) hidePanel();
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && isAIMode) toggleAIMode();
  });

  // ─── Activation Burst ───
  function createBurst(x, y) {
    const burst = document.createElement('div');
    burst.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:80px;height:80px;border-radius:50%;background:radial-gradient(circle,rgba(139,92,246,0.5),transparent 70%);transform:translate(-50%,-50%) scale(0);animation:burst-anim .5s cubic-bezier(.16,1,.3,1) forwards;pointer-events:none;z-index:99999`;
    document.body.appendChild(burst);
    setTimeout(() => burst.remove(), 600);

    for (let i = 0; i < 8; i++) {
      const p = document.createElement('div');
      const angle = (i / 8) * Math.PI * 2;
      const dist = 30 + Math.random() * 40;
      const tx = Math.cos(angle) * dist, ty = Math.sin(angle) * dist;
      p.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:5px;height:5px;border-radius:50%;background:#a78bfa;box-shadow:0 0 6px rgba(167,139,250,0.6);transform:translate(-50%,-50%);pointer-events:none;z-index:99999;animation:sparkle-fly .5s cubic-bezier(.16,1,.3,1) ${i*.03}s forwards`;
      p.style.setProperty('--tx', tx + 'px');
      p.style.setProperty('--ty', ty + 'px');
      document.body.appendChild(p);
      setTimeout(() => p.remove(), 700);
    }
  }

  // Inject burst/sparkle keyframes
  const style = document.createElement('style');
  style.textContent = `
    @keyframes burst-anim{0%{transform:translate(-50%,-50%) scale(0);opacity:1}100%{transform:translate(-50%,-50%) scale(3);opacity:0}}
    @keyframes sparkle-fly{0%{transform:translate(-50%,-50%) scale(1);opacity:1}100%{transform:translate(calc(-50% + var(--tx)),calc(-50% + var(--ty))) scale(0);opacity:0}}
  `;
  document.head.appendChild(style);

  // ─── Text Selection → Panel ───
  document.addEventListener('mouseup', e => {
    if (!isAIMode) return;
    const sel = window.getSelection();
    const text = sel?.toString().trim();
    if (text && text.length > 2) {
      setTimeout(() => showPanel(text, e.clientX, e.clientY), 60);
    }
  });

  const selectedTextEl = document.getElementById('demo-panel-selected-text');
  const responseEl = document.getElementById('demo-panel-response');
  const responseContent = document.getElementById('demo-response-content');
  let currentSelectedText = '';

  function showPanel(text, x, y) {
    hidePanel();
    currentSelectedText = text;
    selectedTextEl.textContent = `"${text.length > 60 ? text.slice(0, 57) + '...' : text}"`;
    responseEl.style.display = 'none';
    panel.style.display = '';
    panel.style.left = Math.min(x, window.innerWidth - 360) + 'px';
    panel.style.top = (y + 20) + 'px';
    requestAnimationFrame(() => panel.classList.add('visible'));
  }

  function hidePanel() {
    panel.classList.remove('visible');
    setTimeout(() => { if (!panel.classList.contains('visible')) panel.style.display = 'none'; }, 200);
  }

  document.getElementById('demo-panel-close').addEventListener('click', hidePanel);

  // ─── Simulated AI Responses ───
  const RESPONSES = {
    ask: t => `**Here's what I found:**\n\nThis text discusses ${t.split(' ').slice(0, 5).join(' ')}... It touches on key concepts in the field. The core idea is about how modern technology and scientific understanding intersect to create new possibilities.\n\n*Would you like me to elaborate on any specific aspect?*`,
    summarize: t => `**Summary:**\n\n${t.split('.')[0].trim()}. The passage highlights key developments and their broader implications for technology and society.`,
    explain: t => `**Simple Explanation:**\n\nThink of it like this — ${t.split(' ').slice(0, 4).join(' ')} is essentially about how complex systems work together. Imagine building blocks that can connect in smart ways to solve problems faster than we ever could manually.`,
    translate: t => `**Spanish Translation:**\n\n"${t.split(' ').slice(0, 12).map(w => {
      const m = { 'the': 'el', 'of': 'de', 'and': 'y', 'is': 'es', 'a': 'un', 'in': 'en', 'to': 'a', 'has': 'tiene', 'from': 'de', 'that': 'que', 'are': 'son' };
      return m[w.toLowerCase()] || w;
    }).join(' ')}..."`,
    define: t => {
      const word = t.split(/\s+/)[0].replace(/[^a-zA-Z]/g, '');
      return `**${word}** _(noun/concept)_\n\nA term referring to a concept or phenomenon in its respective field. Often used in academic and professional contexts to describe specific processes or ideas.\n\n*Example: "The ${word.toLowerCase()} was central to the research findings."*`;
    }
  };

  function simulateResponse(action) {
    responseEl.style.display = 'block';
    responseContent.innerHTML = '<div class="demo-loading"><div class="demo-loading-dots"><span></span><span></span><span></span></div><span>Thinking...</span></div>';

    setTimeout(() => {
      const fn = RESPONSES[action] || RESPONSES.ask;
      const text = fn(currentSelectedText);
      responseContent.innerHTML = text
        .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.*?)\*/g, '<em>$1</em>')
        .replace(/`(.*?)`/g, '<code style="background:rgba(139,92,246,0.12);padding:2px 6px;border-radius:4px;font-size:11px;color:#a78bfa">$1</code>')
        .replace(/\n/g, '<br>');
    }, 800 + Math.random() * 600);
  }

  // Bind action buttons
  document.querySelectorAll('.demo-action-btn').forEach(btn => {
    btn.addEventListener('click', () => simulateResponse(btn.dataset.action));
  });

  // Custom input
  const customInput = document.getElementById('demo-custom-input');
  document.getElementById('demo-custom-send').addEventListener('click', () => {
    if (customInput.value.trim()) {
      simulateResponse('ask');
      customInput.value = '';
    }
  });
  customInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && customInput.value.trim()) {
      simulateResponse('ask');
      customInput.value = '';
    }
  });

  // ─── Scroll Animations (Intersection Observer) ───
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.style.opacity = '1';
        entry.target.style.transform = 'translateY(0)';
      }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });

  document.querySelectorAll('.feature-card, .step, .install-card').forEach(el => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(30px)';
    el.style.transition = 'opacity 0.6s ease-out, transform 0.6s ease-out';
    observer.observe(el);
  });

  // ─── Nav Scroll Effect ───
  const nav = document.getElementById('nav');
  window.addEventListener('scroll', () => {
    nav.style.background = window.scrollY > 50 ? 'rgba(6,4,14,0.85)' : 'rgba(6,4,14,0.6)';
  }, { passive: true });

})();
