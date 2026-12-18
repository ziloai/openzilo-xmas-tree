// SPDX-License-Identifier: MPL-2.0
// Zero-dependency Web Audio API procedural holiday music box & crystalline chime engine.

const NOTE_FREQ = {
  C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.00, A4: 440.00, B4: 493.88,
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.00, B5: 987.77,
  C6: 1046.50, D6: 1174.66, E6: 1318.51, G6: 1567.98,
  C3: 130.81, F3: 174.61, G3: 196.00, A3: 220.00, E3: 164.81, D3: 146.83,
};

// Dreamy 3/4 winter music-box waltz (original celesta motif, 16 bars, 48 eighth-note steps)
const WALTZ_SCORE = [
  // Bar 1-4: Cmaj7 -> Am7 -> Fmaj7 -> G7
  ['E5', 'C3', 1.0], ['G5', null, 0.55], ['C6', 'G3', 0.8], ['B5', null, 0.55], ['G5', 'E4', 0.7], ['E5', null, 0.45],
  ['C5', 'A3', 0.95], ['E5', null, 0.55], ['A5', 'E4', 0.8], ['G5', null, 0.55], ['E5', 'C4', 0.65], ['D5', null, 0.45],
  ['A5', 'F3', 1.0], ['G5', null, 0.55], ['F5', 'C4', 0.75], ['E5', null, 0.55], ['D5', 'A4', 0.7], ['C5', null, 0.45],
  ['D5', 'G3', 0.95], ['G5', null, 0.55], ['B5', 'D4', 0.8], ['A5', null, 0.55], ['G5', 'B4', 0.7], ['F5', null, 0.45],
  // Bar 5-8: Cmaj7 -> Em7 -> Dm7 -> G9
  ['E5', 'C3', 1.0], ['G5', null, 0.55], ['E6', 'G3', 0.9], ['D6', null, 0.6], ['C6', 'E4', 0.75], ['B5', null, 0.5],
  ['B5', 'E3', 0.95], ['G5', null, 0.55], ['E5', 'B3', 0.75], ['G5', null, 0.55], ['B5', 'G4', 0.7], ['D6', null, 0.5],
  ['C6', 'D3', 0.95], ['A5', null, 0.55], ['F5', 'A3', 0.75], ['E5', null, 0.55], ['D5', 'F4', 0.7], ['A5', null, 0.5],
  ['G5', 'G3', 0.95], ['B5', null, 0.55], ['D6', 'D4', 0.85], ['C6', null, 0.6], ['B5', 'G4', 0.7], ['G5', null, 0.45],
];

export class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this._timer = null;
    this._step = 0;
    this._beatPulse = 0;
    this._lastPulseAt = 0;
  }

  _ensureContext() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.24;

    // Gentle stereo delay shimmer for music-box hall acoustics
    const delayL = this.ctx.createDelay(0.5);
    const delayR = this.ctx.createDelay(0.5);
    delayL.delayTime.value = 0.23;
    delayR.delayTime.value = 0.31;

    const fbL = this.ctx.createGain();
    const fbR = this.ctx.createGain();
    fbL.gain.value = 0.26;
    fbR.gain.value = 0.26;

    const wet = this.ctx.createGain();
    wet.gain.value = 0.28;

    const lpf = this.ctx.createBiquadFilter();
    lpf.type = 'lowpass';
    lpf.frequency.value = 3600;

    this.master.connect(this.ctx.destination);
    this.master.connect(lpf);
    lpf.connect(delayL);
    lpf.connect(delayR);
    delayL.connect(fbL);
    fbL.connect(delayR);
    delayR.connect(fbR);
    fbR.connect(delayL);
    delayL.connect(wet);
    delayR.connect(wet);
    wet.connect(this.ctx.destination);
  }

  toggle() {
    if (this.enabled) {
      this.stop();
    } else {
      this.start();
    }
    return this.enabled;
  }

  start() {
    this._ensureContext();
    if (!this.ctx) return;
    this.enabled = true;
    clearInterval(this._timer);
    this._tick();
    // 108 BPM waltz eighth-note = ~278ms
    this._timer = setInterval(() => this._tick(), 278);
  }

  stop() {
    this.enabled = false;
    clearInterval(this._timer);
    this._timer = null;
  }

  _playCelesta(freq, velocity = 0.7, duration = 1.65, isBass = false) {
    if (!this.ctx || !this.master || !freq) return;
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    // Subtle bell-like 2x/3x harmonic overtone for music-box sparkle
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * (isBass ? 2.0 : 3.0), now);

    const overtoneGain = this.ctx.createGain();
    overtoneGain.gain.setValueAtTime(isBass ? 0.08 : 0.14, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0008, now + duration * 0.45);

    const peak = velocity * (isBass ? 0.18 : 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0006, now + duration);

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(this.master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + duration + 0.04);
    osc2.stop(now + duration + 0.04);
  }

  _tick() {
    if (!this.enabled || !this.ctx) return;
    const [melody, bass, vel] = WALTZ_SCORE[this._step % WALTZ_SCORE.length];
    const isDownbeat = this._step % 6 === 0;
    this._step += 1;

    if (melody && NOTE_FREQ[melody]) {
      this._playCelesta(NOTE_FREQ[melody], vel, isDownbeat ? 1.85 : 1.35, false);
    }
    if (bass && NOTE_FREQ[bass]) {
      this._playCelesta(NOTE_FREQ[bass], 0.65, 2.2, true);
    }

    this._beatPulse = isDownbeat ? 1.0 : vel * 0.55;
    this._lastPulseAt = performance.now();
  }

  /** Smooth decaying 0..1 musical pulse for driving 3D star & ribbon glow. */
  getBeatPulse(now = performance.now()) {
    if (!this.enabled) return 0;
    const elapsed = (now - this._lastPulseAt) / 1000;
    return this._beatPulse * Math.exp(-elapsed * 4.2);
  }

  /** Sparkling upward arpeggio chime on ignite / firework / scatter. */
  playChime(kind = 'sparkle') {
    if (!this.enabled) return;
    this._ensureContext();
    if (!this.ctx) return;
    const chords = {
      ignite: ['C5', 'E5', 'G5', 'B5', 'C6', 'E6'],
      firework: ['G5', 'B5', 'D6', 'G6'],
      wave: ['E5', 'G5', 'C6'],
    };
    const notes = chords[kind] || chords.wave;
    notes.forEach((n, idx) => {
      setTimeout(() => {
        if (this.enabled && NOTE_FREQ[n]) {
          this._playCelesta(NOTE_FREQ[n], 0.45, 1.4, false);
        }
      }, idx * 55);
    });
  }
}
