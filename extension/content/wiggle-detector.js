/**
 * Wiggle Detector — Detects rapid left-right cursor movement
 * Fires a custom 'wiggle-detected' event on the document when triggered.
 */
(() => {
  'use strict';

  const WIGGLE_CONFIG = {
    // Minimum horizontal distance (px) for a single direction change
    minSwingDistance: 30,
    // Maximum vertical drift (px) allowed during a wiggle
    maxVerticalDrift: 60,
    // Number of direction changes needed to trigger
    requiredSwings: 4,
    // Time window (ms) within which swings must occur
    timeWindow: 600,
    // Cooldown (ms) after a successful wiggle detection
    cooldown: 1000,
  };

  class WiggleDetector {
    constructor(config = WIGGLE_CONFIG) {
      this.config = config;
      this.positions = [];
      this.directionChanges = [];
      this.lastDirection = null;
      this.lastWiggleTime = 0;
      this.isActive = true;
      this.anchorY = null;

      this._onMouseMove = this._onMouseMove.bind(this);
      document.addEventListener('mousemove', this._onMouseMove, { passive: true });
    }

    _onMouseMove(e) {
      if (!this.isActive) return;

      const now = performance.now();
      const pos = { x: e.clientX, y: e.clientY, t: now };

      // Cooldown check
      if (now - this.lastWiggleTime < this.config.cooldown) return;

      // Prune old positions outside window
      this.positions = this.positions.filter(
        p => now - p.t < this.config.timeWindow
      );
      this.positions.push(pos);

      if (this.positions.length < 2) return;

      const prev = this.positions[this.positions.length - 2];
      const dx = pos.x - prev.x;
      const direction = dx > 0 ? 'right' : dx < 0 ? 'left' : null;

      if (!direction) return;

      // Track vertical drift from anchor
      if (this.anchorY === null) {
        this.anchorY = pos.y;
      }
      if (Math.abs(pos.y - this.anchorY) > this.config.maxVerticalDrift) {
        this._reset();
        return;
      }

      // Detect direction change with sufficient horizontal distance
      if (this.lastDirection && direction !== this.lastDirection) {
        // Check if we moved far enough in the previous direction
        const lastChange = this.directionChanges.length > 0
          ? this.directionChanges[this.directionChanges.length - 1]
          : this.positions[0];

        const swingDist = Math.abs(pos.x - lastChange.x);
        if (swingDist >= this.config.minSwingDistance) {
          this.directionChanges.push(pos);

          // Prune old changes
          this.directionChanges = this.directionChanges.filter(
            c => now - c.t < this.config.timeWindow
          );

          if (this.directionChanges.length >= this.config.requiredSwings) {
            this._triggerWiggle(pos);
          }
        }
      }

      this.lastDirection = direction;
    }

    _triggerWiggle(pos) {
      this.lastWiggleTime = performance.now();
      this._reset();

      const event = new CustomEvent('wiggle-detected', {
        detail: { x: pos.x, y: pos.y, timestamp: Date.now() },
        bubbles: true,
      });
      document.dispatchEvent(event);
    }

    _reset() {
      this.positions = [];
      this.directionChanges = [];
      this.lastDirection = null;
      this.anchorY = null;
    }

    destroy() {
      this.isActive = false;
      document.removeEventListener('mousemove', this._onMouseMove);
    }
  }

  // Expose to window for other scripts
  window.__wiggleDetector = new WiggleDetector();
})();
