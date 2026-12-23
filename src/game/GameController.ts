import { haptics } from '../audio/Haptics';
import { synthAudio } from '../audio/SynthAudio';
import {
  createBossForWave,
  createSlotsForWave,
  generatePegBoard,
} from './BoardGenerator';
import {
  AIM_CANCEL_Y,
  BALL_RADIUS,
  BOARD_H,
  BOARD_W,
  COLORS,
  FIXED_DT,
  LAUNCHER_X,
  LAUNCHER_Y,
  LAUNCH_SPEED,
  MAX_AIM_ANGLE,
  MAX_BALLS,
  MAX_REBOUNDS_PER_BALL,
  MIN_AIM_ANGLE,
  SLOT_TOP,
  SUPERNOVA_RADIUS,
  THUMB_ZONE_Y,
  TITAN_RADIUS,
  clamp,
  getDamageStyle,
} from './constants';
import { EffectsEngine } from './EffectsEngine';
import { PhysicsEngine } from './PhysicsEngine';
import { RELIC_BY_ID, rollRelicDraft } from './Relics';
import { Renderer } from './Renderer';
import {
  buyUpgrade,
  calculateShardsEarned,
  loadSave,
  persistSave,
} from './Storage';
import type {
  Ball,
  BossState,
  CollectorSlot,
  GamePhase,
  HudSnapshot,
  Peg,
  PersistentSave,
  RelicDef,
  RelicId,
  RunSummary,
  UpgradeId,
  Vec2,
} from './types';

export type HudListener = (snapshot: HudSnapshot) => void;

let nextBallId = 1;

export class GameController {
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private rafId = 0;
  private lastTimestamp = 0;
  private accumulator = 0;
  private time = 0;
  private hudSyncTimer = 0;

  private physics = new PhysicsEngine();
  private effects = new EffectsEngine();
  private renderer = new Renderer();

  private listeners = new Set<HudListener>();

  // Game State
  private phase: GamePhase = 'TITLE';
  private save: PersistentSave = loadSave();
  private wave = 1;
  private hp = 3;
  private maxHp = 3;
  private tempShield = 0;

  private boss: BossState = createBossForWave(1);
  private pegs: Peg[] = [];
  private slots: CollectorSlot[] = [];
  private balls: Ball[] = [];

  private ownedRelics = new Map<RelicId, number>();
  private relicDraft: RelicDef[] = [];

  // Turn & Launch State
  private aimAngle = Math.PI * 0.5;
  private isDragging = false;
  private isAimCancelled = false;
  private thumbMode = false;
  private thumbPointer: Vec2 | null = null;
  private activePointerId: number | null = null;
  private launcherRecoil = 0;

  private launchQueue = 0;
  private launchedThisTurn = 0;
  private launchCooldown = 0;

  private turnCombo = 0;
  private turnDamage = 0;
  private bestTurnDamageRun = 0;
  private totalDamageRun = 0;
  private energyPenalty = 0;

  private speedMultiplier: 1 | 2 | 3 = 1;
  private waveClearDelay = 0;
  private runSummary: RunSummary | null = null;
  private bannerText: string | null = null;
  private bannerColor: string = COLORS.cyan;
  private bannerTimer = 0;

  constructor() {
    this.setupPreviewBoard();
  }

  public attach(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.resizeCanvas();

    const onResize = () => this.resizeCanvas();
    const onPointerDown = (e: PointerEvent) => this.handlePointerDown(e);
    const onPointerMove = (e: PointerEvent) => this.handlePointerMove(e);
    const onPointerUp = (e: PointerEvent) => this.handlePointerUp(e);
    const onPointerCancel = (e: PointerEvent) => this.handlePointerCancel(e);
    const onTouchBlock = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault();
    };

    window.addEventListener('resize', onResize);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('touchstart', onTouchBlock, { passive: false });
    canvas.addEventListener('touchmove', onTouchBlock, { passive: false });

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
    this.emitHud();

    return () => {
      cancelAnimationFrame(this.rafId);
      window.removeEventListener('resize', onResize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('touchstart', onTouchBlock);
      canvas.removeEventListener('touchmove', onTouchBlock);
      this.canvas = null;
      this.ctx = null;
    };
  }

