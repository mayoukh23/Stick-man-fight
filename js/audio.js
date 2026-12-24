export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  tone(freq, duration, type = 'triangle', gainPeak = 0.12, slideTo = null) {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain).connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  swing(heavy = false) {
    this.tone(heavy ? 180 : 280, heavy ? 0.14 : 0.09, 'sine', 0.08, heavy ? 70 : 120);
  }

  hit(heavy = false) {
    this.tone(heavy ? 120 : 210, heavy ? 0.2 : 0.12, 'sawtooth', heavy ? 0.18 : 0.12, 42);
  }

  block() {
    this.tone(620, 0.07, 'square', 0.07, 440);
  }

  ko() {
    this.tone(240, 0.45, 'sawtooth', 0.18, 55);
  }
}
