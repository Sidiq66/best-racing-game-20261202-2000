// Kestrel Ridge Grand Prix — sound.
// One file, one job: every sound is synthesised with WebAudio, so the game
// ships no audio files. Engine hum follows speed, tyres scream in a drift,
// and the countdown, checkpoints and finish each have their own voice.
'use strict';

const AudioSys = {
  ctx: null,
  master: null,
  muted: false,
  engineOsc1: null,
  engineOsc2: null,
  engineGain: null,
  skidSource: null,
  skidGain: null,
  skidFilter: null,

  /** Build the graph on the first user gesture (browsers demand one). */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);

    this.engineOsc1 = this.ctx.createOscillator();
    this.engineOsc1.type = 'sawtooth';
    this.engineOsc1.frequency.value = 55;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'square';
    this.engineOsc2.frequency.value = 82;
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const engineFilter = this.ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    this.engineOsc1.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc1.start();
    this.engineOsc2.start();

    const noiseLen = this.ctx.sampleRate;
    const noiseBuf = this.ctx.createBuffer(1, noiseLen, this.ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    for (let i = 0; i < noiseLen; i++) data[i] = Math.random() * 2 - 1;
    this.skidSource = this.ctx.createBufferSource();
    this.skidSource.buffer = noiseBuf;
    this.skidSource.loop = true;
    this.skidFilter = this.ctx.createBiquadFilter();
    this.skidFilter.type = 'bandpass';
    this.skidFilter.frequency.value = 1100;
    this.skidFilter.Q.value = 1.2;
    this.skidGain = this.ctx.createGain();
    this.skidGain.gain.value = 0;
    this.skidSource.connect(this.skidFilter);
    this.skidFilter.connect(this.skidGain);
    this.skidGain.connect(this.master);
    this.skidSource.start();
  },

  /** Engine + skid follow the player car every frame. */
  update(speed, topSpeed, drifting, offTrack, racing) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const ratio = Math.min(1, Math.abs(speed) / topSpeed);
    const on = racing && !this.muted;
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + ratio * 0.075 : 0, t, 0.08);
    this.engineOsc1.frequency.setTargetAtTime(52 + ratio * 165, t, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(78 + ratio * 248, t, 0.06);
    const skid = on && (drifting || (offTrack && Math.abs(speed) > 120)) ? 0.11 : 0;
    this.skidGain.gain.setTargetAtTime(skid, t, 0.05);
  },

  /** One short tone: frequency, seconds, shape, loudness. */
  beep(freq, dur, type, vol) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  },

  countBeep(final) {
    this.beep(final ? 880 : 440, final ? 0.5 : 0.22, 'square', 0.2);
  },

  checkpoint() {
    this.beep(660, 0.12, 'sine', 0.2);
    setTimeout(() => this.beep(990, 0.16, 'sine', 0.18), 90);
  },

  fanfare() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((f, i) => setTimeout(() => this.beep(f, 0.34, 'triangle', 0.24), i * 130));
  },

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  },
};
