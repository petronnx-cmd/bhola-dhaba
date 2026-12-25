import { gameState } from './GameState';

/**
 * Procedural Web Audio API engine with separate Music and SFX buses,
 * simple distance-based positional ambience, and instant mute for tab pause / ads.
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private tandoorGain: GainNode | null = null;
  private cricketGain: GainNode | null = null;
  private highwayGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private unlocked = false;
  private muted = false;
  private noiseBuffer: AudioBuffer | null = null;
  private ambientTimer = 0;

  unlock(): void {
    if (this.unlocked) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();

      this.musicGain.connect(this.masterGain);
      this.sfxGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.noiseBuffer = this.createNoiseBuffer(2.0);
      this.applyVolumes();
      this.startAmbience();
      this.startWarmDrone();

      this.unlocked = true;
    } catch {
      // Ignore audio failures on restricted devices
    }
  }

  private createNoiseBuffer(seconds: number): AudioBuffer | null {
    if (!this.ctx) return null;
    const len = Math.floor(this.ctx.sampleRate * seconds);
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  applyVolumes(): void {
    if (!this.ctx || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 1, now, 0.04);
    this.musicGain.gain.setTargetAtTime(gameState.data.settings.musicVolume * 0.35, now, 0.05);
    this.sfxGain.gain.setTargetAtTime(gameState.data.settings.sfxVolume * 0.7, now, 0.05);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyVolumes();
  }

  private startAmbience(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;

    // 1. Tandoor fire bed (warm low-pass noise)
    const fireSrc = this.ctx.createBufferSource();
    fireSrc.buffer = this.noiseBuffer;
    fireSrc.loop = true;
    const fireFilter = this.ctx.createBiquadFilter();
    fireFilter.type = 'bandpass';
    fireFilter.frequency.value = 340;
    fireFilter.Q.value = 0.7;
    this.tandoorGain = this.ctx.createGain();
    this.tandoorGain.gain.value = 0.04;
    fireSrc.connect(fireFilter);
    fireFilter.connect(this.tandoorGain);
    this.tandoorGain.connect(this.sfxGain);
    fireSrc.start();

    // 2. Distant highway hum (very low brown-ish rumble)
    const hwySrc = this.ctx.createBufferSource();
    hwySrc.buffer = this.noiseBuffer;
    hwySrc.loop = true;
    const hwyFilter = this.ctx.createBiquadFilter();
    hwyFilter.type = 'lowpass';
    hwyFilter.frequency.value = 140;
    this.highwayGain = this.ctx.createGain();
    this.highwayGain.gain.value = 0.08;
    hwySrc.connect(hwyFilter);
    hwyFilter.connect(this.highwayGain);
    this.highwayGain.connect(this.sfxGain);
    hwySrc.start();

    // 3. Soft golden-hour crickets bed
    const crkOsc = this.ctx.createOscillator();
    crkOsc.type = 'sine';
    crkOsc.frequency.value = 4150;
    const crkLfo = this.ctx.createOscillator();
    crkLfo.type = 'square';
    crkLfo.frequency.value = 16;
    const crkLfoGain = this.ctx.createGain();
    crkLfoGain.gain.value = 0.5;
    const crkMod = this.ctx.createGain();
    crkMod.gain.value = 0;
    crkLfo.connect(crkLfoGain);
    crkLfoGain.connect(crkMod.gain);
    this.cricketGain = this.ctx.createGain();
    this.cricketGain.gain.value = 0.008;
    crkOsc.connect(crkMod);
    crkMod.connect(this.cricketGain);
    this.cricketGain.connect(this.sfxGain);
    crkOsc.start();
    crkLfo.start();

    // 4. Monsoon rain bed (muted until rain event)
    const rainSrc = this.ctx.createBufferSource();
    rainSrc.buffer = this.noiseBuffer;
    rainSrc.loop = true;
    const rainFilter = this.ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1200;
    rainFilter.Q.value = 0.5;
    this.rainGain = this.ctx.createGain();
    this.rainGain.gain.value = 0;
    rainSrc.connect(rainFilter);
    rainFilter.connect(this.rainGain);
    this.rainGain.connect(this.sfxGain);
    rainSrc.start();

    // 5. Speed-reactive truck diesel engine (muted outside driving mode)
    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;
    const engFilter = this.ctx.createBiquadFilter();
    engFilter.type = 'lowpass';
    engFilter.frequency.value = 260;

    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 46;
    this.engineOsc2 = this.ctx.createOscillator();
    this.engineOsc2.type = 'triangle';
    this.engineOsc2.frequency.value = 92;

    this.engineOsc.connect(engFilter);
    this.engineOsc2.connect(engFilter);
    engFilter.connect(this.engineGain);
    this.engineGain.connect(this.sfxGain);
    this.engineOsc.start();
    this.engineOsc2.start();
  }

  private startWarmDrone(): void {
    if (!this.ctx || !this.musicGain) return;
    // Gentle warm Indian drone (Sa - Pa - Sa, D3 - A3 - D4)
    const freqs = [146.83, 220.0, 293.66];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = idx === 1 ? 'triangle' : 'sine';
      osc.frequency.value = f;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 520 + idx * 140;

      const g = this.ctx.createGain();
      g.gain.value = idx === 0 ? 0.14 : 0.06;

      // Slow breathing modulation
      const lfo = this.ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 0.08 + idx * 0.03;
      const lfoAmt = this.ctx.createGain();
      lfoAmt.gain.value = 0.02;
      lfo.connect(lfoAmt);
      lfoAmt.connect(g.gain);

      osc.connect(filter);
      filter.connect(g);
      g.connect(this.musicGain);
      osc.start();
      lfo.start();
    });
  }

  /**
   * Update distance-based positional ambience relative to the player.
   */
  updateListener(
    playerX: number,
    playerZ: number,
    tandoorX: number,
    tandoorZ: number,
    highwayZ: number,
    dt: number,
  ): void {
    if (!this.ctx || !this.unlocked || this.muted) return;
    const now = this.ctx.currentTime;

    const dTandoor = Math.hypot(playerX - tandoorX, playerZ - tandoorZ);
    const tandoorVol = Math.max(0.015, 0.22 * (1 - Math.min(dTandoor / 14, 1)));
    this.tandoorGain?.gain.setTargetAtTime(tandoorVol, now, 0.1);

    const dHighway = Math.abs(playerZ - highwayZ);
    const hwyVol = Math.max(0.02, 0.14 * (1 - Math.min(dHighway / 22, 1)));
    this.highwayGain?.gain.setTargetAtTime(hwyVol, now, 0.1);

    // Subtle field crickets grow louder near the mustard fields (away from road)
    const fieldFactor = Math.min(Math.max((dHighway - 8) / 14, 0), 1);
    this.cricketGain?.gain.setTargetAtTime(0.005 + fieldFactor * 0.018, now, 0.15);

    // Occasional tandoor crackle pop when close
    this.ambientTimer += dt;
    if (this.ambientTimer > 0.65) {
      this.ambientTimer = 0;
      if (dTandoor < 9 && Math.random() < 0.45) {
        this.playCrackle(Math.max(0.05, 1 - dTandoor / 10));
      }
    }
  }

  private playCrackle(intensity = 0.5): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1800 + Math.random() * 1400;
    const g = this.ctx.createGain();
    const t = this.ctx.currentTime;
    g.gain.setValueAtTime(0.08 * intensity, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random() * 1.5, 0.05);
  }

  playCoin(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [987.77, 1318.51, 1760.0].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.055);
      g.gain.linearRampToValueAtTime(0.18, t + i * 0.055 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.055 + 0.25);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + i * 0.055);
      osc.stop(t + i * 0.055 + 0.27);
    });
  }

  playUtensil(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1650 + Math.random() * 250, t);
    osc.frequency.exponentialRampToValueAtTime(920, t + 0.09);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  playSizzle(duration = 0.45): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2400, t);
    filter.Q.value = 1.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random(), duration + 0.05);
  }

  playSlap(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(70, t + 0.08);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.12);
    this.playSizzle(0.28);
  }

  playOrderBell(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(784, t);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(g);
    g.connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + 0.38);
  }

  playClean(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1100, t);
    filter.frequency.linearRampToValueAtTime(1900, t + 0.18);
    filter.Q.value = 1.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t, 0.2, 0.25);
  }

  playStep(): void {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.muted) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.055, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.06);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t, Math.random(), 0.07);
  }

  playTruckHorn(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    // Friendly distant two-tone Indian highway horn
    [310, 390].forEach((freq) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 950;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.035, t + 0.04);
      g.gain.setValueAtTime(0.035, t + 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.38);
      osc.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.4);
    });
  }

  setRainIntensity(amount: number): void {
    if (!this.ctx || !this.rainGain) return;
    const target = Math.max(0, Math.min(1, amount)) * 0.22;
    this.rainGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
  }

  setTruckEngine(active: boolean, speedRatio = 0): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc || !this.engineOsc2) return;
    const now = this.ctx.currentTime;
    if (!active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.15);
      return;
    }
    const r = Math.max(0, Math.min(1.2, speedRatio));
    this.engineGain.gain.setTargetAtTime(0.08 + r * 0.14, now, 0.08);
    this.engineOsc.frequency.setTargetAtTime(42 + r * 72, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(84 + r * 144, now, 0.06);
  }

  playFanfare(): void {
    this.unlock();
    if (!this.ctx || !this.sfxGain) return;
    const t = this.ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t + i * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, t + i * 0.08);
      g.gain.linearRampToValueAtTime(0.16, t + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t + i * 0.08 + 0.36);
      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(t + i * 0.08);
      osc.stop(t + i * 0.08 + 0.38);
    });
  }
}

export const audio = new AudioManager();
