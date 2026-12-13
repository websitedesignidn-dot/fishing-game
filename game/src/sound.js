// Procedural WebAudio sounds: no audio files, everything synthesized.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastReel = 0;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  tone(freq, dur, type, gain, slideTo, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    g.gain.setValueAtTime(gain || 0.12, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, gain, filterFreq, delay) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + (delay || 0);
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq || 900;
    const g = this.ctx.createGain();
    g.gain.value = gain || 0.15;
    src.connect(filter).connect(g).connect(this.ctx.destination);
    src.start(t0);
  }

  play(event) {
    if (!this.ctx || this.muted) return;
    switch (event.type) {
      case 'cast': this.noise(0.28, 0.10, 2400); break;
      case 'splash': this.noise(event.big ? 0.4 : 0.22, event.big ? 0.2 : 0.12, 1100); break;
      case 'bite': this.tone(1180, 0.16, 'sine', 0.16); this.tone(1560, 0.2, 'sine', 0.14, null, 0.09); break;
      case 'hook': this.tone(520, 0.14, 'triangle', 0.16, 880); break;
      case 'surge-warn': this.tone(300, 0.18, 'sawtooth', 0.05, 240); break;
      case 'surge': this.noise(0.35, 0.12, 700); break;
      case 'reel': {
        const now = performance.now();
        if (now - this.lastReel > 90) {
          this.lastReel = now;
          this.tone(1900 + (event.tension || 0) * 9, 0.03, 'square', 0.025);
        }
        break;
      }
      case 'caught':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.22, 'triangle', 0.14, null, i * 0.09));
        break;
      case 'snapped': this.tone(1400, 0.12, 'sawtooth', 0.12, 180); break;
      case 'escaped': this.tone(660, 0.3, 'sine', 0.12, 330); break;
      case 'missed-bite': this.tone(440, 0.18, 'sine', 0.08, 300); break;
      case 'day-end': [392, 523, 659].forEach((f, i) => this.tone(f, 0.4, 'triangle', 0.12, null, i * 0.16)); break;
      default: break;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
