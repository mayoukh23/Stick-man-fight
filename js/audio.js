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

  tone(freq, duration, type = 'triangle', gainPeak = 0.12, slideTo = null, delay = 0) {
    if (this.muted || !this.ctx) return;
    const startAt = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startAt);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), startAt + duration);

    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.linearRampToValueAtTime(gainPeak, startAt + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    osc.connect(gain).connect(this.ctx.destination);
    osc.start(startAt);
    osc.stop(startAt + duration + 0.03);
  }

  noiseBurst(duration = 0.12, gainPeak = 0.14, filterFreq = 1400, delay = 0) {
    if (this.muted || !this.ctx) return;
    const sampleRate = this.ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * duration));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, this.ctx.currentTime + delay);
    filter.Q.setValueAtTime(1.4, this.ctx.currentTime + delay);

    const gain = this.ctx.createGain();
    const startAt = this.ctx.currentTime + delay;
    gain.gain.setValueAtTime(gainPeak, startAt);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

    src.connect(filter).connect(gain).connect(this.ctx.destination);
    src.start(startAt);
  }

  jump() {
    this.tone(190, 0.12, 'sine', 0.07, 460);
  }

  dash() {
    this.noiseBurst(0.11, 0.12, 2200);
    this.tone(360, 0.1, 'triangle', 0.06, 150);
  }

  swing(heavy = false) {
    this.noiseBurst(heavy ? 0.18 : 0.11, heavy ? 0.15 : 0.09, heavy ? 900 : 1800);
    this.tone(heavy ? 190 : 320, heavy ? 0.16 : 0.09, 'sine', 0.08, heavy ? 68 : 130);
  }

  hit(heavy = false) {
    this.noiseBurst(heavy ? 0.22 : 0.12, heavy ? 0.22 : 0.14, heavy ? 650 : 1200);
    this.tone(heavy ? 145 : 230, heavy ? 0.24 : 0.13, 'sawtooth', heavy ? 0.2 : 0.12, 38);
    if (heavy) this.tone(82, 0.28, 'sine', 0.18, 32, 0.02);
  }

  block() {
    this.tone(680, 0.08, 'square', 0.08, 490);
    this.noiseBurst(0.05, 0.06, 3200);
  }

  parry() {
    this.tone(1180, 0.14, 'triangle', 0.15, 1760);
    this.tone(590, 0.18, 'sine', 0.1, 880, 0.03);
  }

  guardBreak() {
    this.tone(420, 0.28, 'sawtooth', 0.16, 85);
    this.noiseBurst(0.24, 0.16, 800);
  }

  clash() {
    this.noiseBurst(0.28, 0.2, 1600);
    this.tone(520, 0.24, 'triangle', 0.16, 120);
    this.tone(980, 0.2, 'sine', 0.12, 240, 0.02);
  }

  specialCharge() {
    this.tone(240, 0.26, 'sawtooth', 0.09, 960);
    this.tone(480, 0.22, 'sine', 0.08, 1320, 0.05);
  }

  specialBlast() {
    this.noiseBurst(0.42, 0.24, 520);
    this.tone(190, 0.45, 'sawtooth', 0.2, 42);
    this.tone(95, 0.5, 'triangle', 0.16, 28, 0.04);
  }

  ko() {
    this.tone(260, 0.5, 'sawtooth', 0.2, 44);
    this.noiseBurst(0.48, 0.22, 420);
    this.tone(110, 0.6, 'sine', 0.22, 26, 0.06);
  }
}
