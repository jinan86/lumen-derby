// Synthesised sounds — Web Audio only, no audio files. Every method is
// guarded: if the browser has no AudioContext (or the page never had a user
// gesture) the call silently does nothing instead of throwing.
export class SoundBank {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  ensure() {
    try {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') void this.ctx.resume();
        return true;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      return true;
    } catch {
      return false;
    }
  }

  play(name) {
    if (!this.ensure()) return;
    try {
      if (name === 'kick') this.kick();
      else if (name === 'tackle') this.tackle();
      else if (name === 'parry') this.parry();
      else if (name === 'goal') this.goalCheer();
      else if (name === 'whistle') this.whistle(2);
      else if (name === 'fulltime') this.whistle(3);
    } catch {
      // Sound is garnish; a failure must never break the game.
    }
  }

  tone(freq, dur, type, vol, when = 0, slideTo = null) {
    const t0 = this.ctx.currentTime + when;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, vol, when = 0, lowpass = 1200) {
    const t0 = this.ctx.currentTime + when;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  // Short low thump.
  kick() {
    this.tone(150, 0.12, 'sine', 0.6, 0, 55);
    this.noise(0.05, 0.25, 0, 900);
  }

  tackle() {
    this.noise(0.12, 0.4, 0, 500);
    this.tone(90, 0.1, 'triangle', 0.35, 0, 50);
  }

  parry() {
    this.noise(0.09, 0.3, 0, 1600);
    this.tone(220, 0.1, 'square', 0.12, 0, 140);
  }

  // Referee whistle: `blasts` short peeps.
  whistle(blasts) {
    for (let i = 0; i < blasts; i++) {
      const when = i * 0.28;
      this.tone(2350, 0.22, 'square', 0.16, when);
      this.tone(2480, 0.22, 'square', 0.1, when);
    }
  }

  // Crowd swell + rising celebration tones.
  goalCheer() {
    this.noise(1.4, 0.5, 0, 900);
    this.noise(1.0, 0.3, 0.15, 2400);
    this.tone(523, 0.35, 'triangle', 0.2, 0.05);
    this.tone(659, 0.35, 'triangle', 0.2, 0.15);
    this.tone(784, 0.5, 'triangle', 0.22, 0.25);
    this.whistle(1);
  }
}