  public subscribe(listener: HudListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public resizeCanvas(): void {
    if (!this.canvas || !this.ctx) return;
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetW = Math.round(rect.width * dpr);
    const targetH = Math.round(rect.height * dpr);

    if (this.canvas.width !== targetW || this.canvas.height !== targetH) {
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }

    this.ctx.setTransform(
      targetW / BOARD_W,
      0,
      0,
      targetH / BOARD_H,
      0,
      0
    );
  }

  // --- Public UI Actions ---

  public startNewRun(): void {
    synthAudio.unlock();
    synthAudio.playUiClick(true);

    this.ownedRelics.clear();
    this.relicDraft = [];
    this.runSummary = null;
    this.wave = 1;
    this.maxHp = 3 + this.save.upgrades.maxHp;
    this.hp = this.maxHp;
    this.tempShield = 0;
    this.turnCombo = 0;
    this.turnDamage = 0;
    this.bestTurnDamageRun = 0;
    this.totalDamageRun = 0;
    this.energyPenalty = 0;
    this.speedMultiplier = 1;
    this.balls = [];
    this.launchQueue = 0;
    this.effects.clear();

    this.setupWave(1);
    this.phase = 'AIMING';
    this.showBanner('OLEADA 1 · APUNTA Y SUELTA', COLORS.cyan, 1.6);
    this.emitHud();
  }

  public returnToTitle(): void {
    synthAudio.playUiClick(false);
    this.phase = 'TITLE';
    this.balls = [];
    this.launchQueue = 0;
    this.setupPreviewBoard();
    this.emitHud();
  }

  public cycleSpeed(): void {
    synthAudio.unlock();
    synthAudio.playUiClick(false);
    this.speedMultiplier = this.speedMultiplier === 1 ? 2 : this.speedMultiplier === 2 ? 3 : 1;
    this.emitHud();
  }

  public toggleMute(): void {
    synthAudio.toggleMute();
    this.emitHud();
  }

  public purchaseUpgrade(id: UpgradeId): boolean {
    synthAudio.unlock();
    const { nextSave, bought } = buyUpgrade(this.save, id);
    if (bought) {
      this.save = nextSave;
      synthAudio.playWaveClear();
      this.emitHud();
    } else {
      synthAudio.playUiClick(false);
    }
    return bought;
  }

  public selectRelic(id: RelicId): void {
    if (this.phase !== 'RELIC_PICK') return;
    synthAudio.unlock();
    synthAudio.playUiClick(true);

    const prev = this.ownedRelics.get(id) ?? 0;
    this.ownedRelics.set(id, prev + 1);

    const def = RELIC_BY_ID[id];
    if (id === 'boss_aegis') {
      this.tempShield += 1;
    }

    this.wave += 1;
    this.setupWave(this.wave);
    this.phase = 'AIMING';
    this.showBanner(`OLEADA ${this.wave} · ${def.name}`, def.accent, 1.8);
    this.emitHud();
  }

  // --- Setup Helpers ---

  private setupPreviewBoard(): void {
    this.boss = createBossForWave(1);
    this.slots = createSlotsForWave(1, 0);
    this.pegs = generatePegBoard(1, this.save.upgrades.specialChance * 0.07);
    for (const p of this.pegs) {
      p.spawnAnim = 1;
    }
  }

  private setupWave(wave: number): void {
    this.boss = createBossForWave(wave);
    this.slots = createSlotsForWave(wave, this.getRelicCount('boosted_x2'));
    this.pegs = generatePegBoard(wave, this.save.upgrades.specialChance * 0.07);
    this.balls = [];
    this.launchQueue = 0;
    this.turnCombo = 0;
    this.turnDamage = 0;
    this.energyPenalty = 0;
    this.aimAngle = Math.PI * 0.5;
  }

  private getRelicCount(id: RelicId): number {
    return this.ownedRelics.get(id) ?? 0;
  }

  private getBallsPerTurn(): number {
    return 3 + this.save.upgrades.baseBalls + this.getRelicCount('extra_balls') * 2;
  }

  private getBaseBallDamage(): number {
    const upgradeMult = 1 + this.save.upgrades.baseDamage * 0.2;
    const penaltyMult = Math.max(0.55, 1 - this.energyPenalty);
    return Math.round(14 * upgradeMult * penaltyMult);
  }

  private getMagnetStrength(): number {
    const stacks = this.getRelicCount('center_magnet');
    return stacks > 0 ? 1.15 + (stacks - 1) * 0.65 : 0;
  }

  private getGhostChance(): number {
    const stacks = this.getRelicCount('ghost_orbs');
    return stacks > 0 ? Math.min(0.65, 0.25 + (stacks - 1) * 0.14) : 0;
  }

  private getGlobalTurnMultiplier(): number {
    const resStacks = this.getRelicCount('pentatonic_resonance');
    const resonanceBonus = resStacks > 0 ? Math.floor(this.turnCombo / 10) * 0.25 * resStacks : 0;
    return 1 + resonanceBonus;
  }

  private showBanner(text: string, color: string, duration = 1.5): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
  }

  // --- Pointer Aim & One-Thumb Controls ---

  private getBoardCoords(e: PointerEvent): { x: number; y: number } {
    if (!this.canvas) return { x: BOARD_W / 2, y: BOARD_H / 2 };
    const rect = this.canvas.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * BOARD_W;
    const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * BOARD_H;
    return { x, y };
  }

