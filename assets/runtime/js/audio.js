export class GameAudio {
  constructor() {
    this.ctx = null;
    this.engine = null;
    this.master = 0.7;
    this.music = 0.35;
    this.enabled = true;
  }

  async unlock() {
    if (this.ctx) {
      // A context created outside a tap starts suspended; every later tap may revive it.
      if (this.ctx.state !== "running" && !this.paused) this.ctx.resume().catch(() => {});
      return;
    }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    this.ctx = new Ctx();
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.0001;
    this.engineGain.connect(this.ctx.destination);
    this.osc = this.ctx.createOscillator();
    this.osc.type = "sawtooth";
    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = "lowpass";
    this.filter.frequency.value = 800;
    this.osc.connect(this.filter);
    this.filter.connect(this.engineGain);
    this.osc.start();
    this._music();
  }

  setPaused(paused) {
    this.paused = paused;
    if (!this.ctx) return;
    (paused ? this.ctx.suspend() : this.ctx.resume()).catch(() => {});
  }

  setVolumes(master, music) {
    this.master = master;
    this.music = music;
  }

  updateEngine(rpm, throttle, slip) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    this.osc.frequency.setTargetAtTime(60 + rpm * 0.04, t, 0.05);
    this.filter.frequency.setTargetAtTime(400 + rpm * 0.12, t, 0.08);
    this.engineGain.gain.setTargetAtTime((0.02 + throttle * 0.05) * this.master, t, 0.05);
    if (slip > 0.22 && t - (this.lastSkid || 0) > 0.07) {
      this.lastSkid = t;
      this._noise(0.04 * this.master, 0.1, 1200);
    }
  }

  blip(freq = 660, dur = 0.12) {
    if (!this.ctx || this.master <= 0) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.value = freq;
    g.gain.value = 0.08 * this.master;
    o.connect(g);
    g.connect(this.ctx.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + dur);
    o.stop(this.ctx.currentTime + dur);
  }

  _noise(gain, dur, freq) {
    if (!this.ctx) return;
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.frequency.value = freq;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(f);
    f.connect(g);
    g.connect(this.ctx.destination);
    src.start(0, Math.random() * 0.8, dur);
  }

  _music() {
    if (!this.ctx) return;
    const notes = [196, 247, 294, 330, 294, 247];
    let i = 0;
    const play = () => {
      this._musicTimer = setTimeout(play, 380);
      if (this.ctx.state !== "running" || this.music * this.master <= 0) return;
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.type = "triangle";
      o.frequency.value = notes[i % notes.length];
      g.gain.value = 0.03 * this.music * this.master;
      o.connect(g);
      g.connect(this.ctx.destination);
      o.start();
      g.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 0.35);
      o.stop(this.ctx.currentTime + 0.36);
      i += 1;
    };
    play();
  }
}
