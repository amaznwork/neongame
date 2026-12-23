import {
  BOARD_H,
  BOARD_W,
  COLORS,
  DIVIDER_PIN_RADIUS,
  LAUNCHER_X,
  LAUNCHER_Y,
  PEG_FIELD_BOTTOM,
  PEG_FIELD_TOP,
  PLAY_BOTTOM,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  SLOT_BOTTOM,
  SLOT_TOP,
  formatNumber,
} from './constants';
import type { EffectsEngine } from './EffectsEngine';
import type {
  Ball,
  BossState,
  CollectorSlot,
  GamePhase,
  Peg,
  ThemeDef,
  TrajectoryResult,
  Vec2,
} from './types';

export interface RenderState {
  time: number;
  phase: GamePhase;
  theme: ThemeDef;
  boss: BossState;
  pegs: Peg[];
  balls: Ball[];
  slots: CollectorSlot[];
  effects: EffectsEngine;
  aimAngle: number;
  isAiming: boolean;
  isAimCancelled: boolean;
  thumbMode: boolean;
  thumbPointer: Vec2 | null;
  trajectory: TrajectoryResult | null;
  launcherRecoil: number;
  ballsReady: number;
  turnCombo: number;
  turnDamage: number;
  liveTurnCharge: number;
  energyPenalty: number;
  overdriveCharge: number;
  overdriveActive: boolean;
}

export class Renderer {
  public render(ctx: CanvasRenderingContext2D, state: RenderState): void {
    const { effects, time, theme } = state;

    ctx.save();

    // Theme deep arcade base
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    // Camera screen shake transform
    if (effects.shakeAmount > 0.1) {
      ctx.translate(effects.shakeX, effects.shakeY);
    }

    // 1. Pulsing cyber background grid (theme-tinted, gold/magenta surge during OVERDRIVE!)
    this.drawBackgroundGrid(
      ctx,
      time,
      effects.gridPulse,
      effects.gridPulseColor,
      state.boss.accentColor,
      state.overdriveActive,
      theme
    );

    // 1b. Octa-Vórtice subtle gravity vortex swirl behind pegs
    if (state.boss.archetype === 'vortex' && state.phase !== 'TITLE') {
      this.drawVortexField(ctx, time);
    }

    // 1c. Giant translucent pulsing COMBO xN center-background watermark
    const showComboWatermark =
      (state.phase === 'DROPPING' || state.phase === 'WAVE_CLEAR') &&
      (state.overdriveActive ? state.turnCombo >= 1 : state.turnCombo >= 2);
    if (showComboWatermark) {
      this.drawComboWatermark(ctx, state.turnCombo, effects.comboPulse, time, state.overdriveActive, theme);
    }

    // 2. Arena rails + integrated luminous OVERDRIVE edge meter
    this.drawArenaFrame(
      ctx,
      theme.primary,
      effects.gridPulse,
      state.overdriveCharge,
      state.overdriveActive,
      time
    );

    // 3. Bottom collector slots
    this.drawCollectorSlots(ctx, state.slots, time, state.overdriveActive, theme);

    // 4. Trajectory preview line (when aiming)
    if (state.phase === 'AIMING' && state.trajectory) {
      this.drawTrajectory(ctx, state.trajectory, state.isAiming, state.isAimCancelled, time, theme);
    }

    // 5. Pegs (with 3-charge x2 portal segments, theme normal/lit colors, and spring scale)
    this.drawPegs(ctx, state.pegs, time, theme);

    // 6. Geometric Boss Core, orbital mini-shields, bars, ability & fixed corruption badge
    if (state.phase !== 'TITLE') {
      this.drawBoss(ctx, state.boss, state.energyPenalty, time);
    } else {
      this.drawTitleBossGhost(ctx, state.boss, time, theme);
    }

    // 7. Top Launcher Turret (clean — no corruption text clutter!)
    this.drawLauncher(
      ctx,
      state.aimAngle,
      state.launcherRecoil,
      state.phase === 'AIMING',
      state.ballsReady,
      state.overdriveActive,
      time,
      theme
    );

    // 8. Additive glow layer: trails, lasers, lightning, peg pops, shockwaves, flying shards, particles
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    this.drawBallTrails(ctx, state.balls, theme);
    this.drawLasers(ctx, effects);
    this.drawLightning(ctx, effects);
    this.drawPegPops(ctx, effects);
    this.drawShockwaves(ctx, effects);
    this.drawFlyingShards(ctx, effects);
    this.drawParticles(ctx, effects);
    ctx.restore();

    // 9. Crisp ball bodies on top of trails
    this.drawBalls(ctx, state.balls, time);

    // 10. Ergonomic bottom-half thumb slider & compact cancel pill ABOVE slots (never covers x5/REBOTE)
    if (state.phase === 'AIMING' && state.isAiming) {
      this.drawThumbControls(ctx, state.isAimCancelled, state.thumbMode, state.thumbPointer, time, theme);
    }

    // 11. Real-time live CARGA & COMBO wing gauges (ticks up on every single bounce!)
    if (state.phase === 'DROPPING' && state.liveTurnCharge > 0) {
      this.drawLiveTurnCounter(ctx, state.liveTurnCharge, state.turnCombo, state.overdriveActive, theme);
    }

    // 12. Floating damage & deduplicated pop numbers
    this.drawFloatingNumbers(ctx, effects);

    // 13. Subtle screen flash on mega hits / boss attack / Overdrive
    if (effects.screenFlash > 0.005) {
      ctx.fillStyle = hexToRgba(effects.screenFlashColor, effects.screenFlash);
      ctx.fillRect(-20, -20, BOARD_W + 40, BOARD_H + 40);
    }

    ctx.restore();
  }

