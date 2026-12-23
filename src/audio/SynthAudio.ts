const MUTE_KEY = 'neondrop_muted_v1';

// Pure C-minor pentatonic across 3 octaves (C, Eb, F, G, Bb)
// Every simultaneous cluster forms a lush, consonant dark-neon Cm7/Cm11 chord.
const C_MINOR_PENTATONIC_HZ = [
  261.63, // C4
  311.13, // Eb4
  349.23, // F4
  392.0,  // G4
  466.16, // Bb4
  523.25, // C5
  622.25, // Eb5
  698.46, // F5
  783.99, // G5
  932.33, // Bb5
  1046.5, // C6
  1244.51,// Eb6
  1396.91,// F6
  1567.98,// G6
  1864.66,// Bb6
  2093.0, // C7
];

const MAX_PEG_VOICES = 14;

export class SynthAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private pegBus: BiquadFilterNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted: boolean = false;

  private activePegVoices = 0;
  private lastPegTime = 0;
  private lastLaserTime = 0;
  private lastZapTime = 0;
  private lastBombTime = 0;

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

      // Brick-wall-safe dynamics compressor so 60-90 simultaneous balls never clip mobile speakers
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -18;
      this.compressor.knee.value = 24;
      this.compressor.ratio.value = 10;
      this.compressor.attack.value = 0.002;
      this.compressor.release.value = 0.12;

      // Dedicated warm lowpass bus for dense melodic peg cascades (tames harsh upper aliasing)
      this.pegBus = this.ctx.createBiquadFilter();
      this.pegBus.type = 'lowpass';
      this.pegBus.frequency.value = 4600;
      this.pegBus.Q.value = 0.7;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.36;

      this.pegBus.connect(this.compressor);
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
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.36, this.ctx.currentTime, 0.015);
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

  private getBus(): {
    ctx: AudioContext;
    out: AudioNode;
    pegOut: AudioNode;
    now: number;
  } | null {
    if (this.muted) return null;
    if (!this.ctx || !this.compressor || !this.pegBus) {
      this.unlock();
    }
    if (!this.ctx || !this.compressor || !this.pegBus || this.ctx.state !== 'running') {
      return null;
    }
    return {
      ctx: this.ctx,
      out: this.compressor,
      pegOut: this.pegBus,
      now: this.ctx.currentTime,
    };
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

  public playPegHit(
    comboStep: number,
    isCrit = false,
    isSupernova = false,
    isOverdrive = false
  ): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    // Smart polyphony & micro-interval guard for 60+ ball cascades
    const minInterval = this.activePegVoices > 8 ? 0.032 : 0.02;
    if (now - this.lastPegTime < minInterval) return;
    if (this.activePegVoices >= MAX_PEG_VOICES) return;
    this.lastPegTime = now;

    // Cycle smoothly through upper two octaves once combo exceeds scale length so it stays musical
    const scaleLen = C_MINOR_PENTATONIC_HZ.length;
    const idx =
      comboStep < scaleLen
        ? Math.max(0, comboStep)
        : 5 + ((comboStep - scaleLen) % (scaleLen - 5));
    const baseFreq = C_MINOR_PENTATONIC_HZ[idx];
    // Overdrive shifts melody up +1 crystalline octave (safely capped <= 4186 Hz)
    const freq = isOverdrive ? Math.min(4186, baseFreq * 2.0) : baseFreq;

    // Automatic polyphony gain compensation: crystal clear at 1 voice, velvety waterfall at 14 voices
    const densityAtten = 1 / Math.sqrt(Math.max(1, this.activePegVoices + 1));
    const basePeak = isOverdrive ? 0.14 : isSupernova ? 0.17 : isCrit ? 0.15 : 0.125;
    const peak = basePeak * densityAtten;
    const dur = isOverdrive || isCrit || isSupernova ? 0.22 : 0.155;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    const overtoneGain = ctx.createGain();

    // Pure sine + warm triangle bell avoids harsh buzz even with dozens of overlapping hits
    osc1.type = 'triangle';
    osc2.type = 'sine';

    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(
      Math.min(5200, freq * (isOverdrive ? 1.5 : 2.0)),
      now
    );

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(peak, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

    overtoneGain.gain.setValueAtTime(0.0001, now);
    overtoneGain.gain.linearRampToValueAtTime(
      peak * (isOverdrive ? 0.56 : isSupernova ? 0.48 : 0.32),
      now + 0.004
    );
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, now + dur * 0.65);

    osc1.connect(gain);
    osc2.connect(overtoneGain);
    overtoneGain.connect(gain);
    gain.connect(pegOut);

    this.activePegVoices++;
    osc1.onended = () => {
      this.activePegVoices = Math.max(0, this.activePegVoices - 1);
      gain.disconnect();
    };

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + dur + 0.015);
    osc2.stop(now + dur + 0.015);
  }

  public playBomb(isDouble = false): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    if (now - this.lastBombTime < 0.05) return;
    this.lastBombTime = now;

    // Tight sub-bass drop (clean low-end punch without speaker mud)
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(isDouble ? 145 : 124, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.28);

    subGain.gain.setValueAtTime(0.001, now);
    subGain.gain.linearRampToValueAtTime(isDouble ? 0.42 : 0.34, now + 0.008);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);

    sub.connect(subGain);
    subGain.connect(out);
    sub.start(now);
    sub.stop(now + 0.34);

    // Filtered explosion transient
    if (this.noiseBuffer) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1450, now);
      filter.frequency.exponentialRampToValueAtTime(180, now + 0.24);

      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.22, now);
      nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);

      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(out);

      noise.start(now);
      noise.stop(now + 0.28);
    }
  }

  public playElectric(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    if (now - this.lastZapTime < 0.045) return;
    this.lastZapTime = now;

    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(1396.91, now); // F6
    osc.frequency.setValueAtTime(932.33, now + 0.02); // Bb5
    osc.frequency.setValueAtTime(1567.98, now + 0.042); // G6
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.12); // C5

    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2100, now);
    filter.Q.value = 2.8;

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playDivider(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    // C-minor pentatonic shimmer triad (C5 -> G5 -> Bb5)
    const freqs = [523.25, 783.99, 932.33];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + idx * 0.024;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.1, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      osc.connect(gain);
      gain.connect(pegOut);
      osc.start(t);
      osc.stop(t + 0.17);
    });
  }

  public playRebound(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(196, now); // G3
    osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.14); // G5

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.2, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playLaser(damage: number, isCrit = false): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    if (now - this.lastLaserTime < 0.04) return;
    this.lastLaserTime = now;

    const tier = damage >= 10000 ? 3 : damage >= 1500 ? 2 : damage >= 250 ? 1 : 0;

    // Laser beam sweep
    const laser = ctx.createOscillator();
    const laserGain = ctx.createGain();
    laser.type = 'sawtooth';
    const startHz = 932.33 + tier * 210 + (isCrit ? 180 : 0);
    laser.frequency.setValueAtTime(startHz, now);
    laser.frequency.exponentialRampToValueAtTime(130.81 + tier * 24, now + 0.14);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2800, now);
    lp.frequency.exponentialRampToValueAtTime(520, now + 0.14);

    laserGain.gain.setValueAtTime(0.001, now);
    laserGain.gain.linearRampToValueAtTime(0.12 + tier * 0.025, now + 0.004);
    laserGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);

    laser.connect(lp);
    lp.connect(laserGain);
    laserGain.connect(out);
    laser.start(now);
    laser.stop(now + 0.18);

    // Boss core impact thump
    const thump = ctx.createOscillator();
    const thumpGain = ctx.createGain();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(120 + tier * 18, now);
    thump.frequency.exponentialRampToValueAtTime(40, now + 0.13);

    thumpGain.gain.setValueAtTime(0.16 + tier * 0.045, now);
    thumpGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.15);

    thump.connect(thumpGain);
    thumpGain.connect(out);
    thump.start(now);
    thump.stop(now + 0.17);

    // Harmonized shimmer bell for big/critical hits
    if (tier >= 2 || isCrit) {
      const bell = ctx.createOscillator();
      const bGain = ctx.createGain();
      bell.type = 'sine';
      bell.frequency.setValueAtTime(tier === 3 ? 1567.98 : 1046.5, now);
      bGain.gain.setValueAtTime(0.1, now);
      bGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
      bell.connect(bGain);
      bGain.connect(out);
      bell.start(now);
      bell.stop(now + 0.26);
    }
  }

  public playSupernova(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    // Cm7 power chord swell (C5, Eb5, G5, Bb5)
    const notes = [523.25, 622.25, 783.99, 932.33];
    notes.forEach((hz) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(hz * 0.88, now);
      osc.frequency.exponentialRampToValueAtTime(hz, now + 0.08);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      osc.connect(g);
      g.connect(pegOut);
      osc.start(now);
      osc.stop(now + 0.36);
    });
  }

  public playCorruptPurify(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(261.63, now);
    osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.13);
    gain.gain.setValueAtTime(0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    osc.connect(gain);
    gain.connect(pegOut);
    osc.start(now);
    osc.stop(now + 0.19);
  }

  public playCorruptDrain(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(233.08, now); // Bb3
    osc.frequency.exponentialRampToValueAtTime(87.31, now + 0.24); // F2

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 560;

    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.27);
    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.29);
  }

  public playLaunch(index: number): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const base = C_MINOR_PENTATONIC_HZ[index % 6];
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.exponentialRampToValueAtTime(base * 1.25, now + 0.05);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.085, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);

    osc.connect(gain);
    gain.connect(pegOut);
    osc.start(now);
    osc.stop(now + 0.075);
  }

  public playBossAttack(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175 - i * 40, t);
      osc.frequency.exponentialRampToValueAtTime(52, t + 0.17);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      osc.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.21);
    }
  }

  public playWaveClear(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    // Triumphant rising Cm9 neon arpeggio (C5 - Eb5 - G5 - Bb5 - C6)
    const chord = [523.25, 622.25, 783.99, 932.33, 1046.5];
    chord.forEach((hz, i) => {
      const t = now + i * 0.062;
      const osc = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc2.type = 'sine';
      osc.frequency.setValueAtTime(hz, t);
      osc2.frequency.setValueAtTime(hz * 2, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.13, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);

      osc.connect(gain);
      osc2.connect(gain);
      gain.connect(pegOut);

      osc.start(t);
      osc2.start(t);
      osc.stop(t + 0.55);
      osc2.stop(t + 0.55);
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
      osc.frequency.exponentialRampToValueAtTime(hz * 0.94, t + 0.26);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 820;

      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);

      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.34);
    });
  }

  public playOverdriveActivate(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    // Euphoric ascending Cm9 overdrive surge (+1 octave peak)
    const notes = [523.25, 622.25, 783.99, 932.33, 1046.5, 1567.98];
    notes.forEach((hz, i) => {
      const t = now + i * 0.042;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i >= 4 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(hz, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.12, t + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.36);
      osc.connect(gain);
      gain.connect(pegOut);
      osc.start(t);
      osc.stop(t + 0.38);
    });
  }

  public playShieldBoost(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc2.type = 'sine';
    osc.frequency.setValueAtTime(622.25, now);
    osc.frequency.exponentialRampToValueAtTime(1244.51, now + 0.09);
    osc2.frequency.setValueAtTime(932.33, now);
    osc2.frequency.exponentialRampToValueAtTime(1864.66, now + 0.09);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(pegOut);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.19);
    osc2.stop(now + 0.19);
  }

  public playSlotShift(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(349.23, now);
    osc.frequency.exponentialRampToValueAtTime(523.25, now + 0.055);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.065, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);
    osc.connect(gain);
    gain.connect(pegOut);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  public playPhase2Alert(): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, out, now } = bus;

    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(261.63 + i * 95, t);
      osc.frequency.exponentialRampToValueAtTime(98, t + 0.18);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1100;
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(lp);
      lp.connect(gain);
      gain.connect(out);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  }

  public playUiClick(accent = false): void {
    const bus = this.getBus();
    if (!bus) return;
    const { ctx, pegOut, now } = bus;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 698.46 : 523.25, now);
    osc.frequency.exponentialRampToValueAtTime(accent ? 1046.5 : 622.25, now + 0.04);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.095, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.052);

    osc.connect(gain);
    gain.connect(pegOut);
    osc.start(now);
    osc.stop(now + 0.065);
  }
}

export const synthAudio = new SynthAudio();