  private updateAimFromPoint(x: number, y: number): void {
    // Check extreme bottom-edge cancel zone
    const nowCancelled = y >= AIM_CANCEL_Y;
    if (nowCancelled !== this.isAimCancelled) {
      this.isAimCancelled = nowCancelled;
      haptics.pulseTick();
    }

    this.thumbPointer = { x, y };

    // Ergonomic lower-half thumb aiming: sweep full [-70°, +70°] horizontally without occluding cannon or trajectory
    if (this.thumbMode) {
      const nx = clamp((x - BOARD_W * 0.5) / (BOARD_W * 0.4), -1, 1);
      const curved = Math.sign(nx) * Math.pow(Math.abs(nx), 1.12);
      const halfSpan = (MAX_AIM_ANGLE - MIN_AIM_ANGLE) * 0.5;
      this.aimAngle = clamp(Math.PI * 0.5 - curved * halfSpan, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
      return;
    }

    // Direct upper-half aiming (great for mouse precision or direct taps)
    const dx = x - LAUNCHER_X;
    let dy = y - LAUNCHER_Y;
    if (dy < 26) {
      dy = 26;
    }
    const rawAngle = Math.atan2(dy, dx);
    this.aimAngle = clamp(rawAngle, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
  }

  private handlePointerDown(e: PointerEvent): void {
    synthAudio.unlock();
    if (this.phase !== 'AIMING') return;
    if (this.activePointerId !== null) return;

    const pt = this.getBoardCoords(e);
    this.activePointerId = e.pointerId;
    this.isDragging = true;
    this.isAimCancelled = false;
    this.thumbMode = pt.y >= THUMB_ZONE_Y;

    try {
      this.canvas?.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture unavailable
    }

    this.updateAimFromPoint(pt.x, pt.y);
  }

  private handlePointerMove(e: PointerEvent): void {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    if (this.phase !== 'AIMING') return;

    const pt = this.getBoardCoords(e);
    this.updateAimFromPoint(pt.x, pt.y);
  }

  private handlePointerCancel(e: PointerEvent): void {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    this.isDragging = false;
    this.isAimCancelled = false;
    this.thumbMode = false;
    this.thumbPointer = null;
    this.activePointerId = null;
  }

  private handlePointerUp(e: PointerEvent): void {
    if (!this.isDragging || e.pointerId !== this.activePointerId) return;

    const pt = this.getBoardCoords(e);
    this.updateAimFromPoint(pt.x, pt.y);
    const cancelled = this.isAimCancelled;

    this.isDragging = false;
    this.isAimCancelled = false;
    this.thumbMode = false;
    this.thumbPointer = null;
    this.activePointerId = null;

    if (this.phase !== 'AIMING') return;
    if (cancelled) {
      synthAudio.playUiClick(false);
      return;
    }

    this.fireTurnVolley();
  }

  private fireTurnVolley(): void {
    this.phase = 'DROPPING';
    this.turnCombo = 0;
    this.turnDamage = 0;
    this.launchQueue = this.getBallsPerTurn();
    this.launchedThisTurn = 0;
    this.launchCooldown = 0;
    this.emitHud();
  }

  // --- Main Loop ---

  private loop(timestamp: number): void {
    const rawDt = Math.min(0.05, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;
    this.time += rawDt;

    // Hitstop micro-freeze (25ms tactile punch on crits & mega bombs)
    if (this.effects.hitstopTimer > 0) {
      this.effects.hitstopTimer = Math.max(0, this.effects.hitstopTimer - rawDt);
      this.renderFrame();
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
      return;
    }

    // Banner decay
    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.emitHud();
      }
    }

    // Visual animations (boss idle rotation, peg spring recoil, slot bounce decay)
    this.updateVisualAnimations(rawDt);

    // Fixed-step physics (multiplied cleanly by 1x / 2x / 3x during DROPPING!)
    const simMult = this.phase === 'DROPPING' ? this.speedMultiplier : 1;
    this.accumulator += rawDt * simMult;
    const maxSteps = 6 * simMult;
    let steps = 0;

    while (this.accumulator >= FIXED_DT && steps < maxSteps) {
      this.fixedUpdate(FIXED_DT);
      this.accumulator -= FIXED_DT;
      steps++;
    }
    if (this.accumulator > FIXED_DT * 4) {
      this.accumulator = 0;
    }

    this.effects.update(rawDt);
    this.renderFrame();

    // Throttled HUD updates during action for buttery 60 FPS
    this.hudSyncTimer += rawDt;
    if (this.hudSyncTimer >= 0.06) {
      this.hudSyncTimer = 0;
      this.emitHud();
    }

    this.rafId = requestAnimationFrame((ts) => this.loop(ts));
  }

  private updateVisualAnimations(dt: number): void {
    this.boss.rotation += dt * (this.boss.turnsToAttack <= 1 ? 1.15 : 0.45);
    if (this.boss.hitFlash > 0) this.boss.hitFlash = Math.max(0, this.boss.hitFlash - dt * 5.5);
    if (this.boss.scaleKick > 0) this.boss.scaleKick = Math.max(0, this.boss.scaleKick - dt * 6.5);
    if (this.launcherRecoil > 0) this.launcherRecoil = Math.max(0, this.launcherRecoil - dt * 7);

    // Damped harmonic spring (k=420, damping=14) drives crisp 1.0 -> 0.78 -> 1.45 -> 1.0 elastic bounce
    const springK = 420;
    const springDamp = 14;
    for (let i = 0; i < this.pegs.length; i++) {
      const p = this.pegs[i];
      if (!p.alive) continue;
      if (p.spawnAnim < 1) p.spawnAnim = Math.min(1, p.spawnAnim + dt * 4.2);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 5.2);
      if (p.scaleKick > 0) p.scaleKick = Math.max(0, p.scaleKick - dt * 6.5);

      if (Math.abs(p.springScale - 1) > 0.002 || Math.abs(p.springVel) > 0.01) {
        const accel = (1 - p.springScale) * springK - p.springVel * springDamp;
        p.springVel += accel * dt;
        p.springScale = clamp(p.springScale + p.springVel * dt, 0.65, 1.52);
      } else {
        p.springScale = 1;
        p.springVel = 0;
      }
    }

    for (let i = 0; i < this.slots.length; i++) {
      const s = this.slots[i];
      if (s.flash > 0) s.flash = Math.max(0, s.flash - dt * 3.8);
      if (s.compress > 0) s.compress = Math.max(0, s.compress - dt * 5.5);
    }

    if (this.phase === 'WAVE_CLEAR') {
      this.waveClearDelay -= dt;
      if (this.waveClearDelay <= 0) {
        this.relicDraft = rollRelicDraft(this.ownedRelics, this.wave);
        this.phase = 'RELIC_PICK';
        this.emitHud();
      }
    }
  }

  private fixedUpdate(dt: number): void {
    if (this.phase !== 'DROPPING') return;

    // Drain launch queue sequentially
    if (this.launchQueue > 0) {
      this.launchCooldown -= dt;
      if (this.launchCooldown <= 0) {
        this.spawnLaunchedBall();
        this.launchQueue--;
        this.launchedThisTurn++;
        this.launchCooldown = 0.078;
      }
    }

    // Supernova Catalyst passive plasma arcs
    const hasCatalyst = this.getRelicCount('supernova_catalyst') > 0;
    if (hasCatalyst) {
      for (let i = 0; i < this.balls.length; i++) {
        const b = this.balls[i];
        if (!b.alive) continue;
        if (b.isSupernova || b.damage * b.multiplier >= 400) {
          b.plasmaTimer -= dt;
          if (b.plasmaTimer <= 0) {
            b.plasmaTimer = 0.24;
            this.triggerPlasmaArc(b);
          }
        }
      }
    }

    // Step 2D physics (4 sub-steps inside PhysicsEngine)
    this.physics.step(
      dt,
      this.balls,
      this.pegs,
      this.boss,
      this.slots,
      {
        magnetStrength: this.getMagnetStrength(),
        ghostChance: this.getGhostChance(),
      },
      {
        onPegHit: (ball, peg, ix, iy, isGhost) => this.handlePegHit(ball, peg, ix, iy, isGhost),
        onWallHit: (ball, wx, wy) => this.handleWallHit(ball, wx, wy),
        onBossDirectHit: (ball, bx, by) => this.handleBossDirectHit(ball, bx, by),
        onSlotEnter: (ball, slot) => this.handleSlotEnter(ball, slot),
        onWatchdogKick: (ball) => {
          this.effects.spawnBurst(ball.x, ball.y, COLORS.cyan, 6, 50, 130, 2.2);
        },
      }
    );

    // Compact dead balls
    for (let i = this.balls.length - 1; i >= 0; i--) {
      if (!this.balls[i].alive) {
        this.balls.splice(i, 1);
      }
    }

    // Check if boss was defeated mid-cascade!
    if (this.boss.hp <= 0) {
      this.handleBossDefeated();
      return;
    }

    // Check end of turn
    if (this.launchQueue <= 0 && this.balls.length === 0) {
      this.finishTurn();
    }
  }

