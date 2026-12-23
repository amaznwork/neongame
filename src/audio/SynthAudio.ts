const MUTE_KEY = 'neondrop_muted_v1';

// Luminous C-major / A-minor pentatonic across 3 octaves (Peggle/Balatro dopamine curve)
const PENTATONIC_HZ = [
  261.63, // C4
  293.66, // D4
  329.63, // E4
  392.0,  // G4
  440.0,  // A4
  523.25, // C5
  587.33, // D5
  659.25, // E5
  783.99, // G5
  880.0,  // A5
  1046.5, // C6
  1174.66,// D6
  1318.51,// E6
  1567.98,// G6
  1760.0, // A6
  2093.0, // C7
];

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;

  private lastPegTime = 0;
  private lastLaserTime = 0;
  private lastZapTime = 0;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === '1';
    } catch {
      this.muted = false;
    }
  }

  public unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 8;
      this.compressor.attack.value = 0.003;
      this.compressor.release.value = 0.14;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.42;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    try {
      localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.015);
    }
  }

  public toggleMute(): boolean {
    this.unlock();
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.playUiClick(true);
    }
    return this.muted;
  }

  private getBus(): { ctx: AudioContext; out: AudioNode; now: number } | null {
    if (this.muted) return null;
    if (!this.ctx || !this.compressor) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || this.ctx.state !== 'running') return null;
    return { ctx: this.ctx, out: this.compressor, now: this.ctx.currentTime };
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.4);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public playPegHit(comboStep: number, isCrit = false, isSupernova = false): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    if (now - this.lastPegTime < 0.022) return;
    this.lastPegTime = now;

    const idx = Math.min(Math.max(0, comboStep), PENTATONIC_HZ.length - 1);
    const octaveBoost = comboStep >= PENTATONIC_HZ.length ? 1.0 + Math.min(0.25, (comboStep - PENTATONIC_HZ.length) * 0.015) : 1;
    const freq = PENTATONIC_HZ[idx] * octaveBoost;

    // Crystalline bell voice: triangle body + shimmering sine harmonic
    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    osc1.type = isSupernova ? 'sawtooth' : 'triangle';
    osc2.type = 'sine';

    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * (isCrit ? 2.5 : 2.0), now);

    const peak = isSupernova ? 0.22 : isCrit ? 0.2 : 0.14;
    const dur = isCrit || isSupernova ? 0.26 : 0.17;

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.linearRampToValueAtTime(peak * 0.45, now + 0.003);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.65);

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(out);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.02);
    osc2.stop(now + dur + 0.02);
  }

  public playBomb(isDouble = false): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    // Sub-bass punch drop
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isDouble ? 155 : 130, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.32);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(isDouble ? 0.55 : 0.44, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);

    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.38);

    // Filtered explosion crunch
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1600, now);
      filter.frequency.exponentialRampToValueAtTime(160, now + 0.28);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.28, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);

      noise.start(now);
      noise.stop(now + 0.32);
    }
  }

  public playElectric(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    if (now - this.lastZapTime < 0.035) return;
    this.lastZapTime = now;

    // Rapid stepped FM/sawtooth electric crackle
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1480, now);
    osc.frequency.setValueAtTime(920, now + 0.02);
    osc.frequency.setValueAtTime(1920, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.13);

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2200, now);
    filter.Q.value = 3.2;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playDivider(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const freqs = [587.33, 880, 1174.66];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.025;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.14, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.18);
    });
  }

  public playRebound(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(760, now + 0.14);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playLaser(damage: number, isCrit = false): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    if (now - this.lastLaserTime < 0.032) return;
    this.lastLaserTime = now;

    const tier = damage >= 10000 ? 3 : damage >= 1500 ? 2 : damage >= 250 ? 1 : 0;

    // Laser beam sweep
    const laser = ctx.createOscillator();
    const laserGain = ctx.createGain();
    laser.type = 'sawtooth';
    const startHz = 960 + tier * 240 + (isCrit ? 220 : 0);
    laser.frequency.setValueAtTime(startHz, now);
    laser.frequency.exponentialRampToValueAtTime(160 + tier * 35, now + 0.15);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3200, now);
    lp.frequency.exponentialRampToValueAtTime(600, now + 0.15);

    laserGain.gain.setValueAtTime(0.001, now);
    laserGain.gain.linearRampToValueAtTime(0.16 + tier * 0.03, now + 0.004);
    laserGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    laser.connect(lp);
    lp.connect(laserGain);
    laserGain.connect(out);
    laser.start(now);
    laser.stop(now + 0.19);

    // Boss core impact thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(125 + tier * 20, now);
    thump.frequency.exponentialRampToValueAtTime(38, now + 0.14);

    thumpGain.gain.setValueAtTime(0.2 + tier * 0.06, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    thump.connect(thumpGain);
    thumpGain.connect(out);
    thump.start(now);
    thump.stop(now + 0.18);

    // Golden shimmer harmonic for massive impacts
    if (tier >= 2 || isCrit) {
      const bell = ctx.createOscillator();
      const bGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(tier === 3 ? 1567.98 : 1046.5, now);
      bGain.gain.setValueAtTime(0.13, now);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      bell.connect(bGain);
      bGain.connect(out);
      bell.start(now);
      bell.stop(now + 0.3);
    }
  }

  public playSupernova(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((hz) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz * 0.85, now);
      osc.frequency.exponentialRampToValueAtTime(hz, now + 0.08);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.12, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.38);
    });
  }

  public playCorruptPurify(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playCorruptDrain(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.25);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 600;

    gain.gain.setValueAtTime(0.2, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  public playLaunch(index: number): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = 290 + Math.min(index, 12) * 22;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.45, now + 0.055);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.1, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playBossAttack(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    // Warning synth blast + low shatter
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(190 - i * 45, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.18);
      gain.gain.setValueAtTime(0.26, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  public playWaveClear(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const chord = [523.25, 659.25, 783.99, 987.77, 1046.5];
    chord.forEach((hz, i) => {
      const t = now + i * 0.065;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      osc2.frequency.setValueAtTime(hz * 2, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(out);

      osc.start(t);
      osc2.start(t);
      osc.stop(t + 0.58);
      osc2.stop(t + 0.58);
    });
  }

  public playGameOver(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((hz, i) => {
      const t = now + i * 0.12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(hz, t);
      osc.frequency.exponentialRampToValueAtTime(hz * 0.92, t + 0.28);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;

      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.36);
    });
  }

  public playUiClick(accent = false): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 740 : 520, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 1120 : 660, now + 0.04);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.055);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.07);
  }
}

export const synthAudio = new SynthAudio();
