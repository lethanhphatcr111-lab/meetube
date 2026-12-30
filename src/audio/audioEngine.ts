import { EQ_FREQUENCIES } from '../data/constants';
import type { EqSettings } from '../types';

/**
 * Real-time Web Audio synthesizer + 7-band BiquadFilterNode EQ engine.
 * Frequencies match MeeTuneEq.java: [60, 150, 400, 1000, 2500, 6000, 14000] Hz.
 */
class MeeTubeAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private panner: StereoPannerNode | null = null;
  private filters: BiquadFilterNode[] = [];
  private analyser: AnalyserNode | null = null;
  private stepTimer: number | null = null;
  private currentStep = 0;
  private activeKey = 220;
  private activeBpm = 88;
  private activeSeed = 1;
  private isPlaying = false;
  private volume = 0.55;
  private effectMode: 'normal' | 'slowed' | 'nightcore' = 'normal';
  private playbackRate = 1;
  private freqBins = new Uint8Array(64);
  private eqState: EqSettings | null = null;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.filters = EQ_FREQUENCIES.map((freq, idx) => {
        const f = this.ctx!.createBiquadFilter();
        f.type = idx === 0 ? 'lowshelf' : idx === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking';
        f.frequency.value = freq;
        f.Q.value = 1.1;
        f.gain.value = 0;
        return f;
      });

      this.panner = this.ctx.createStereoPanner();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.volume;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyser.smoothingTimeConstant = 0.78;
      this.freqBins = new Uint8Array(this.analyser.frequencyBinCount);

      // Chain: source -> filters[0..6] -> panner -> masterGain -> analyser -> destination
      for (let i = 0; i < this.filters.length - 1; i++) {
        this.filters[i].connect(this.filters[i + 1]);
      }
      this.filters[this.filters.length - 1].connect(this.panner);
      this.panner.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      if (this.eqState) {
        this.applyEq(this.eqState);
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  public applyEq(eq: EqSettings) {
    this.eqState = eq;
    this.effectMode = eq.effectMode;
    if (!this.ctx || !this.filters.length || !this.panner) return;

    const now = this.ctx.currentTime;
    this.filters.forEach((filter, i) => {
      let gain = eq.enabled ? eq.bands[i] ?? 0 : 0;
      if (eq.enabled && eq.cinemaBass && i <= 1) {
        gain += i === 0 ? 3.5 : 2;
      }
      if (eq.enabled && eq.spatial && i >= 5) {
        gain += 1.5;
      }
      filter.gain.setTargetAtTime(Math.max(-12, Math.min(12, gain)), now, 0.04);
    });
    this.panner.pan.setTargetAtTime(eq.enabled ? Math.max(-1, Math.min(1, eq.balance)) : 0, now, 0.04);
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  public setPlaybackRate(rate: number) {
    this.playbackRate = Math.max(0.25, Math.min(4, rate));
    if (this.isPlaying) {
      this.restartScheduler();
    }
  }

  public start(chordKey = 220, bpm = 88, seed = 1) {
    this.activeKey = chordKey;
    this.activeBpm = bpm;
    this.activeSeed = seed;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (this.isPlaying) {
      this.restartScheduler();
      return;
    }
    this.isPlaying = true;
    this.playStep();
    this.restartScheduler();
  }

  public stop() {
    this.isPlaying = false;
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
  }

  private restartScheduler() {
    if (this.stepTimer !== null) {
      window.clearInterval(this.stepTimer);
      this.stepTimer = null;
    }
    const modeMul = this.effectMode === 'slowed' ? 0.8 : this.effectMode === 'nightcore' ? 1.24 : 1;
    const effBpm = Math.max(36, Math.min(220, this.activeBpm * modeMul * Math.min(1.6, Math.max(0.5, this.playbackRate))));
    const intervalMs = Math.round((60 / effBpm) * 500); // eighth-note feel
    this.stepTimer = window.setInterval(() => this.playStep(), intervalMs);
  }

  private playStep() {
    if (!this.isPlaying || !this.ctx || !this.filters.length) return;
    const now = this.ctx.currentTime;
    const modePitch = this.effectMode === 'slowed' ? 0.84 : this.effectMode === 'nightcore' ? 1.2 : 1;
    const root = this.activeKey * modePitch;

    // Musical minor/major progressions per seed
    const chords = [
      [1, 1.189, 1.498, 1.782], // min7
      [0.891, 1.122, 1.335, 1.682], // VII maj7
      [0.794, 1, 1.189, 1.498], // VI maj7
      [0.749, 0.944, 1.122, 1.414], // V sus
    ];
    const bar = Math.floor(this.currentStep / 8) % chords.length;
    const stepInBar = this.currentStep % 8;
    const chord = chords[(bar + (this.activeSeed % 3)) % chords.length];

    // Warm pad chord on beat 0
    if (stepInBar === 0) {
      const padDuration = this.effectMode === 'slowed' ? 3.8 : 2.6;
      chord.forEach((ratio, idx) => {
        const osc = this.ctx!.createOscillator();
        const g = this.ctx!.createGain();
        const lp = this.ctx!.createBiquadFilter();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(root * ratio * (idx === 3 ? 1 : 1), now);
        osc.detune.value = (idx - 1.5) * 4;
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1100, now);
        lp.frequency.exponentialRampToValueAtTime(420, now + padDuration);

        g.gain.setValueAtTime(0.0001, now);
        g.gain.linearRampToValueAtTime(0.055, now + 0.35);
        g.gain.exponentialRampToValueAtTime(0.0001, now + padDuration);

        osc.connect(lp);
        lp.connect(g);
        g.connect(this.filters[0]);
        osc.start(now);
        osc.stop(now + padDuration + 0.05);
      });
    }

    // Soft sub bass pulse on beats 0 and 4
    if (stepInBar === 0 || stepInBar === 4) {
      const bassOsc = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      bassOsc.type = 'sine';
      bassOsc.frequency.setValueAtTime(root * chord[0] * 0.5, now);
      bg.gain.setValueAtTime(0.0001, now);
      bg.gain.linearRampToValueAtTime(0.14, now + 0.04);
      bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
      bassOsc.connect(bg);
      bg.connect(this.filters[0]);
      bassOsc.start(now);
      bassOsc.stop(now + 0.95);
    }

    // Delicate bell pluck arpeggio
    if (stepInBar % 2 === 1 || ((stepInBar + this.activeSeed) % 5 === 0)) {
      const noteRatio = chord[(stepInBar + this.activeSeed) % chord.length];
      const pluck = this.ctx.createOscillator();
      const pg = this.ctx.createGain();
      pluck.type = 'triangle';
      pluck.frequency.setValueAtTime(root * noteRatio * 2, now);
      pg.gain.setValueAtTime(0.0001, now);
      pg.gain.linearRampToValueAtTime(0.032, now + 0.015);
      pg.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
      pluck.connect(pg);
      pg.connect(this.filters[0]);
      pluck.start(now);
      pluck.stop(now + 0.6);
    }

    this.currentStep = (this.currentStep + 1) % 64;
  }

  /**
   * Returns 10 normalized frequency bands (matching MeeTuneEq.BANDS = 10) for visualizers.
   */
  public getBands(outLength = 10): number[] {
    if (!this.isPlaying || !this.analyser) {
      return new Array(outLength).fill(0);
    }
    this.analyser.getByteFrequencyData(this.freqBins);
    const out: number[] = [];
    const stride = Math.max(1, Math.floor(this.freqBins.length / (outLength * 1.4)));
    for (let i = 0; i < outLength; i++) {
      let sum = 0;
      const start = i * stride;
      for (let j = 0; j < stride; j++) {
        sum += this.freqBins[Math.min(this.freqBins.length - 1, start + j)] ?? 0;
      }
      out.push(Math.min(1, sum / (stride * 220)));
    }
    return out;
  }
}

export const audioEngine = new MeeTubeAudioEngine();