  // --- Ball Spawning & 90-Ball Supernova Cap ---

  private spawnLaunchedBall(): void {
    const isHeavy = this.launchedThisTurn === 0 && this.getRelicCount('heavy_titan') > 0;
    const spread = (Math.random() - 0.5) * 0.025;
    const angle = this.aimAngle + spread;
    const speed = isHeavy ? LAUNCH_SPEED * 0.94 : LAUNCH_SPEED;

    const ball = this.createBall(
      LAUNCHER_X + Math.cos(angle) * 20,
      LAUNCHER_Y + Math.sin(angle) * 20,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      isHeavy
    );

    this.pushBallOrSupernova(ball);
    this.launcherRecoil = 1;
    synthAudio.playLaunch(this.launchedThisTurn);
    this.effects.spawnBurst(ball.x, ball.y, isHeavy ? COLORS.orange : COLORS.cyan, 5, 40, 120, 2.4);
  }

  private createBall(
    x: number,
    y: number,
    vx: number,
    vy: number,
    isHeavy = false
  ): Ball {
    const baseDmg = this.getBaseBallDamage() * (isHeavy ? 1.85 : 1);
    return {
      id: nextBallId++,
      x,
      y,
      vx,
      vy,
      radius: isHeavy ? TITAN_RADIUS : BALL_RADIUS,
      damage: baseDmg,
      multiplier: 1,
      critChance: 0.05,
      critBonus: 1.65,
      bounces: 0,
      reboundCount: 0,
      isSupernova: false,
      supernovaStacks: 0,
      isHeavy,
      isGhostCapable: this.getRelicCount('ghost_orbs') > 0,
      lowSpeedTimer: 0,
      lifeTime: 0,
      plasmaTimer: 0.2,
      color: isHeavy ? COLORS.orange : COLORS.cyan,
      trail: [],
      lastHitPegId: -1,
      lastHitCooldown: 0,
      alive: true,
    };
  }

  /**
   * Performance protection: Hard-caps simultaneous balls at MAX_BALLS (90).
   * Overflow spawns instantly fuse into a blazing golden Supernova Orb with multiplied charge!
   */
  private pushBallOrSupernova(newBall: Ball, sourceBall?: Ball): void {
    if (this.balls.length < MAX_BALLS) {
      this.balls.push(newBall);
      return;
    }

    // Fuse into source ball (or highest-charge active ball) -> ORBE SUPERNOVA!
    const host = sourceBall && sourceBall.alive ? sourceBall : this.balls[Math.floor(Math.random() * this.balls.length)];
    if (!host) return;

    const wasSupernova = host.isSupernova;
    host.isSupernova = true;
    host.supernovaStacks += 1;
    host.radius = Math.min(16, SUPERNOVA_RADIUS + Math.min(3.5, host.supernovaStacks * 0.45));
    host.damage += newBall.damage * 1.45;
    host.multiplier *= 1.28;
    host.critChance = Math.min(0.95, host.critChance + 0.12);
    host.color = COLORS.gold;

    if (!wasSupernova) {
      synthAudio.playSupernova();
      this.effects.spawnShockwave(host.x, host.y, 70, COLORS.gold, 3.5, 0.36);
      this.effects.spawnBurst(host.x, host.y, COLORS.gold, 16, 80, 260, 3.5);
      this.effects.spawnTextPop(host.x, host.y - 16, 'SUPERNOVA!', COLORS.gold, 1.15);
      this.effects.triggerHitstop(0.025);
      this.effects.addShake(6);
    } else {
      this.effects.spawnBurst(host.x, host.y, COLORS.gold, 6, 60, 160, 2.5);
    }
  }

  private cloneBall(source: Ball, spreadAngle = 0.36): void {
    const speed = Math.max(320, Math.hypot(source.vx, source.vy));
    const baseAngle = Math.atan2(source.vy, source.vx);

    const a1 = baseAngle - spreadAngle;
    const a2 = baseAngle + spreadAngle;

    source.vx = Math.cos(a1) * speed;
    source.vy = Math.sin(a1) * speed;

    const clone: Ball = {
      ...source,
      id: nextBallId++,
      x: source.x + Math.cos(a2) * 8,
      y: source.y + Math.sin(a2) * 8,
      vx: Math.cos(a2) * speed,
      vy: Math.sin(a2) * speed,
      isHeavy: false,
      radius: source.isSupernova ? source.radius : BALL_RADIUS,
      trail: [],
      lowSpeedTimer: 0,
      lastHitCooldown: 0.05,
    };

    this.pushBallOrSupernova(clone, source);
  }

  // --- Collision & Synergy Handlers ---

  private handleWallHit(ball: Ball, wx: number, wy: number): void {
    this.effects.spawnBurst(wx, wy, ball.color, 3, 40, 110, 2);
  }

  private handleBossDirectHit(ball: Ball, bx: number, by: number): void {
    // Ball catapulted by REBOTE slammed directly into the Boss Core!
    const rawDmg = ball.damage * ball.multiplier * this.getGlobalTurnMultiplier() * 1.4;
    this.applyDamageToBoss(rawDmg, bx, by, true, 'IMPACTO DIRECTO');
  }