  private drawBackgroundGrid(
    ctx: CanvasRenderingContext2D,
    time: number,
    pulse: number,
    pulseColor: string,
    bossAccent: string,
    overdriveActive: boolean,
    theme: ThemeDef
  ): void {
    const odBeat = overdriveActive ? 0.5 + 0.5 * Math.sin(time * 7.5) : 0;
    const odColor = odBeat > 0.5 ? COLORS.gold : COLORS.magenta;
    const effPulse = overdriveActive ? Math.max(pulse, 0.35 + odBeat * 0.38) : pulse;
    const effColor = overdriveActive ? odColor : pulse > 0.15 ? pulseColor : theme.primary;

    // Subtle radial spotlight behind boss & center
    const grad = ctx.createRadialGradient(
      BOARD_W * 0.5,
      165,
      10,
      BOARD_W * 0.5,
      240,
      390
    );
    grad.addColorStop(
      0,
      hexToRgba(overdriveActive ? odColor : theme.primary || bossAccent, 0.12 + effPulse * 0.16)
    );
    grad.addColorStop(0.55, hexToRgba(overdriveActive ? odColor : theme.secondary, 0.04 + effPulse * 0.08));
    grad.addColorStop(1, 'rgba(7, 7, 13, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, BOARD_W, BOARD_H);

    // Precision grid that breathes and pulses with damage / Overdrive
    const cell = 30;
    const baseAlpha = 0.07 + effPulse * 0.18;
    const strokeCol = effPulse > 0.14 ? effColor : theme.grid;
    ctx.strokeStyle = hexToRgba(strokeCol, baseAlpha);
    ctx.lineWidth = effPulse > 0.25 ? 1.2 : 0.85;

    ctx.beginPath();
    for (let x = PLAY_LEFT; x <= PLAY_RIGHT; x += cell) {
      ctx.moveTo(x, PLAY_TOP);
      ctx.lineTo(x, PLAY_BOTTOM);
    }
    const yDrift = (time * (overdriveActive ? 22 : 8)) % cell;
    for (let y = PLAY_TOP + yDrift; y <= PLAY_BOTTOM; y += cell) {
      ctx.moveTo(PLAY_LEFT, y);
      ctx.lineTo(PLAY_RIGHT, y);
    }
    ctx.stroke();

    if (effPulse > 0.18) {
      ctx.fillStyle = hexToRgba(effColor, effPulse * 0.34);
      for (let x = PLAY_LEFT; x <= PLAY_RIGHT; x += cell * 2) {
        for (let y = PLAY_TOP + yDrift; y <= PLAY_BOTTOM; y += cell * 2) {
          ctx.fillRect(x - 1, y - 1, 2, 2);
        }
      }
    }
  }

  private drawVortexField(ctx: CanvasRenderingContext2D, time: number): void {
    const cx = BOARD_W * 0.5;
    const cy = (PEG_FIELD_TOP + PEG_FIELD_BOTTOM) * 0.5;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 0.65);

    const grad = ctx.createRadialGradient(0, 0, 8, 0, 0, 140);
    grad.addColorStop(0, 'rgba(255, 30, 77, 0.12)');
    grad.addColorStop(0.55, 'rgba(180, 76, 255, 0.05)');
    grad.addColorStop(1, 'rgba(7, 7, 13, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 140, 0, Math.PI * 2);
    ctx.fill();

    // Subtle concentric vortex arcs
    ctx.strokeStyle = 'rgba(255, 30, 77, 0.16)';
    ctx.lineWidth = 1.2;
    for (let r = 34; r <= 118; r += 28) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI, Math.PI * 1.65);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawComboWatermark(
    ctx: CanvasRenderingContext2D,
    combo: number,
    comboPulse: number,
    time: number,
    overdriveActive: boolean,
    theme: ThemeDef
  ): void {
    const cx = BOARD_W * 0.5;
    const cy = (PEG_FIELD_TOP + PEG_FIELD_BOTTOM) * 0.5;

    const odShift = overdriveActive ? (Math.sin(time * 8) > 0 ? COLORS.gold : COLORS.magenta) : null;
    const color =
      odShift ??
      (combo >= 50
        ? COLORS.gold
        : combo >= 25
          ? COLORS.magenta
          : combo >= 10
            ? theme.highlight
            : theme.primary);

    const baseAlpha = overdriveActive
      ? 0.24
      : combo >= 50
        ? 0.22
        : combo >= 25
          ? 0.17
          : combo >= 10
            ? 0.14
            : 0.11;
    const alpha = Math.min(0.36, baseAlpha + comboPulse * 0.14);
    const breath = 1 + Math.sin(time * (overdriveActive ? 10 : 6)) * 0.02;
    const scale = (1 + comboPulse * 0.2) * breath;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (combo >= 10 || overdriveActive) {
      const halo = ctx.createRadialGradient(0, 0, 12, 0, 0, 165);
      halo.addColorStop(0, hexToRgba(color, alpha * 0.55));
      halo.addColorStop(1, 'rgba(7, 7, 13, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(0, 0, 165, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.font = '800 17px "Orbitron", "JetBrains Mono", monospace';
    ctx.fillStyle = hexToRgba(color, alpha * 0.9);
    ctx.fillText(overdriveActive ? 'OVERDRIVE COMBO' : 'COMBO', 0, -48);

    const numSize = combo >= 100 ? 78 : combo >= 25 || overdriveActive ? 94 : 84;
    ctx.font = `900 ${numSize}px "Orbitron", "JetBrains Mono", monospace`;
    ctx.fillStyle = hexToRgba(color, alpha);
    ctx.shadowColor = color;
    ctx.shadowBlur = combo >= 25 || overdriveActive ? 30 : 16;
    ctx.fillText(`x${combo}`, 0, 12);

    ctx.restore();
  }

  private drawArenaFrame(
    ctx: CanvasRenderingContext2D,
    accent: string,
    pulse: number,
    overdriveCharge: number,
    overdriveActive: boolean,
    time: number
  ): void {
    ctx.save();

    const railTop = PLAY_TOP + 12;
    const railBottom = SLOT_BOTTOM;
    const railHeight = railBottom - railTop;

    const odPulse = 0.5 + 0.5 * Math.sin(time * 9);
    const frameColor = overdriveActive
      ? odPulse > 0.5
        ? COLORS.gold
        : COLORS.magenta
      : accent;

    // Base structural side rails
    ctx.strokeStyle = hexToRgba(frameColor, overdriveActive ? 0.45 + odPulse * 0.4 : 0.24 + pulse * 0.3);
    ctx.lineWidth = overdriveActive ? 2.5 : 1.5;

    ctx.beginPath();
    ctx.moveTo(PLAY_LEFT, railTop);
    ctx.lineTo(PLAY_LEFT, railBottom);
    ctx.moveTo(PLAY_RIGHT, railTop);
    ctx.lineTo(PLAY_RIGHT, railBottom);
    ctx.stroke();

    // Integrated luminous OVERDRIVE edge bar rising symmetrically up both side rails
    const pct = overdriveActive ? 1 : Math.max(0, Math.min(1, overdriveCharge / 100));
    if (pct > 0.005) {
      const fillH = railHeight * pct;
      const fillTop = railBottom - fillH;
      const odBarColor = overdriveActive
        ? odPulse > 0.5
          ? COLORS.gold
          : COLORS.magenta
        : pct >= 0.75
          ? COLORS.gold
          : pct >= 0.4
            ? COLORS.magenta
            : COLORS.cyan;

      ctx.save();
      ctx.strokeStyle = odBarColor;
      ctx.lineWidth = overdriveActive ? 4 : 3;
      ctx.lineCap = 'round';
      ctx.shadowColor = odBarColor;
      ctx.shadowBlur = overdriveActive ? 16 : 9;

      ctx.beginPath();
      ctx.moveTo(PLAY_LEFT, railBottom);
      ctx.lineTo(PLAY_LEFT, fillTop);
      ctx.moveTo(PLAY_RIGHT, railBottom);
      ctx.lineTo(PLAY_RIGHT, fillTop);
      ctx.stroke();
      ctx.restore();
    }

    // Discreet integrated OVERDRIVE status pill along left rail margin (cleanly clear of boss bar)
    if (overdriveActive || overdriveCharge > 0) {
      ctx.save();
      ctx.font = '800 8px "Orbitron", "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = overdriveActive
        ? odPulse > 0.5
          ? COLORS.gold
          : COLORS.magenta
        : 'rgba(0, 245, 255, 0.72)';
      ctx.fillText(
        overdriveActive ? '⚡ OVERDRIVE' : `OD ${Math.round(overdriveCharge)}%`,
        PLAY_LEFT + 7,
        PLAY_TOP + 22
      );
      ctx.restore();
    }

    // Crisp corner brackets
    const b = 12;
    ctx.strokeStyle = hexToRgba(overdriveActive ? COLORS.gold : COLORS.cyan, 0.65);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PLAY_LEFT, PLAY_TOP + b);
    ctx.lineTo(PLAY_LEFT, PLAY_TOP);
    ctx.lineTo(PLAY_LEFT + b, PLAY_TOP);
    ctx.moveTo(PLAY_RIGHT - b, PLAY_TOP);
    ctx.lineTo(PLAY_RIGHT, PLAY_TOP);
    ctx.lineTo(PLAY_RIGHT, PLAY_TOP + b);
    ctx.stroke();
    ctx.restore();
  }

  private drawBoss(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    energyPenalty: number,
    time: number
  ): void {
    ctx.save();

    const scale = 1 + boss.scaleKick * 0.18;
    const breath = 1 + Math.sin(time * 3.1) * 0.025;
    const r = boss.radius * scale * breath;
    const isFlashing = boss.hitFlash > 0.05;

    ctx.translate(boss.x, boss.y);

    // Outer ambient glow halo
    const aura = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 1.9);
    aura.addColorStop(
      0,
      hexToRgba(isFlashing ? COLORS.white : boss.accentColor, isFlashing ? 0.55 : 0.28)
    );
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    // Shield energy shell (if boss has shield)
    if (boss.shield > 0) {
      ctx.save();
      ctx.rotate(-time * 0.8);
      ctx.strokeStyle = hexToRgba(COLORS.shield, 0.85);
      ctx.lineWidth = 2.8;
      ctx.setLineDash([10, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Outer rotating geometric ring
    ctx.save();
    ctx.rotate(boss.rotation);
    this.traceBossShape(ctx, boss.shape, r);
    ctx.fillStyle = isFlashing ? '#ffffff' : hexToRgba(boss.accentColor, 0.18);
    ctx.fill();
    ctx.lineWidth = isFlashing ? 3.5 : boss.isElite ? 3 : 2.5;
    ctx.strokeStyle = isFlashing ? '#ffffff' : boss.accentColor;
    ctx.shadowColor = isFlashing ? '#ffffff' : boss.accentColor;
    ctx.shadowBlur = isFlashing ? 24 : 14;
    ctx.stroke();
    ctx.restore();

    // Counter-rotating inner core
    ctx.save();
    ctx.rotate(-boss.rotation * 1.5);
    this.traceBossShape(ctx, boss.shape, r * 0.58);
    ctx.fillStyle = isFlashing ? '#ffffff' : hexToRgba(boss.secondaryColor, 0.28);
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = isFlashing ? '#ffffff' : boss.secondaryColor;
    ctx.stroke();
    ctx.restore();

    // Eye / central singularity core
    const dangerPulse = boss.turnsToAttack <= 1 ? 0.5 + 0.5 * Math.sin(time * 14) : 0;
    const eyeColor = isFlashing
      ? '#ffffff'
      : dangerPulse > 0.5
        ? COLORS.red
        : boss.accentColor;
    ctx.fillStyle = eyeColor;
    ctx.shadowColor = eyeColor;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2);
    ctx.fill();

    // Hexa-Centinela 2 orbital mini-shields (+50% charge bounce!)
    if (boss.orbitalShields.length > 0) {
      // Faint orbit path ring
      ctx.strokeStyle = 'rgba(0, 245, 255, 0.14)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, boss.orbitalShields[0].orbitRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      for (let i = 0; i < boss.orbitalShields.length; i++) {
        const sh = boss.orbitalShields[i];
        const sx = Math.cos(sh.angle) * sh.orbitRadius;
        const sy = Math.sin(sh.angle) * sh.orbitRadius;
        const shFlash = sh.hitFlash > 0.05;
        const shCol = shFlash ? '#ffffff' : COLORS.gold;

        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(sh.angle + Math.PI / 2);

        ctx.fillStyle = hexToRgba(shCol, shFlash ? 0.95 : 0.28);
        ctx.strokeStyle = shCol;
        ctx.lineWidth = 2.2;
        ctx.shadowColor = shCol;
        ctx.shadowBlur = shFlash ? 18 : 10;

        // Sleek geometric mini-shield capsule
        roundRect(ctx, -12, -5.5, 24, 11, 5);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-4, -1.5, 8, 3);
        ctx.restore();
      }
    }

    ctx.restore();

    // Integrated boss HP, ability label & fixed corruption badge
    this.drawBossBars(ctx, boss, energyPenalty, time);
  }

  private drawBossBars(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    energyPenalty: number,
    time: number
  ): void {
    const barW = 212;
    const barH = 8;
    const bx = BOARD_W / 2 - barW / 2;
    const by = 62;

    ctx.save();
    ctx.font = '700 10px "Orbitron", "JetBrains Mono", monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = hexToRgba(boss.accentColor, 0.96);
    const elitePrefix = boss.isElite ? '★ ' : '';
    ctx.fillText(`${elitePrefix}W${boss.wave} · ${boss.name}`, bx, by - 8);

    const urgent = boss.turnsToAttack <= 1;
    const pulse = urgent ? 0.65 + 0.35 * Math.sin(time * 12) : 1;
    ctx.textAlign = 'right';
    ctx.fillStyle = urgent ? hexToRgba(COLORS.red, pulse) : 'rgba(220, 232, 255, 0.78)';
    ctx.font = '700 10px "JetBrains Mono", monospace';
    ctx.fillText(
      urgent ? `¡ATAQUE EN 1T!` : `ATAQUE: ${boss.turnsToAttack}T`,
      bx + barW,
      by - 8
    );

    // HP Bar Track
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    roundRect(ctx, bx, by, barW, barH, 3);
    ctx.fill();

    const hpPct = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    if (hpPct > 0) {
      const grad = ctx.createLinearGradient(bx, by, bx + barW, by);
      grad.addColorStop(0, boss.accentColor);
      grad.addColorStop(1, boss.secondaryColor);
      ctx.fillStyle = boss.hitFlash > 0.1 ? '#ffffff' : grad;
      roundRect(ctx, bx, by, Math.max(4, barW * hpPct), barH, 3);
      ctx.fill();
    }

    // Shield overlay bar if present
    let nextY = by + barH + 9;
    if (boss.maxShield > 0 && boss.shield > 0) {
      const shPct = Math.max(0, Math.min(1, boss.shield / boss.maxShield));
      ctx.fillStyle = COLORS.shield;
      roundRect(ctx, bx, by + barH + 2, Math.max(4, barW * shPct), 3.5, 2);
      ctx.fill();
      nextY = by + barH + 12;
    }

    // Crisp numeric HP center readout
    ctx.font = '800 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    const hpText =
      boss.shield > 0
        ? `${formatNumber(boss.hp)}  [🛡 ${formatNumber(boss.shield)}]`
        : `${formatNumber(boss.hp)} / ${formatNumber(boss.maxHp)}`;
    ctx.fillText(hpText, BOARD_W / 2, nextY);

    // Short Boss Ability tag OR fixed Corrupted Penalty pill directly below HP readout
    const subY = nextY + 12;
    if (energyPenalty > 0) {
      const pillText = `⚠ CORRUPCIÓN -${Math.round(energyPenalty * 100)}% DAÑO`;
      const pillW = 166;
      const pillH = 14;
      ctx.fillStyle = 'rgba(255, 30, 77, 0.22)';
      ctx.strokeStyle = 'rgba(255, 30, 77, 0.72)';
      ctx.lineWidth = 1;
      roundRect(ctx, BOARD_W / 2 - pillW / 2, subY - pillH / 2, pillW, pillH, 4);
      ctx.fill();
      ctx.stroke();

      ctx.font = '800 8.5px "JetBrains Mono", monospace';
      ctx.fillStyle = '#ff6b8b';
      ctx.fillText(pillText, BOARD_W / 2, subY + 0.5);
    } else {
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.fillStyle = hexToRgba(boss.accentColor, 0.76);
      ctx.fillText(boss.abilityLabel, BOARD_W / 2, subY);
    }

    ctx.restore();
  }

  private traceBossShape(ctx: CanvasRenderingContext2D, shape: BossState['shape'], r: number): void {
    ctx.beginPath();
    switch (shape) {
      case 'hex': {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }
      case 'prism': {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(a) * r * 1.15;
          const y = Math.sin(a) * r * 1.15;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }
      case 'octa': {
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          const rad = i % 2 === 0 ? r * 1.08 : r * 0.82;
          const x = Math.cos(a) * rad;
          const y = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }
      case 'star': {
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
          const rad = i % 2 === 0 ? r * 1.14 : r * 0.54;
          const x = Math.cos(a) * rad;
          const y = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }
      case 'singularity': {
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const rad = i % 3 === 0 ? r * 1.16 : r * 0.78;
          const x = Math.cos(a) * rad;
          const y = Math.sin(a) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        break;
      }
    }
  }

  private drawTitleBossGhost(
    ctx: CanvasRenderingContext2D,
    boss: BossState,
    time: number,
    theme: ThemeDef
  ): void {
    ctx.save();
    ctx.translate(boss.x, boss.y);
    const r = boss.radius * (1 + Math.sin(time * 2.4) * 0.04);

    const aura = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 2.1);
    aura.addColorStop(0, hexToRgba(theme.primary, 0.32));
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.rotate(boss.rotation);
    this.traceBossShape(ctx, boss.shape, r);
    ctx.fillStyle = hexToRgba(theme.primary, 0.14);
    ctx.fill();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = theme.primary;
    ctx.shadowColor = theme.primary;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.rotate(-boss.rotation * 1.4);
    this.traceBossShape(ctx, boss.shape, r * 0.56);
    ctx.strokeStyle = theme.secondary;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private drawLauncher(
    ctx: CanvasRenderingContext2D,
    angle: number,
    recoil: number,
    isAimPhase: boolean,
    ballsReady: number,
    overdriveActive: boolean,
    time: number,
    theme: ThemeDef
  ): void {
    ctx.save();
    ctx.translate(LAUNCHER_X, LAUNCHER_Y);

    const accent = overdriveActive ? COLORS.gold : theme.primary;

    // Subtle mounting arc
    ctx.strokeStyle = hexToRgba(accent, 0.24);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();

    // Rotating cannon barrel
    ctx.save();
    ctx.rotate(angle - Math.PI / 2);
    const kick = recoil * 6;
    ctx.translate(0, -kick);

    ctx.fillStyle = '#0d1324';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.shadowColor = accent;
    ctx.shadowBlur = isAimPhase || overdriveActive ? 14 : 6;

    roundRect(ctx, -7, -2, 14, 24, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-3.5, 17, 7, 3);
    ctx.restore();

    // Central emitter hub
    const hubPulse = 0.7 + 0.3 * Math.sin(time * 6);
    ctx.fillStyle = '#0d1324';
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hexToRgba(accent, hubPulse);
    ctx.beginPath();
    ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Clean ammo badge beside launcher
    ctx.font = '800 10.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = accent;
    ctx.fillText(`×${ballsReady}`, 20, 0);

    ctx.restore();
  }

  private drawTrajectory(
    ctx: CanvasRenderingContext2D,
    trajectory: TrajectoryResult,
    isDragging: boolean,
    isCancelled: boolean,
    time: number,
    theme: ThemeDef
  ): void {
    const { points, impactPoint } = trajectory;
    if (points.length < 2) return;

    ctx.save();
    const baseAlpha = isCancelled ? 0.36 : isDragging ? 0.94 : 0.45;
    const dotColor = isCancelled ? COLORS.red : theme.primary;

    for (let i = 0; i < points.length; i++) {
      if (isCancelled && i % 2 === 1) continue;
      const p = points[i];
      const t = i / points.length;
      const pulse = 0.75 + 0.25 * Math.sin(time * 10 - i * 0.45);
      const alpha = (1 - t * 0.78) * baseAlpha * pulse;
      const rad = (1 - t * 0.45) * (isDragging ? 3.2 : 2.3);

      ctx.fillStyle = hexToRgba(dotColor, alpha);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    if (impactPoint && !isCancelled) {
      ctx.strokeStyle = hexToRgba(theme.highlight, isDragging ? 0.92 : 0.4);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(impactPoint.x, impactPoint.y, 9 + Math.sin(time * 9) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawPegs(ctx: CanvasRenderingContext2D, pegs: Peg[], time: number, theme: ThemeDef): void {
    for (let i = 0; i < pegs.length; i++) {
      const peg = pegs[i];
      if (!peg.alive) continue;

      const appear = Math.min(1, peg.spawnAnim);
      const scale = appear * peg.springScale;
      const r = peg.radius * scale;
      if (r <= 0.5) continue;

      const flash = peg.hitFlash > 0.05;
      const pulse = 0.5 + 0.5 * Math.sin(time * 4.5 + peg.pulsePhase);

      ctx.save();
      ctx.translate(peg.x, peg.y);

      switch (peg.type) {
        case 'normal': {
          const col = flash ? '#ffffff' : peg.lit ? theme.litPeg : theme.normalPeg;
          ctx.fillStyle = hexToRgba(col, flash ? 0.95 : peg.lit ? 0.42 : 0.16);
          ctx.strokeStyle = col;
          ctx.lineWidth = peg.lit ? 2.4 : 2;
          ctx.shadowColor = col;
          ctx.shadowBlur = flash ? 20 : peg.lit ? 15 : 8;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = flash || peg.lit ? '#ffffff' : hexToRgba(theme.normalPeg, 0.85);
          ctx.beginPath();
          ctx.arc(0, 0, r * (peg.lit ? 0.44 : 0.32), 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'bomb': {
          const col = flash ? '#ffffff' : COLORS.orange;
          ctx.strokeStyle = hexToRgba(COLORS.orange, 0.22 + pulse * 0.25);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(0, 0, r + 3 + pulse * 2.5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = hexToRgba(col, flash ? 0.95 : 0.26);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.2;
          ctx.shadowColor = col;
          ctx.shadowBlur = 12;
          drawPolygon(ctx, 8, r);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = COLORS.yellow;
          drawPolygon(ctx, 4, r * 0.45);
          ctx.fill();
          break;
        }
        case 'divider': {
          const col = flash ? '#ffffff' : COLORS.green;

          // 3-segment visible charge ring around the x2 portal!
          const maxCharges = Math.max(1, peg.maxHp);
          const ringR = r + 4.2;
          const gap = 0.24;
          const segSpan = (Math.PI * 2) / maxCharges - gap;
          for (let c = 0; c < maxCharges; c++) {
            const startA = -Math.PI / 2 + c * ((Math.PI * 2) / maxCharges) + gap * 0.5;
            const active = c < peg.hp;
            ctx.strokeStyle = active
              ? hexToRgba(COLORS.green, 0.95)
              : 'rgba(0, 255, 136, 0.16)';
            ctx.lineWidth = active ? 2.2 : 1.3;
            ctx.beginPath();
            ctx.arc(0, 0, ringR, startA, startA + segSpan);
            ctx.stroke();
          }

          ctx.fillStyle = hexToRgba(col, flash ? 0.95 : 0.24);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.1;
          ctx.shadowColor = col;
          ctx.shadowBlur = 13;

          ctx.save();
          ctx.rotate(Math.PI / 4);
          const s = r * 1.42;
          roundRect(ctx, -s / 2, -s / 2, s, s, 3.5);
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          // Crisp x2 label
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#ffffff';
          ctx.font = '800 8.5px "JetBrains Mono", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('x2', 0, 0.5);

          // Tiny remaining charge count badge (3 / 2 / 1)
          const bx = r * 0.92;
          const by = r * 0.85;
          ctx.fillStyle = '#07070d';
          ctx.strokeStyle = COLORS.green;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(bx, by, 5.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = COLORS.green;
          ctx.font = '900 7.5px "JetBrains Mono", monospace';
          ctx.fillText(String(peg.hp), bx, by + 0.5);
          break;
        }
        case 'electric': {
          const col = flash ? '#ffffff' : COLORS.violet;
          ctx.fillStyle = hexToRgba(col, flash ? 0.95 : 0.24);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2.2;
          ctx.shadowColor = col;
          ctx.shadowBlur = 12;
          drawPolygon(ctx, 6, r * 1.06);
          ctx.fill();
          ctx.stroke();

          ctx.shadowBlur = 0;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(1.5, -5.5);
          ctx.lineTo(-2.8, 0.5);
          ctx.lineTo(0.8, 0.5);
          ctx.lineTo(-1.5, 5.5);
          ctx.stroke();
          break;
        }
        case 'corrupted': {
          const col = flash ? '#ffffff' : COLORS.red;
          ctx.strokeStyle = hexToRgba(COLORS.red, 0.25 + pulse * 0.45);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, r + 4 + pulse * 2.5, 0, Math.PI * 2);
          ctx.stroke();

          ctx.rotate(time * 1.4);
          ctx.fillStyle = hexToRgba(col, flash ? 0.95 : 0.34);
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.shadowColor = col;
          ctx.shadowBlur = 14;

          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2;
            const rad = k % 2 === 0 ? r * 1.18 : r * 0.62;
            const x = Math.cos(a) * rad;
            const y = Math.sin(a) * rad;
            if (k === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = peg.hp > 1 ? '#ffffff' : '#18050b';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
      }

      ctx.restore();
    }
  }

  private drawCollectorSlots(
    ctx: CanvasRenderingContext2D,
    slots: CollectorSlot[],
    time: number,
    overdriveActive: boolean,
    theme: ThemeDef
  ): void {
    const h = SLOT_BOTTOM - SLOT_TOP;

    for (let i = 0; i < slots.length; i++) {
      const slot = slots[i];
      const compressY = slot.compress * 8;
      const sx = slot.x + 3;
      const sw = slot.width - 6;
      const sy = SLOT_TOP + 6 + compressY;
      const sh = h - 8 - compressY;

      ctx.save();

      const glowAlpha = (overdriveActive ? 0.24 : 0.14) + slot.flash * 0.55;
      const grad = ctx.createLinearGradient(sx, sy, sx, sy + sh);
      grad.addColorStop(0, hexToRgba(slot.color, glowAlpha));
      grad.addColorStop(1, hexToRgba(slot.color, 0.05));

      ctx.fillStyle = grad;
      roundRect(ctx, sx, sy, sw, sh, 7);
      ctx.fill();

      ctx.strokeStyle = hexToRgba(slot.color, 0.7 + slot.flash * 0.3);
      ctx.lineWidth = overdriveActive || slot.kind === 'rebound' || slot.multiplier >= 5 ? 2.2 : 1.5;
      ctx.shadowColor = slot.color;
      ctx.shadowBlur = slot.flash > 0.1 || overdriveActive ? 16 : 8;
      roundRect(ctx, sx, sy, sw, sh, 7);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.fillStyle = slot.flash > 0.2 ? '#ffffff' : slot.color;
      ctx.font =
        slot.kind === 'rebound'
          ? '800 11px "Orbitron", "JetBrains Mono", monospace'
          : slot.multiplier >= 10
            ? '900 15px "Orbitron", "JetBrains Mono", monospace'
            : '900 16px "Orbitron", "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(slot.label, sx + sw / 2, sy + sh / 2 + (slot.kind === 'rebound' ? 5 : 0));

      if (slot.kind === 'rebound') {
        const bob = Math.sin(time * 7) * 2.5;
        const cx = sx + sw / 2;
        const cy = sy + 16 + bob;
        ctx.strokeStyle = slot.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - 7, cy + 4);
        ctx.lineTo(cx, cy - 3);
        ctx.lineTo(cx + 7, cy + 4);
        ctx.stroke();
      }

      ctx.restore();
    }

    for (let i = 1; i < slots.length; i++) {
      const px = slots[i].x;
      const py = SLOT_TOP + 2;
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = overdriveActive ? COLORS.gold : theme.primary;
      ctx.lineWidth = 2;
      ctx.shadowColor = overdriveActive ? COLORS.gold : theme.primary;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(px, py, DIVIDER_PIN_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBallTrails(ctx: CanvasRenderingContext2D, balls: Ball[], theme: ThemeDef): void {
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b.alive || b.trail.length < 2) continue;

      const color = b.isSupernova
        ? COLORS.gold
        : b.isHeavy
          ? COLORS.orange
          : b.color === theme.ball
            ? theme.trail
            : b.color;
      for (let t = 1; t < b.trail.length; t++) {
        const prev = b.trail[t - 1];
        const curr = b.trail[t];
        const ratio = t / b.trail.length;
        ctx.strokeStyle = hexToRgba(color, ratio * (b.isSupernova ? 0.72 : 0.48));
        ctx.lineWidth = b.radius * 1.55 * ratio;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
      }
    }
  }

  private drawBalls(ctx: CanvasRenderingContext2D, balls: Ball[], time: number): void {
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b.alive) continue;

      ctx.save();
      ctx.translate(b.x, b.y);

      if (b.isSupernova) {
        const pulse = 1 + Math.sin(time * 18) * 0.12;
        const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, b.radius * 2.4 * pulse);
        glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
        glow.addColorStop(0.45, 'rgba(255, 215, 0, 0.85)');
        glow.addColorStop(1, 'rgba(255, 107, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 2.4 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 1.15, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.65, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.isHeavy) {
        ctx.fillStyle = COLORS.orange;
        ctx.shadowColor = COLORS.orange;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = COLORS.yellow;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.62, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.32, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = b.color;
        ctx.shadowColor = b.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(0, 0, b.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }
  }

  private drawLasers(ctx: CanvasRenderingContext2D, effects: EffectsEngine): void {
    for (let i = 0; i < effects.lasers.length; i++) {
      const l = effects.lasers[i];
      const alpha = Math.max(0, l.life / l.maxLife);

      ctx.strokeStyle = hexToRgba(l.color, alpha * 0.78);
      ctx.lineWidth = l.width * (0.6 + alpha * 1.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.95);
      ctx.lineWidth = Math.max(1.5, l.width * 0.34 * alpha);
      ctx.beginPath();
      ctx.moveTo(l.x1, l.y1);
      ctx.lineTo(l.x2, l.y2);
      ctx.stroke();
    }
  }

  private drawLightning(ctx: CanvasRenderingContext2D, effects: EffectsEngine): void {
    for (let i = 0; i < effects.lightning.length; i++) {
      const bolt = effects.lightning[i];
      if (bolt.points.length < 2) continue;
      const alpha = Math.max(0, bolt.life / bolt.maxLife);

      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      ctx.strokeStyle = hexToRgba(bolt.color, alpha * 0.85);
      ctx.lineWidth = bolt.width * 2.1;
      ctx.beginPath();
      ctx.moveTo(bolt.points[0].x, bolt.points[0].y);
      for (let k = 1; k < bolt.points.length; k++) {
        ctx.lineTo(bolt.points[k].x, bolt.points[k].y);
      }
      ctx.stroke();

      ctx.strokeStyle = hexToRgba('#ffffff', alpha);
      ctx.lineWidth = bolt.width * 0.65;
      ctx.stroke();
    }
  }

  private drawPegPops(ctx: CanvasRenderingContext2D, effects: EffectsEngine): void {
    for (let i = 0; i < effects.pegPops.length; i++) {
      const pop = effects.pegPops[i];
      const progress = 1 - pop.life / pop.maxLife;
      const scale =
        progress < 0.35
          ? 0.8 + (progress / 0.35) * 0.65
          : 1.45 - ((progress - 0.35) / 0.65) * 0.55;
      const alpha = Math.max(0, 1 - progress);
      const r = pop.radius * scale;

      ctx.strokeStyle = hexToRgba(pop.color, alpha * 0.9);
      ctx.lineWidth = 2.6 * alpha;
      ctx.beginPath();
      ctx.arc(pop.x, pop.y, r, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = hexToRgba('#ffffff', alpha * 0.45);
      ctx.beginPath();
      ctx.arc(pop.x, pop.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawShockwaves(ctx: CanvasRenderingContext2D, effects: EffectsEngine): void {
    for (let i = 0; i < effects.shockwaves.length; i++) {
      const sw = effects.shockwaves[i];
      const alpha = Math.max(0, sw.life / sw.maxLife);
      ctx.strokeStyle = hexToRgba(sw.color, alpha * 0.85);
      ctx.lineWidth = sw.lineWidth * alpha;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  private drawFlyingShards(ctx: CanvasRenderingContext2D, effects: EffectsEngine): void {
    for (let i = 0; i < effects.flyingShards.length; i++) {
      const sh = effects.flyingShards[i];
      if (sh.delay > 0) continue;
      const s = 7;

      ctx.fillStyle = 'rgba(0, 245, 255, 0.92)';
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y - s);
      ctx.lineTo(sh.x + s * 0.72, sh.y);
      ctx.lineTo(sh.x, sh.y + s);
      ctx.lineTo(sh.x - s * 0.72, sh.y);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sh.x, sh.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawThumbControls(
    ctx: CanvasRenderingContext2D,
    isCancelled: boolean,
    thumbMode: boolean,
    thumbPointer: Vec2 | null,
    time: number,
    theme: ThemeDef
  ): void {
    ctx.save();

    const pulse = 0.72 + 0.28 * Math.sin(time * 12);

    // Compact cancel indicator pill positioned cleanly in the lane ABOVE the collector slots (y=692)
    // so it NEVER covers the x5 / REBOTE slot labels!
    const pillW = isCancelled ? 236 : 212;
    const pillH = 19;
    const pillX = BOARD_W * 0.5 - pillW * 0.5;
    const pillY = SLOT_TOP - pillH - 6;

    ctx.fillStyle = isCancelled
      ? 'rgba(255, 30, 77, 0.88)'
      : 'rgba(12, 8, 18, 0.86)';
    ctx.strokeStyle = hexToRgba(COLORS.red, isCancelled ? 0.98 * pulse : 0.55);
    ctx.lineWidth = isCancelled ? 1.8 : 1.1;
    roundRect(ctx, pillX, pillY, pillW, pillH, 9.5);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 8.5px "Orbitron", "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isCancelled ? '#ffffff' : 'rgba(255, 110, 140, 0.9)';
    ctx.fillText(
      isCancelled ? '✕  SUELTA PARA CANCELAR  ✕' : '↓ BORDE INFERIOR PARA CANCELAR',
      BOARD_W * 0.5,
      pillY + pillH * 0.5 + 0.5
    );

    // Subtle bottom-most edge lip (below slots, y=792..800) marking the actual thumb-cancel edge
    ctx.fillStyle = hexToRgba(COLORS.red, isCancelled ? 0.85 * pulse : 0.3);
    ctx.fillRect(PLAY_LEFT + 6, SLOT_BOTTOM + 4, PLAY_RIGHT - PLAY_LEFT - 12, isCancelled ? 5 : 3);

    if (thumbMode && thumbPointer && !isCancelled) {
      const tx = Math.max(PLAY_LEFT + 18, Math.min(PLAY_RIGHT - 18, thumbPointer.x));
      const ty = Math.min(pillY - 18, thumbPointer.y);

      ctx.strokeStyle = hexToRgba(theme.primary, 0.35);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(PLAY_LEFT + 28, ty);
      ctx.lineTo(PLAY_RIGHT - 28, ty);
      ctx.stroke();

      ctx.fillStyle = hexToRgba(theme.primary, 0.22);
      ctx.strokeStyle = hexToRgba(theme.primary, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(tx, ty, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, effects: EffectsEngine): void {
    for (let i = 0; i < effects.particles.length; i++) {
      const p = effects.particles[i];
      ctx.fillStyle = hexToRgba(p.color, p.alpha);
      if (p.shape === 'circle') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.alpha, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'diamond') {
        const s = p.size * 1.2 * p.alpha;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - s);
        ctx.lineTo(p.x + s, p.y);
        ctx.lineTo(p.x, p.y + s);
        ctx.lineTo(p.x - s, p.y);
        ctx.closePath();
        ctx.fill();
      } else {
        const angle = Math.atan2(p.vy, p.vx);
        const len = p.size * 2.8 * p.alpha;
        ctx.strokeStyle = hexToRgba(p.color, p.alpha);
        ctx.lineWidth = Math.max(1.2, p.size * 0.7 * p.alpha);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - Math.cos(angle) * len, p.y - Math.sin(angle) * len);
        ctx.stroke();
      }
    }
  }

  private drawLiveTurnCounter(
    ctx: CanvasRenderingContext2D,
    liveCharge: number,
    turnCombo: number,
    overdriveActive: boolean,
    theme: ThemeDef
  ): void {
    ctx.save();
    ctx.textBaseline = 'middle';

    const col = overdriveActive
      ? COLORS.gold
      : liveCharge >= 10000
        ? COLORS.gold
        : liveCharge >= 1500
          ? COLORS.magenta
          : liveCharge >= 250
            ? theme.highlight
            : theme.primary;

    // Left wing gauge: real-time live CARGA (ticks up on every single bounce!)
    ctx.textAlign = 'center';
    ctx.font = '700 8px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(206, 220, 250, 0.6)';
    ctx.fillText('CARGA', 72, 138);

    ctx.font = '900 15px "Orbitron", "JetBrains Mono", monospace';
    ctx.fillStyle = hexToRgba(col, 0.96);
    ctx.shadowColor = col;
    ctx.shadowBlur = 10;
    ctx.fillText(formatNumber(liveCharge), 72, 156);

    // Right wing gauge: live combo multiplier
    if (turnCombo >= 3) {
      ctx.shadowBlur = 0;
      ctx.font = '700 8px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(206, 220, 250, 0.6)';
      ctx.fillText('COMBO', BOARD_W - 72, 138);

      ctx.font = '900 15px "Orbitron", "JetBrains Mono", monospace';
      const comboCol = overdriveActive || turnCombo >= 20 ? COLORS.gold : theme.primary;
      ctx.fillStyle = comboCol;
      ctx.shadowColor = comboCol;
      ctx.shadowBlur = 10;
      ctx.fillText(`${turnCombo}x`, BOARD_W - 72, 156);
    }
    ctx.restore();
  }

  private drawFloatingNumbers(ctx: CanvasRenderingContext2D, effects: EffectsEngine): void {
    for (let i = 0; i < effects.numbers.length; i++) {
      const fn = effects.numbers[i];
      const progress = 1 - fn.life / fn.maxLife;
      const pop = progress < 0.14 ? 0.65 + (progress / 0.14) * 0.55 : 1.0;
      const stackBump = 1 + fn.popBump * 0.28;
      const alpha = progress > 0.68 ? Math.max(0, 1 - (progress - 0.68) / 0.32) : 1;

      ctx.save();
      ctx.translate(fn.x, fn.y);
      ctx.scale(fn.scale * pop * stackBump, fn.scale * pop * stackBump);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const fontSize = fn.isCrit ? 19 : 15;
      ctx.font = `900 ${fontSize}px "Orbitron", "JetBrains Mono", monospace`;

      ctx.lineWidth = 4;
      ctx.strokeStyle = hexToRgba('#07070d', alpha * 0.92);
      ctx.strokeText(fn.text, 0, 0);

      ctx.fillStyle = hexToRgba(fn.color, alpha);
      ctx.shadowColor = fn.color;
      ctx.shadowBlur = fn.isCrit || fn.popBump > 0.1 ? 14 : 6;
      ctx.fillText(fn.text, 0, 0);

      if (fn.subtext) {
        ctx.shadowBlur = 0;
        ctx.font = '700 8px "JetBrains Mono", monospace';
        ctx.fillStyle = hexToRgba('#ffffff', alpha * 0.85);
        ctx.fillText(fn.subtext, 0, 13);
      }

      ctx.restore();
    }
  }
}

function drawPolygon(ctx: CanvasRenderingContext2D, sides: number, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(255,255,255,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}
