(function (root) {
  'use strict';
  class SquatCounter {
    constructor() { this.reset(); }
    reset() { this.valid = 0; this.shallow = 0; this.fast = 0; this.events = []; this.rearm(); }
    rearm() { this.phase = 'calibrating'; this.stableSince = null; this.bottom = 180; this.startedAt = 0; this.lastTime = -1; }
    update(knee, time, visible = true) {
      if (!visible || !Number.isFinite(knee)) { this.rearm(); return { state: 'lost' }; }
      if (time <= this.lastTime) return { state: this.phase };
      this.lastTime = time;
      if (this.phase === 'calibrating') {
        if (knee >= 160) { this.stableSince ??= time; if (time - this.stableSince >= 250) this.phase = 'up'; }
        else this.stableSince = null;
        return { state: this.phase };
      }
      if (this.phase === 'up' && knee < 150) { this.phase = 'down'; this.startedAt = time; this.bottom = knee; }
      if (this.phase === 'down') {
        this.bottom = Math.min(this.bottom, knee);
        if (knee > 160) {
          this.phase = 'up';
          if (time - this.startedAt < 450) {
            const event = { kind: 'fast', minAngle: Math.round(this.bottom), atMs: Math.round(time) };
            this.fast++; this.events.push(event); return { state: 'tooFast', event };
          }
          const event = { kind: this.bottom <= 115 ? 'valid' : 'shallow', minAngle: Math.round(this.bottom), atMs: Math.round(time) };
          this[event.kind]++; this.events.push(event); return { state: 'completed', event };
        }
        return { state: this.bottom <= 115 ? 'depthReached' : 'descending' };
      }
      return { state: this.phase };
    }
  }
  function kneeAngle(a, b, c, width, height) {
    const ab = [(a.x - b.x) * width, (a.y - b.y) * height];
    const cb = [(c.x - b.x) * width, (c.y - b.y) * height];
    const m = Math.hypot(...ab) * Math.hypot(...cb);
    return m ? Math.acos(Math.max(-1, Math.min(1, (ab[0] * cb[0] + ab[1] * cb[1]) / m))) * 180 / Math.PI : NaN;
  }
  function kneeAngle3D(a, b, c) {
    const ab = [a.x - b.x, a.y - b.y, a.z - b.z];
    const cb = [c.x - b.x, c.y - b.y, c.z - b.z];
    const dot = ab.reduce((sum, value, index) => sum + value * cb[index], 0);
    const magnitude = Math.hypot(...ab) * Math.hypot(...cb);
    return magnitude ? Math.acos(Math.max(-1, Math.min(1, dot / magnitude))) * 180 / Math.PI : NaN;
  }
  const api = { SquatCounter, kneeAngle, kneeAngle3D };
  if (typeof module !== 'undefined') module.exports = api;
  else root.HomefitPose = api;
})(typeof window !== 'undefined' ? window : globalThis);