  private handlePegHit(
    ball: Ball,
    peg: Peg,
    impactX: number,
    impactY: number,
    isGhostPass: boolean
  ): void {
    this.turnCombo++;
    this.effects.triggerComboPulse();
    ball.bounces++;

    // Stacking Crit relic
    const critRelic = this.getRelicCount('stacking_crit');
    if (critRelic > 0) {
      ball.critChance = Math.min(0.95, ball.critChance + 0.07 * critRelic);
      ball.critBonus += 0.18 * critRelic;
    }

    // Charge buildup per bounce
    const chargeGain = this.getBaseBallDamage() * (isGhostPass ? 1.3 : 1.0);
    ball.damage += chargeGain;
    ball.multiplier += 0.06;

    // Color evolution as ball gets supercharged
    if (!ball.isSupernova && !ball.isHeavy) {
      const potential = ball.damage * ball.multiplier;
      if (potential >= 1200) ball.color = COLORS.gold;
      else if (potential >= 350) ball.color = COLORS.magenta;
      else if (potential >= 120) ball.color = COLORS.yellow;
      else ball.color = COLORS.cyan;
    }

    // Peg elastic squash-rebound (1.0 -> 0.78 -> 1.45 -> 1.0) & hit flash
    peg.hitFlash = 1;
    peg.scaleKick = 1;
    peg.lit = true;
    peg.springScale = 0.78;
    peg.springVel = 14.5;

    // Crisp fading expanding light ring on every struck peg
    const ringColor = this.getPegAccentColor(peg);
    this.effects.spawnShockwave(peg.x, peg.y, peg.radius * 3.1, ringColor, 2.2, 0.28);

    // Pentatonic ascending audio ping!
    synthAudio.playPegHit(this.turnCombo - 1, ball.critChance > 0.45, ball.isSupernova);

    // Heavy Titan Sphere shockwave on every bounce
    if (ball.isHeavy) {
      this.effects.spawnShockwave(impactX, impactY, 56, COLORS.orange, 2.6, 0.24);
      this.effects.addShake(3.2);
      this.damageNearbyPegs(peg.x, peg.y, 58, ball, peg.id);
    }

    // Ghost pass visual
    if (isGhostPass) {
      this.effects.spawnBurst(impactX, impactY, COLORS.violet, 6, 50, 140, 2.4);
    }

    // Trigger peg type behavior
    this.triggerPegEffect(peg, ball, impactX, impactY, false);

    // Mitosis relic: every 5 bounces clones the ball!
    const mitosisStacks = this.getRelicCount('mitosis');
    if (mitosisStacks > 0 && ball.bounces % 5 === 0) {
      synthAudio.playDivider();
      for (let m = 0; m < mitosisStacks; m++) {
        this.cloneBall(ball, 0.34 + m * 0.14);
      }
      this.effects.spawnShockwave(ball.x, ball.y, 44, COLORS.green, 2.4, 0.24);
      this.effects.spawnTextPop(ball.x, ball.y - 12, 'MITOSIS!', COLORS.green, 0.9);
    }

    // Chain Lightning relic bonus proc on normal pegs
    const chainStacks = this.getRelicCount('chain_lightning');
    if (peg.type === 'normal' && chainStacks > 0 && Math.random() < 0.22) {
      this.triggerChainLightning(peg, ball, 1 + chainStacks);
    }
  }

  private getPegAccentColor(peg: Peg): string {
    switch (peg.type) {
      case 'bomb':
        return COLORS.orange;
      case 'divider':
        return COLORS.green;
      case 'electric':
        return COLORS.violet;
      case 'corrupted':
        return COLORS.red;
      default:
        return peg.lit ? COLORS.yellow : COLORS.cyan;
    }
  }

  private triggerPegEffect(
    peg: Peg,
    ball: Ball,
    x: number,
    y: number,
    fromChain: boolean
  ): void {
    if (!peg.alive) return;

    if (fromChain) {
      peg.hitFlash = 1;
      peg.lit = true;
      peg.springScale = 0.78;
      peg.springVel = 14.5;
      this.effects.triggerComboPulse();
      this.effects.spawnShockwave(peg.x, peg.y, peg.radius * 2.9, this.getPegAccentColor(peg), 2, 0.26);
    }

    peg.hp -= 1;
    const destroyed = peg.hp <= 0;
    if (destroyed) {
      peg.alive = false;
      this.effects.spawnPegPop(peg.x, peg.y, peg.radius, this.getPegAccentColor(peg));
    }

    switch (peg.type) {
      case 'normal': {
        this.effects.spawnBurst(x, y, peg.lit ? COLORS.yellow : COLORS.cyan, fromChain ? 5 : 8, 55, 185, 2.8);
        this.effects.pulseGrid(0.18, COLORS.cyan);
        break;
      }
      case 'bomb': {
        const doubleStacks = this.getRelicCount('double_bomb');
        const radius = 84 * (1 + doubleStacks * 0.35);
        const blastMult = 1 + doubleStacks * 0.85;

        synthAudio.playBomb(doubleStacks > 0);
        haptics.pulseShort();
        this.effects.spawnShockwave(peg.x, peg.y, radius, COLORS.orange, 4.5, 0.36);
        this.effects.spawnBurst(peg.x, peg.y, COLORS.orange, 22, 90, 320, 3.8);
        this.effects.spawnBurst(peg.x, peg.y, COLORS.yellow, 10, 60, 210, 2.8);
        this.effects.pulseGrid(0.65, COLORS.orange);
        this.effects.addShake(doubleStacks > 0 ? 11 : 7.5);
        this.effects.triggerHitstop(0.025);

        // Bomb gives big instant charge AND direct blast damage to boss!
        ball.damage += this.getBaseBallDamage() * 2.4 * blastMult;
        this.damageNearbyPegs(peg.x, peg.y, radius, ball, peg.id);

        const directBlast = this.getBaseBallDamage() * 3.2 * blastMult * this.getGlobalTurnMultiplier();
        this.applyDamageToBoss(directBlast, peg.x, peg.y, false, doubleStacks > 0 ? 'DOBLE BOMBA' : 'BOMBA');

        if (doubleStacks > 0) {
          this.effects.spawnShockwave(peg.x, peg.y, radius * 1.25, COLORS.yellow, 3, 0.48);
        }
        break;
      }
      case 'divider': {
        synthAudio.playDivider();
        this.effects.spawnShockwave(peg.x, peg.y, 52, COLORS.green, 3, 0.28);
        this.effects.spawnBurst(peg.x, peg.y, COLORS.green, 14, 70, 230, 3.1);
        this.effects.pulseGrid(0.32, COLORS.green);
        ball.damage += this.getBaseBallDamage() * 0.8;
        this.cloneBall(ball, 0.4);
        break;
      }
      case 'electric': {
        const extraArcs = this.getRelicCount('chain_lightning') * 2;
        this.triggerChainLightning(peg, ball, 3 + extraArcs);
        break;
      }
      case 'corrupted': {
        if (destroyed) {
          synthAudio.playCorruptPurify();
          this.effects.spawnShockwave(peg.x, peg.y, 58, COLORS.red, 3.2, 0.3);
          this.effects.spawnBurst(peg.x, peg.y, COLORS.red, 16, 80, 260, 3.2);
          ball.damage += this.getBaseBallDamage() * 1.6;

          const purifierStacks = this.getRelicCount('neon_purifier');
          if (purifierStacks > 0) {
            const purifyDmg =
              ball.damage * (1.8 + (purifierStacks - 1) * 0.9) * this.getGlobalTurnMultiplier();
            this.effects.spawnLaser(peg.x, peg.y, this.boss.x, this.boss.y, COLORS.red, 6.5);
            this.applyDamageToBoss(purifyDmg, this.boss.x, this.boss.y, true, 'PURIFICADO');
          } else {
            this.effects.spawnTextPop(peg.x, peg.y - 10, 'PURIFICADA', COLORS.cyan, 0.85);
          }
        } else {
          this.effects.spawnBurst(peg.x, peg.y, COLORS.red, 8, 60, 180, 2.6);
        }
        break;
      }
    }
  }

  private damageNearbyPegs(
    cx: number,
    cy: number,
    radius: number,
    ball: Ball,
    ignorePegId: number
  ): void {
    const rSq = radius * radius;
    for (let i = 0; i < this.pegs.length; i++) {
      const target = this.pegs[i];
      if (!target.alive || target.id === ignorePegId) continue;
      const dx = target.x - cx;
      const dy = target.y - cy;
      if (dx * dx + dy * dy <= rSq) {
        this.turnCombo++;
        ball.damage += this.getBaseBallDamage() * 0.85;
        this.triggerPegEffect(target, ball, target.x, target.y, true);
      }
    }
  }

  private triggerChainLightning(originPeg: Peg, ball: Ball, maxTargets: number): void {
    synthAudio.playElectric();
    haptics.pulseShort();
    this.effects.pulseGrid(0.42, COLORS.violet);
    this.effects.spawnBurst(originPeg.x, originPeg.y, COLORS.violet, 12, 70, 240, 2.8);

    const candidates = this.pegs
      .filter((p) => p.alive && p.id !== originPeg.id)
      .map((p) => ({
        peg: p,
        distSq: (p.x - originPeg.x) ** 2 + (p.y - originPeg.y) ** 2,
      }))
      .filter((item) => item.distSq <= 165 * 165)
      .sort((a, b) => a.distSq - b.distSq)
      .slice(0, maxTargets);

    let prevX = originPeg.x;
    let prevY = originPeg.y;
    for (const item of candidates) {
      const target = item.peg;
      if (!target.alive) continue;
      this.effects.spawnLightning(prevX, prevY, target.x, target.y, COLORS.violet);
      this.turnCombo++;
      ball.damage += this.getBaseBallDamage() * 1.2;
      ball.multiplier += 0.08;
      this.triggerPegEffect(target, ball, target.x, target.y, true);
      prevX = target.x;
      prevY = target.y;
    }
  }

  private triggerPlasmaArc(ball: Ball): void {
    let closest: Peg | null = null;
    let bestDistSq = 125 * 125;
    for (let i = 0; i < this.pegs.length; i++) {
      const p = this.pegs[i];
      if (!p.alive) continue;
      const dSq = (p.x - ball.x) ** 2 + (p.y - ball.y) ** 2;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        closest = p;
      }
    }
    if (closest) {
      this.effects.spawnLightning(ball.x, ball.y, closest.x, closest.y, COLORS.gold);
      synthAudio.playElectric();
      ball.damage += this.getBaseBallDamage();
      this.triggerPegEffect(closest, ball, closest.x, closest.y, true);
    }
  }

  // --- Collector Slots & Boss Laser Damage ---

  private handleSlotEnter(ball: Ball, slot: CollectorSlot): void {
    slot.flash = 1;
    slot.compress = 1;

    if (slot.kind === 'rebound' && ball.reboundCount < MAX_REBOUNDS_PER_BALL) {
      ball.reboundCount += 1;
      const turboStacks = this.getRelicCount('turbo_rebound');

      // Catapult back upward with weighted energy matching GRAVITY = 940!
      ball.y = SLOT_TOP - ball.radius - 2;
      ball.vy = -(865 + Math.random() * 85);
      ball.vx = clamp(ball.vx * 0.65 + (Math.random() - 0.5) * 260, -280, 280);
      ball.multiplier *= turboStacks > 0 ? 1.85 + (turboStacks - 1) * 0.5 : 1.35;
      ball.lowSpeedTimer = 0;

      synthAudio.playRebound();
      this.effects.spawnShockwave(ball.x, SLOT_TOP, 54, COLORS.green, 3, 0.28);
      this.effects.spawnBurst(ball.x, SLOT_TOP, COLORS.green, 14, 70, 240, 3);
      this.effects.spawnTextPop(ball.x, SLOT_TOP - 18, '¡REBOTE!', COLORS.green, 1.0);

      if (turboStacks > 0) {
        const turboDmg = ball.damage * ball.multiplier * 0.65 * this.getGlobalTurnMultiplier();
        this.effects.spawnLaser(ball.x, SLOT_TOP, this.boss.x, this.boss.y, COLORS.green, 5.5);
        this.applyDamageToBoss(turboDmg, this.boss.x, this.boss.y, false, 'TURBO');
      }
      return;
    }

    // Consume ball & fire immediate neon laser beam straight into the Boss Core!
    ball.alive = false;

    const slotMult = slot.kind === 'rebound' ? 3 : slot.multiplier;
    const catalystStacks = this.getRelicCount('supernova_catalyst');
    const catalystMult =
      catalystStacks > 0 && (ball.isSupernova || ball.damage * ball.multiplier >= 400)
        ? 1.8 + (catalystStacks - 1) * 0.65
        : 1;

    const isCrit = Math.random() < ball.critChance;
    const critMult = isCrit ? ball.critBonus : 1;

    const finalDamage = Math.max(
      1,
      Math.round(
        ball.damage *
          ball.multiplier *
          slotMult *
          this.getGlobalTurnMultiplier() *
          catalystMult *
          critMult
      )
    );

    const style = getDamageStyle(finalDamage);
    const beamWidth =
      finalDamage >= 10000 ? 12 : finalDamage >= 1500 ? 9 : finalDamage >= 250 ? 6.5 : 4.5;

    const originX = slot.x + slot.width * 0.5;
    this.effects.spawnLaser(originX, SLOT_TOP + 12, this.boss.x, this.boss.y, style.color, beamWidth);
    this.effects.spawnBurst(originX, SLOT_TOP + 10, slot.color, 10, 60, 200, 2.6);

    const sub = isCrit ? 'CRÍTICO' : slotMult >= 5 ? `x${slotMult} JACKPOT` : undefined;
    this.applyDamageToBoss(finalDamage, this.boss.x, this.boss.y, isCrit, sub);
  }

  private applyDamageToBoss(
    rawAmount: number,
    fxX: number,
    fxY: number,
    isCrit: boolean,
    subtext?: string
  ): void {
    const dmg = Math.max(1, Math.round(rawAmount));
    this.turnDamage += dmg;
    this.totalDamageRun += dmg;
    if (this.turnDamage > this.bestTurnDamageRun) {
      this.bestTurnDamageRun = this.turnDamage;
    }

    // Shield absorbs damage before HP
    let remaining = dmg;
    if (this.boss.shield > 0) {
      const absorbed = Math.min(this.boss.shield, remaining);
      this.boss.shield -= absorbed;
      remaining -= absorbed;
      if (this.boss.shield === 0) {
        haptics.pulseHeavy();
        this.effects.spawnShockwave(this.boss.x, this.boss.y, 95, COLORS.shield, 4, 0.4);
        this.effects.spawnTextPop(this.boss.x, this.boss.y + 44, '¡ESCUDO ROTO!', COLORS.shield, 1.05);
      }
    }
    if (remaining > 0) {
      this.boss.hp = Math.max(0, this.boss.hp - remaining);
    }

    const style = getDamageStyle(dmg);
    this.boss.hitFlash = 1;
    this.boss.scaleKick = Math.min(1.4, this.boss.scaleKick + (dmg >= 1500 || isCrit ? 1 : 0.55));

    synthAudio.playLaser(dmg, isCrit);
    this.effects.spawnDamageNumber(fxX, fxY - 12, dmg, isCrit, subtext);
    this.effects.spawnBurst(
      this.boss.x,
      this.boss.y,
      isCrit ? COLORS.gold : style.color,
      dmg >= 1500 || isCrit ? 18 : 10,
      90,
      300,
      dmg >= 1500 ? 3.8 : 2.8
    );
    this.effects.pulseGrid(dmg >= 1500 ? 0.75 : 0.35, style.color);

    if (dmg >= 1500 || isCrit) {
      this.effects.spawnShockwave(this.boss.x, this.boss.y, dmg >= 10000 ? 130 : 84, style.color, 3.6, 0.34);
      this.effects.addShake(dmg >= 10000 ? 14 : 7.5);
      this.effects.triggerHitstop(0.025);
    } else {
      this.effects.addShake(2.8);
    }
  }

  // --- Turn & Wave Lifecycle ---

  private handleBossDefeated(): void {
    this.balls = [];
    this.launchQueue = 0;
    this.phase = 'WAVE_CLEAR';
    this.waveClearDelay = 1.05;

    synthAudio.playWaveClear();
    haptics.pulseHeavy();
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 210, this.boss.accentColor, 5, 0.65);
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 150, COLORS.gold, 4, 0.5);
    this.effects.spawnBurst(this.boss.x, this.boss.y, this.boss.accentColor, 42, 100, 420, 4.4);
    this.effects.spawnBurst(this.boss.x, this.boss.y, COLORS.gold, 28, 80, 340, 3.8);
    this.effects.flashScreen(0.32, COLORS.white);
    this.effects.addShake(16);
    this.effects.triggerHitstop(0.035);

    // Boss Aegis relic heals + shields on boss kill
    const aegisStacks = this.getRelicCount('boss_aegis');
    if (aegisStacks > 0) {
      this.hp = Math.min(this.maxHp, this.hp + aegisStacks);
      this.tempShield += aegisStacks;
      this.effects.spawnTextPop(this.boss.x, this.boss.y + 42, `+${aegisStacks} ÉGIDA`, COLORS.shield, 1.05);
    }

    // Update live best records immediately
    if (this.wave > this.save.bestWave || this.bestTurnDamageRun > this.save.bestTurnDamage) {
      this.save = {
        ...this.save,
        bestWave: Math.max(this.save.bestWave, this.wave),
        bestTurnDamage: Math.max(this.save.bestTurnDamage, this.bestTurnDamageRun),
      };
      persistSave(this.save);
    }

    this.showBanner(`¡JEFE DESTRUIDO! · ELIGE RELIQUIA`, COLORS.gold, 1.4);
    this.emitHud();
  }

  private finishTurn(): void {
    // 1. Check surviving red corrupted pegs (drain energy for next turn!)
    const survivingCorrupted = this.pegs.filter((p) => p.alive && p.type === 'corrupted');
    if (survivingCorrupted.length > 0) {
      this.energyPenalty = Math.min(0.45, survivingCorrupted.length * 0.15);
      synthAudio.playCorruptDrain();
      for (const cp of survivingCorrupted) {
        this.effects.spawnLightning(cp.x, cp.y, LAUNCHER_X, LAUNCHER_Y, COLORS.red);
        this.effects.spawnBurst(cp.x, cp.y, COLORS.red, 8, 40, 120, 2.5);
      }
      this.effects.spawnTextPop(
        LAUNCHER_X,
        LAUNCHER_Y + 26,
        `-${Math.round(this.energyPenalty * 100)}% ENERGÍA`,
        COLORS.red,
        1.0
      );
    } else {
      this.energyPenalty = 0;
    }

    // 2. Boss attack countdown
    this.boss.turnsToAttack -= 1;
    if (this.boss.turnsToAttack <= 0) {
      this.executeBossAttack();
      if (this.hp <= 0) {
        this.triggerGameOver();
        return;
      }
      this.boss.turnsToAttack = this.boss.maxTurnsToAttack;
    }

    // 3. Replenish peg board smoothly if player cleared most of it
    const aliveCount = this.pegs.filter((p) => p.alive).length;
    if (aliveCount < 14) {
      this.pegs = generatePegBoard(
        this.wave + Math.floor(Math.random() * 2),
        this.save.upgrades.specialChance * 0.07
      );
      this.showBanner('TABLERO REGENERADO', COLORS.cyan, 1.1);
    }

    this.phase = 'AIMING';
    this.emitHud();
  }

  private executeBossAttack(): void {
    synthAudio.playBossAttack();
    this.effects.addShake(15);
    this.effects.flashScreen(0.36, COLORS.red);
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 260, COLORS.red, 5, 0.45);
    this.boss.scaleKick = 1.25;

    if (this.tempShield > 0) {
      this.tempShield -= 1;
      this.effects.spawnTextPop(BOARD_W * 0.5, 290, 'ESCUDO ABSORBIÓ IMPACTO', COLORS.shield, 1.1);
    } else {
      this.hp = Math.max(0, this.hp - this.boss.attackDamage);
      this.effects.spawnTextPop(BOARD_W * 0.5, 290, '-1 VIDA · ATAQUE DEL JEFE', COLORS.red, 1.15);
    }
  }

  private triggerGameOver(): void {
    this.phase = 'GAME_OVER';
    this.balls = [];
    this.launchQueue = 0;
    synthAudio.playGameOver();

    const shardsEarned = calculateShardsEarned(
      this.wave,
      this.bestTurnDamageRun,
      this.totalDamageRun
    );
    const isNewBestWave = this.wave > this.save.bestWave;
    const isNewBestDamage = this.bestTurnDamageRun > this.save.bestTurnDamage;

    this.save = {
      ...this.save,
      bestWave: Math.max(this.save.bestWave, this.wave),
      bestTurnDamage: Math.max(this.save.bestTurnDamage, this.bestTurnDamageRun),
      neonShards: this.save.neonShards + shardsEarned,
      totalRuns: this.save.totalRuns + 1,
    };
    persistSave(this.save);

    this.runSummary = {
      waveReached: this.wave,
      bestTurnDamage: this.bestTurnDamageRun,
      totalDamage: this.totalDamageRun,
      shardsEarned,
      isNewBestWave,
      isNewBestDamage,
    };

    this.emitHud();
  }

  // --- Rendering & HUD Snapshot ---

  private renderFrame(): void {
    if (!this.ctx) return;

    const trajectory =
      this.phase === 'AIMING'
        ? this.physics.predictTrajectory(
            LAUNCHER_X,
            LAUNCHER_Y,
            this.aimAngle,
            this.pegs,
            this.getMagnetStrength()
          )
        : null;

    this.renderer.render(this.ctx, {
      time: this.time,
      phase: this.phase,
      boss: this.boss,
      pegs: this.pegs,
      balls: this.balls,
      slots: this.slots,
      effects: this.effects,
      aimAngle: this.aimAngle,
      isAiming: this.isDragging,
      isAimCancelled: this.isAimCancelled,
      thumbMode: this.thumbMode,
      thumbPointer: this.thumbPointer,
      trajectory,
      launcherRecoil: this.launcherRecoil,
      ballsReady: this.phase === 'DROPPING' ? this.launchQueue : this.getBallsPerTurn(),
      turnCombo: this.turnCombo,
      turnDamage: this.turnDamage,
      energyPenalty: this.energyPenalty,
    });
  }

  public getSnapshot(): HudSnapshot {
    const relics: Array<{ def: RelicDef; count: number }> = [];
    this.ownedRelics.forEach((count, id) => {
      const def = RELIC_BY_ID[id];
      if (def) relics.push({ def, count });
    });

    return {
      phase: this.phase,
      wave: this.wave,
      hp: this.hp,
      maxHp: this.maxHp,
      tempShield: this.tempShield,
      ballsQueued: this.launchQueue,
      ballsActive: this.balls.length,
      ballsPerTurn: this.getBallsPerTurn(),
      turnDamage: this.turnDamage,
      turnCombo: this.turnCombo,
      turnMultiplier: this.getGlobalTurnMultiplier(),
      speedMultiplier: this.speedMultiplier,
      muted: synthAudio.isMuted(),
      boss: {
        name: this.boss.name,
        hp: this.boss.hp,
        maxHp: this.boss.maxHp,
        shield: this.boss.shield,
        maxShield: this.boss.maxShield,
        turnsToAttack: this.boss.turnsToAttack,
        maxTurnsToAttack: this.boss.maxTurnsToAttack,
        accentColor: this.boss.accentColor,
        patternLabel: this.boss.patternLabel,
      },
      relics,
      relicDraft: this.relicDraft,
      save: this.save,
      runSummary: this.runSummary,
      energyPenalty: this.energyPenalty,
      bannerText: this.bannerText,
      bannerColor: this.bannerColor,
    };
  }

  private emitHud(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}
