import { haptics } from '../audio/Haptics';
import { synthAudio } from '../audio/SynthAudio';
import {
  applyOverdriveToSlots,
  createBossForWave,
  createSlotsForWave,
  generateAbyssalPhase2Board,
  generatePegBoard,
  shiftSlotsRight,
} from './BoardGenerator';
import {
  AIM_CANCEL_Y,
  BALL_RADIUS,
  BOARD_H,
  BOARD_W,
  BOSS_X,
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
  selectOrUnlockTheme,
  unlockWaveThemes,
} from './Storage';
import { getThemeDef } from './Themes';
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
  ThemeId,
  UpgradeId,
  Vec2,
} from './types';

export type HudListener = (snapshot: HudSnapshot) => void;

interface PendingDetonation {
  pegId: number;
  delay: number;
  chainDepth: number;
  ballDamage: number;
  sourceX: number;
  sourceY: number;
}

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
  private relicFlashUntil = new Map<RelicId, number>();
  private relicDraft: RelicDef[] = [];
  private freeRerollsLeft = 1;
  private draftVersion = 0;

  // Attract Mode background demo timer on TITLE screen
  private attractSpawnTimer = 0.25;

  // Domino Chain Reaction Queue (60ms beat +20% per chain)
  private pendingDetonations: PendingDetonation[] = [];

  // Overdrive State (25 bounces -> 100%, lasts 1 full turn)
  private overdriveCharge = 0;
  private overdriveActive = false;
  private overdriveStartedDuringDrop = false;

  // Turn & Launch State
  private hasFiredFirstShot = false;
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
  private bestSingleHitRun = 0;
  private totalDamageRun = 0;
  private energyPenalty = 0;

  // Boss-specific turn trackers
  private vortexHadCorruptedThisTurn = false;
  private vortexPurgeTriggeredThisTurn = false;

  // In-run Shards counter
  private runShardsEarned = 0;
  private shardCounterPulse = 0;

  private speedMultiplier: 1 | 2 | 3 = 1;
  private waveClearDelay = 0;
  private runSummary: RunSummary | null = null;
  private bannerText: string | null = null;
  private bannerColor: string = COLORS.cyan;
  private bannerTimer = 0;
  private bannerFading = false;

  constructor() {
    this.effects.setShardArriveCallback(() => {
      this.shardCounterPulse = 1;
      synthAudio.playUiClick(true);
      this.emitHud();
    });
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
    this.relicFlashUntil.clear();
    this.relicDraft = [];
    this.pendingDetonations = [];
    this.runSummary = null;
    this.wave = 1;
    this.maxHp = 3 + this.save.upgrades.maxHp;
    this.hp = this.maxHp;
    this.tempShield = 0;
    this.turnCombo = 0;
    this.turnDamage = 0;
    this.bestTurnDamageRun = 0;
    this.bestSingleHitRun = 0;
    this.totalDamageRun = 0;
    this.energyPenalty = 0;
    this.hasFiredFirstShot = false;
    this.freeRerollsLeft = 1;
    this.draftVersion = 0;
    this.overdriveCharge = 0;
    this.overdriveActive = false;
    this.overdriveStartedDuringDrop = false;
    this.runShardsEarned = 0;
    this.shardCounterPulse = 0;
    this.speedMultiplier = 1;
    this.balls = [];
    this.launchQueue = 0;
    this.effects.clear();

    this.setupWave(1);
    this.phase = 'AIMING';
    this.showBanner('OLEADA 1 · HEXA-CENTINELA', getThemeDef(this.save.activeTheme).primary, 1.5);
    this.emitHud();
  }

  public returnToTitle(): void {
    synthAudio.playUiClick(false);
    this.phase = 'TITLE';
    this.balls = [];
    this.launchQueue = 0;
    this.pendingDetonations = [];
    this.overdriveActive = false;
    this.overdriveCharge = 0;
    this.attractSpawnTimer = 0.2;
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

  public chooseTheme(themeId: ThemeId): boolean {
    synthAudio.unlock();
    const { nextSave, changed, unlockedNow } = selectOrUnlockTheme(this.save, themeId);
    if (changed) {
      this.save = nextSave;
      const theme = getThemeDef(themeId);
      // Immediately re-tint existing attract/demo balls so live background previews the new palette!
      for (const b of this.balls) {
        if (!b.isSupernova && !b.isHeavy) {
          b.color = theme.ball;
        }
      }
      if (unlockedNow) {
        synthAudio.playWaveClear();
      } else {
        synthAudio.playUiClick(true);
      }
      this.emitHud();
    } else {
      synthAudio.playUiClick(false);
    }
    return changed;
  }

  public rerollRelicDraft(): boolean {
    if (this.phase !== 'RELIC_PICK') return false;
    synthAudio.unlock();

    const prevIds = this.relicDraft.map((r) => r.id);
    if (this.freeRerollsLeft > 0) {
      this.freeRerollsLeft -= 1;
    } else if (this.save.neonShards >= 10) {
      this.save = {
        ...this.save,
        neonShards: this.save.neonShards - 10,
      };
      persistSave(this.save);
    } else {
      synthAudio.playUiClick(false);
      return false;
    }

    this.relicDraft = rollRelicDraft(this.ownedRelics, this.wave, prevIds);
    this.draftVersion += 1;
    synthAudio.playDivider();
    haptics.pulseTick();
    this.emitHud();
    return true;
  }

  public selectRelic(id: RelicId): void {
    if (this.phase !== 'RELIC_PICK') return;
    synthAudio.unlock();
    synthAudio.playUiClick(true);

    const prev = this.ownedRelics.get(id) ?? 0;
    this.ownedRelics.set(id, prev + 1);
    this.pulseRelic(id);

    const def = RELIC_BY_ID[id];
    if (id === 'boss_aegis') {
      this.tempShield += 1;
    }

    this.wave += 1;

    // Auto-unlock wave milestone visual themes (Wave 5 Vapor, Wave 8 Matrix, Wave 12 Solar)
    const { nextSave, newlyUnlocked } = unlockWaveThemes(this.save, this.wave);
    this.save = nextSave;

    this.setupWave(this.wave);
    this.phase = 'AIMING';
    if (newlyUnlocked.length > 0) {
      const unlockedTheme = getThemeDef(newlyUnlocked[0]);
      this.showBanner(`★ TEMA DESBLOQUEADO: ${unlockedTheme.name}`, unlockedTheme.primary, 1.9);
    } else {
      this.showBanner(`OLEADA ${this.wave} · ${def.name}`, def.accent, 1.6);
    }
    this.emitHud();
  }

  // --- Setup Helpers ---

  private setupPreviewBoard(): void {
    this.boss = createBossForWave(1);
    this.slots = createSlotsForWave(1, 0, false);
    this.pegs = generatePegBoard(1, this.save.upgrades.specialChance * 0.07, this.boss.archetype);
    for (const p of this.pegs) {
      p.spawnAnim = 1;
    }
  }

  private setupWave(wave: number): void {
    this.boss = createBossForWave(wave);
    this.slots = createSlotsForWave(
      wave,
      this.getRelicCount('boosted_x2'),
      this.overdriveActive
    );
    this.pegs = generatePegBoard(
      wave,
      this.save.upgrades.specialChance * 0.07,
      this.boss.archetype
    );
    this.balls = [];
    this.launchQueue = 0;
    this.pendingDetonations = [];
    this.turnCombo = 0;
    this.turnDamage = 0;
    this.energyPenalty = 0;
    this.aimAngle = Math.PI * 0.5;
    this.boss.slotShiftTimer = 2.0;

    // Prisma Voltaico immediately electrifies 3 random normal pegs on entry
    if (this.boss.archetype === 'prism') {
      this.electrifyRandomPegs(3);
    }
  }

  private pulseRelic(id: RelicId): void {
    if (!this.ownedRelics.has(id)) return;
    this.relicFlashUntil.set(id, performance.now() + 420);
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

  private showBanner(text: string, color: string, duration = 1.6): void {
    this.bannerText = text;
    this.bannerColor = color;
    this.bannerTimer = duration;
    this.bannerFading = false;
  }

  private dismissBannerFast(): void {
    if (this.bannerText && !this.bannerFading) {
      this.bannerFading = true;
      this.bannerTimer = Math.min(this.bannerTimer, 0.15);
      this.emitHud();
    }
  }

  // --- Overdrive System ---

  private addOverdriveBounce(): void {
    if (this.overdriveActive) return;
    // 25 accumulated bounces = 100% Overdrive!
    this.overdriveCharge = Math.min(100, this.overdriveCharge + 4);
    if (this.overdriveCharge >= 100) {
      this.activateOverdrive();
    }
  }

  private activateOverdrive(): void {
    this.overdriveActive = true;
    this.overdriveCharge = 100;
    this.overdriveStartedDuringDrop = this.phase === 'DROPPING';

    applyOverdriveToSlots(this.slots, true);
    synthAudio.playOverdriveActivate();
    haptics.pulseHeavy();
    this.effects.flashScreen(0.28, COLORS.gold);
    this.effects.pulseGrid(1, COLORS.gold);
    this.effects.spawnShockwave(BOARD_W * 0.5, BOARD_H * 0.5, 290, COLORS.gold, 4.5, 0.52);
    this.effects.spawnShockwave(BOARD_W * 0.5, BOARD_H * 0.5, 220, COLORS.magenta, 3.5, 0.42);
    this.effects.addShake(9);
    this.showBanner('⚡ OVERDRIVE · RANURAS MEJORADAS ⚡', COLORS.gold, 1.2);
    this.emitHud();
  }

  private deactivateOverdrive(): void {
    this.overdriveActive = false;
    this.overdriveCharge = 0;
    this.overdriveStartedDuringDrop = false;
    applyOverdriveToSlots(this.slots, false);
  }

  // --- Boss Unique Mechanics ---

  private electrifyRandomPegs(count: number): void {
    const normals = this.pegs.filter((p) => p.alive && p.type === 'normal');
    if (normals.length === 0) return;
    for (let i = normals.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = normals[i];
      normals[i] = normals[j];
      normals[j] = tmp;
    }

    const picked = normals.slice(0, Math.min(count, normals.length));
    if (picked.length > 0) {
      synthAudio.playElectric();
    }
    for (const peg of picked) {
      peg.type = 'electric';
      peg.hp = 1;
      peg.maxHp = 1;
      peg.lit = false;
      peg.hitFlash = 1;
      peg.springScale = 0.72;
      peg.springVel = 15;
      this.effects.spawnLightning(this.boss.x, this.boss.y, peg.x, peg.y, COLORS.violet);
      this.effects.spawnShockwave(peg.x, peg.y, peg.radius * 3, COLORS.violet, 2.2, 0.3);
    }
  }

  private triggerAbyssalPhase2(): void {
    this.boss.phase2Triggered = true;
    const emergencyShield = Math.round(this.boss.maxHp * 0.35);
    this.boss.shield += emergencyShield;
    this.boss.maxShield = Math.max(this.boss.maxShield, this.boss.shield);

    this.pegs = generateAbyssalPhase2Board(this.wave);
    this.pendingDetonations = [];

    synthAudio.playPhase2Alert();
    haptics.pulseHeavy();
    this.effects.triggerHitstop(0.035);
    this.effects.addShake(15);
    this.effects.flashScreen(0.36, COLORS.magenta);
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 260, COLORS.gold, 5, 0.55);
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 190, COLORS.magenta, 4, 0.45);
    this.showBanner('⚠ FASE 2 · BOMBAS + PORTALES x2 + ESCUDO', COLORS.gold, 1.5);
    this.emitHud();
  }

  private checkVortexFullPurification(): void {
    if (this.boss.archetype !== 'vortex') return;
    if (!this.vortexHadCorruptedThisTurn || this.vortexPurgeTriggeredThisTurn) return;

    const anyCorruptedLeft = this.pegs.some((p) => p.alive && p.type === 'corrupted');
    if (anyCorruptedLeft) return;

    this.vortexPurgeTriggeredThisTurn = true;
    const purgeDmg = Math.max(50, Math.round(this.boss.maxHp * 0.2));

    haptics.pulseHeavy();
    this.effects.spawnLaser(BOARD_W * 0.5, 480, this.boss.x, this.boss.y, COLORS.gold, 13);
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 165, COLORS.gold, 4.5, 0.48);
    this.effects.flashScreen(0.26, COLORS.gold);
    this.applyDamageToBoss(purgeDmg, this.boss.x, this.boss.y, true, 'PURGA -20% HP');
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
    const nowCancelled = y >= AIM_CANCEL_Y;
    if (nowCancelled !== this.isAimCancelled) {
      this.isAimCancelled = nowCancelled;
      haptics.pulseTick();
    }

    this.thumbPointer = { x, y };

    if (this.thumbMode) {
      const nx = clamp((x - BOARD_W * 0.5) / (BOARD_W * 0.4), -1, 1);
      const curved = Math.sign(nx) * Math.pow(Math.abs(nx), 1.12);
      const halfSpan = (MAX_AIM_ANGLE - MIN_AIM_ANGLE) * 0.5;
      this.aimAngle = clamp(Math.PI * 0.5 - curved * halfSpan, MIN_AIM_ANGLE, MAX_AIM_ANGLE);
      return;
    }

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

    // Tap during boss death explosion accelerates immediately into Relic Draft cards!
    if (this.phase === 'WAVE_CLEAR') {
      this.waveClearDelay = Math.min(this.waveClearDelay, 0.1);
      return;
    }

    if (this.phase !== 'AIMING') return;
    if (this.activePointerId !== null) return;

    this.dismissBannerFast();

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
    this.hasFiredFirstShot = true;
    this.phase = 'DROPPING';
    this.turnCombo = 0;
    this.turnDamage = 0;
    this.launchQueue = this.getBallsPerTurn();
    this.launchedThisTurn = 0;
    this.launchCooldown = 0;
    this.pendingDetonations = [];
    this.boss.slotShiftTimer = 2.0;

    this.vortexHadCorruptedThisTurn = this.pegs.some((p) => p.alive && p.type === 'corrupted');
    this.vortexPurgeTriggeredThisTurn = false;

    if (this.getRelicCount('extra_balls') > 0) this.pulseRelic('extra_balls');
    if (this.getRelicCount('heavy_titan') > 0) this.pulseRelic('heavy_titan');

    this.emitHud();
  }

  // --- Main Loop ---

  private loop(timestamp: number): void {
    const rawDt = Math.min(0.05, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
    this.lastTimestamp = timestamp;
    this.time += rawDt;

    if (this.effects.hitstopTimer > 0) {
      this.effects.hitstopTimer = Math.max(0, this.effects.hitstopTimer - rawDt);
      this.renderFrame();
      this.rafId = requestAnimationFrame((ts) => this.loop(ts));
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= rawDt;
      if (this.bannerTimer <= 0) {
        this.bannerText = null;
        this.bannerFading = false;
        this.emitHud();
      }
    }

    this.updateVisualAnimations(rawDt);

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
    if (this.shardCounterPulse > 0) {
      this.shardCounterPulse = Math.max(0, this.shardCounterPulse - dt * 4.5);
    }

    // Rotate Hexa-Centinela orbital shields
    for (let i = 0; i < this.boss.orbitalShields.length; i++) {
      const sh = this.boss.orbitalShields[i];
      sh.angle += dt * 1.65;
      if (sh.hitFlash > 0) sh.hitFlash = Math.max(0, sh.hitFlash - dt * 5);
    }

    // Damped harmonic spring (1.0 -> 0.78 -> 1.45 -> 1.0) on pegs
    const springK = 420;
    const springDamp = 14;
    for (let i = 0; i < this.pegs.length; i++) {
      const p = this.pegs[i];
      if (!p.alive) continue;
      if (p.spawnAnim < 1) p.spawnAnim = Math.min(1, p.spawnAnim + dt * 4.8);
      if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt * 5.2);
      if (p.scaleKick > 0) p.scaleKick = Math.max(0, p.scaleKick - dt * 6.5);

      if (Math.abs(p.springScale - 1) > 0.002 || Math.abs(p.springVel) > 0.01) {
        const accel = (1 - p.springScale) * springK - p.springVel * springDamp;
        p.springVel += accel * dt;
        p.springScale = clamp(p.springScale + p.springVel * dt, 0.2, 1.52);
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
        this.draftVersion += 1;
        this.phase = 'RELIC_PICK';
        this.emitHud();
      }
    }
  }

  private fixedUpdate(dt: number): void {
    // Live silent Attract Mode background simulation on TITLE screen (capped at 14 balls)
    if (this.phase === 'TITLE') {
      this.stepAttractMode(dt);
      return;
    }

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

    // Prisma Voltaico: shift collector slots 1 step right every 2.0s during drop
    if (this.boss.archetype === 'prism') {
      this.boss.slotShiftTimer -= dt;
      if (this.boss.slotShiftTimer <= 0) {
        this.boss.slotShiftTimer = 2.0;
        shiftSlotsRight(this.slots);
        synthAudio.playSlotShift();
      }
    }

    // Domino chain detonations (60ms beat +20% damage per chain depth!)
    if (this.pendingDetonations.length > 0) {
      for (let i = this.pendingDetonations.length - 1; i >= 0; i--) {
        const item = this.pendingDetonations[i];
        item.delay -= dt;
        if (item.delay <= 0) {
          this.pendingDetonations.splice(i, 1);
          this.executeChainedDetonation(item);
        }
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
            this.pulseRelic('supernova_catalyst');
            this.triggerPlasmaArc(b);
          }
        }
      }
    }

    const magnetStrength = this.getMagnetStrength();
    if (magnetStrength > 0 && this.balls.length > 0 && Math.random() < 0.04) {
      this.pulseRelic('center_magnet');
    }

    // Step 2D physics (4 sub-steps inside PhysicsEngine)
    this.physics.step(
      dt,
      this.balls,
      this.pegs,
      this.boss,
      this.slots,
      {
        magnetStrength,
        ghostChance: this.getGhostChance(),
        vortexActive: this.boss.archetype === 'vortex',
      },
      {
        onPegHit: (ball, peg, ix, iy, isGhost) => this.handlePegHit(ball, peg, ix, iy, isGhost),
        onWallHit: (ball, wx, wy) => this.handleWallHit(ball, wx, wy),
        onBossDirectHit: (ball, bx, by) => this.handleBossDirectHit(ball, bx, by),
        onOrbitalShieldHit: (ball, shIdx, hx, hy) => this.handleOrbitalShieldHit(ball, shIdx, hx, hy),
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

    if (this.boss.hp <= 0) {
      this.handleBossDefeated();
      return;
    }

    if (
      this.launchQueue <= 0 &&
      this.balls.length === 0 &&
      this.pendingDetonations.length === 0
    ) {
      this.finishTurn();
    }
  }

  private stepAttractMode(dt: number): void {
    const theme = getThemeDef(this.save.activeTheme);
    this.aimAngle = Math.PI * 0.5 + Math.sin(this.time * 0.9) * 0.62;
    this.attractSpawnTimer -= dt;

    if (this.attractSpawnTimer <= 0 && this.balls.length < 14) {
      this.attractSpawnTimer = 0.62;
      const angle = this.aimAngle + (Math.random() - 0.5) * 0.22;
      const speed = LAUNCH_SPEED * 0.86;
      const ball = this.createBall(
        LAUNCHER_X + Math.cos(angle) * 20,
        LAUNCHER_Y + Math.sin(angle) * 20,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        false
      );
      const colors = [theme.ball, theme.primary, theme.secondary, theme.highlight];
      ball.color = colors[Math.floor(Math.random() * colors.length)];
      this.balls.push(ball);
      this.launcherRecoil = 0.65;
    }

    this.physics.step(
      dt,
      this.balls,
      this.pegs,
      this.boss,
      this.slots,
      { magnetStrength: 0, ghostChance: 0, vortexActive: false },
      {
        onPegHit: (ball, peg, ix, iy) => {
          peg.hitFlash = 0.85;
          peg.springScale = 0.82;
          peg.springVel = 12.5;
          this.effects.spawnBurst(ix, iy, ball.color, 4, 45, 130, 2.2);
          this.effects.spawnShockwave(peg.x, peg.y, peg.radius * 2.5, ball.color, 1.5, 0.26);
        },
        onWallHit: (ball, wx, wy) => {
          this.effects.spawnBurst(wx, wy, ball.color, 2, 35, 90, 1.8);
        },
        onBossDirectHit: () => {
          // silent in attract mode
        },
        onOrbitalShieldHit: (ball, shIdx, hx, hy) => {
          const sh = this.boss.orbitalShields[shIdx];
          if (sh) sh.hitFlash = 0.9;
          this.effects.spawnBurst(hx, hy, theme.highlight, 6, 50, 140, 2.2);
          ball.color = theme.highlight;
        },
        onSlotEnter: (ball, slot) => {
          slot.flash = 0.7;
          slot.compress = 0.6;
          if (slot.kind === 'rebound' && ball.reboundCount < 2) {
            ball.reboundCount += 1;
            ball.y = SLOT_TOP - ball.radius - 2;
            ball.vy = -(760 + Math.random() * 80);
            ball.vx = clamp(ball.vx * 0.6 + (Math.random() - 0.5) * 220, -240, 240);
          } else {
            ball.alive = false;
            this.effects.spawnBurst(ball.x, SLOT_TOP + 10, slot.color, 6, 45, 140, 2.2);
          }
        },
        onWatchdogKick: () => {
          // silent rescue
        },
      }
    );

    for (let i = this.balls.length - 1; i >= 0; i--) {
      if (!this.balls[i].alive) {
        this.balls.splice(i, 1);
      }
    }
  }

  private executeChainedDetonation(item: PendingDetonation): void {
    const peg = this.pegs.find((p) => p.id === item.pegId);
    if (!peg || !peg.alive) return;

    const chainMult = 1 + item.chainDepth * 0.2;
    const arcColor = peg.type === 'electric' ? COLORS.violet : COLORS.orange;
    this.effects.spawnLightning(item.sourceX, item.sourceY, peg.x, peg.y, arcColor);
    this.effects.spawnTextPop(
      peg.x,
      peg.y - 16,
      `CADENA +${item.chainDepth * 20}%`,
      COLORS.gold,
      0.95 + Math.min(0.35, item.chainDepth * 0.08)
    );

    const proxyBall = this.balls[0] ?? this.createBall(peg.x, peg.y, 0, 0, false);
    proxyBall.damage = Math.max(proxyBall.damage, item.ballDamage);
    this.turnCombo++;
    this.addOverdriveBounce();
    this.effects.triggerComboPulse();
    this.triggerPegEffect(peg, proxyBall, peg.x, peg.y, true, item.chainDepth, chainMult);
  }

  // --- Ball Spawning & 90-Ball Supernova Cap ---

  private spawnLaunchedBall(): void {
    const theme = getThemeDef(this.save.activeTheme);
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
    this.effects.spawnBurst(ball.x, ball.y, isHeavy ? COLORS.orange : theme.ball, 5, 40, 120, 2.4);
  }

  private createBall(
    x: number,
    y: number,
    vx: number,
    vy: number,
    isHeavy = false
  ): Ball {
    const theme = getThemeDef(this.save.activeTheme);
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
      color: isHeavy ? COLORS.orange : theme.ball,
      trail: [],
      lastHitPegId: -1,
      lastHitCooldown: 0,
      lastShieldCooldown: 0,
      alive: true,
    };
  }

  private pushBallOrSupernova(newBall: Ball, sourceBall?: Ball): void {
    if (this.balls.length < MAX_BALLS) {
      this.balls.push(newBall);
      return;
    }

    const host =
      sourceBall && sourceBall.alive
        ? sourceBall
        : this.balls[Math.floor(Math.random() * this.balls.length)];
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
      lastHitCooldown: 0.06,
      lastShieldCooldown: 0.05,
    };

    this.pushBallOrSupernova(clone, source);
  }

  // --- Collision & Synergy Handlers ---

  private handleWallHit(ball: Ball, wx: number, wy: number): void {
    this.effects.spawnBurst(wx, wy, ball.color, 3, 40, 110, 2);
  }

  private handleOrbitalShieldHit(
    ball: Ball,
    shieldIndex: number,
    hitX: number,
    hitY: number
  ): void {
    const sh = this.boss.orbitalShields[shieldIndex];
    if (sh) sh.hitFlash = 1;

    ball.damage = Math.round(ball.damage * 1.5);
    ball.multiplier += 0.15;
    this.turnCombo++;
    this.addOverdriveBounce();
    this.effects.triggerComboPulse();

    synthAudio.playShieldBoost();
    haptics.pulseTick();
    this.effects.spawnShockwave(hitX, hitY, 44, COLORS.gold, 2.6, 0.28);
    this.effects.spawnBurst(hitX, hitY, COLORS.gold, 12, 70, 220, 3);
    // Offset "+50% CARGA!" laterally outward so it never covers the cannon or orbital shields
    const sideOffset = hitX < BOSS_X ? -46 : 46;
    const popX = clamp(hitX + sideOffset, 68, BOARD_W - 68);
    this.effects.spawnTextPop(popX, hitY - 4, '+50% CARGA!', COLORS.gold, 0.92);
  }

  private handleBossDirectHit(ball: Ball, bx: number, by: number): void {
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
    this.addOverdriveBounce();
    this.effects.triggerComboPulse();
    ball.bounces++;

    if (this.getRelicCount('pentatonic_resonance') > 0 && this.turnCombo % 10 === 0) {
      this.pulseRelic('pentatonic_resonance');
    }

    const critRelic = this.getRelicCount('stacking_crit');
    if (critRelic > 0) {
      ball.critChance = Math.min(0.95, ball.critChance + 0.07 * critRelic);
      ball.critBonus += 0.18 * critRelic;
      this.pulseRelic('stacking_crit');
    }

    const chargeGain = this.getBaseBallDamage() * (isGhostPass ? 1.3 : 1.0);
    ball.damage += chargeGain;
    ball.multiplier += 0.06;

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

    const ringColor = this.getPegAccentColor(peg);
    this.effects.spawnShockwave(peg.x, peg.y, peg.radius * 3.1, ringColor, 2.2, 0.28);

    synthAudio.playPegHit(
      this.turnCombo - 1,
      ball.critChance > 0.45,
      ball.isSupernova,
      this.overdriveActive
    );

    if (ball.isHeavy) {
      this.pulseRelic('heavy_titan');
      this.effects.spawnShockwave(impactX, impactY, 56, COLORS.orange, 2.6, 0.24);
      this.effects.addShake(3.2);
      this.damageNearbyPegs(peg.x, peg.y, 58, ball, peg.id, 0);
    }

    if (isGhostPass) {
      this.pulseRelic('ghost_orbs');
      this.effects.spawnBurst(impactX, impactY, COLORS.violet, 6, 50, 140, 2.4);
    }

    this.triggerPegEffect(peg, ball, impactX, impactY, false, 0, 1);

    const mitosisStacks = this.getRelicCount('mitosis');
    if (mitosisStacks > 0 && ball.bounces % 5 === 0) {
      this.pulseRelic('mitosis');
      synthAudio.playDivider();
      for (let m = 0; m < mitosisStacks; m++) {
        this.cloneBall(ball, 0.34 + m * 0.14);
      }
      this.effects.spawnShockwave(ball.x, ball.y, 44, COLORS.green, 2.4, 0.24);
      this.effects.spawnTextPop(ball.x, ball.y - 12, 'MITOSIS!', COLORS.green, 0.9);
    }

    const chainStacks = this.getRelicCount('chain_lightning');
    if (peg.type === 'normal' && chainStacks > 0 && Math.random() < 0.22) {
      this.pulseRelic('chain_lightning');
      this.triggerChainLightning(peg, ball, 1 + chainStacks, 1);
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
    fromChain: boolean,
    chainDepth = 0,
    chainMult = 1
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
        this.effects.pulseGrid(0.18, this.overdriveActive ? COLORS.gold : COLORS.cyan);
        break;
      }
      case 'bomb': {
        const doubleStacks = this.getRelicCount('double_bomb');
        if (doubleStacks > 0) this.pulseRelic('double_bomb');
        const radius = 88 * (1 + doubleStacks * 0.35);
        const blastMult = (1 + doubleStacks * 0.85) * chainMult;

        synthAudio.playBomb(doubleStacks > 0 || chainDepth > 0);
        haptics.pulseShort();
        this.effects.spawnShockwave(peg.x, peg.y, radius, COLORS.orange, 4.5, 0.36);
        this.effects.spawnBurst(peg.x, peg.y, COLORS.orange, 22, 90, 320, 3.8);
        this.effects.spawnBurst(peg.x, peg.y, COLORS.yellow, 10, 60, 210, 2.8);
        this.effects.pulseGrid(0.65, COLORS.orange);
        this.effects.addShake(doubleStacks > 0 || chainDepth > 0 ? 11 : 7.5);
        this.effects.triggerHitstop(0.025);

        ball.damage += this.getBaseBallDamage() * 2.4 * blastMult;
        this.damageNearbyPegs(peg.x, peg.y, radius, ball, peg.id, chainDepth);

        const directBlast =
          this.getBaseBallDamage() * 3.2 * blastMult * this.getGlobalTurnMultiplier();
        const label =
          chainDepth > 0
            ? `CADENA x${chainDepth + 1}`
            : doubleStacks > 0
              ? 'DOBLE BOMBA'
              : 'BOMBA';
        this.applyDamageToBoss(directBlast, peg.x, peg.y, chainDepth >= 2, label);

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
        if (extraArcs > 0) this.pulseRelic('chain_lightning');
        this.triggerChainLightning(peg, ball, 3 + extraArcs, chainMult);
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
            this.pulseRelic('neon_purifier');
            const purifyDmg =
              ball.damage * (1.8 + (purifierStacks - 1) * 0.9) * this.getGlobalTurnMultiplier();
            this.effects.spawnLaser(peg.x, peg.y, this.boss.x, this.boss.y, COLORS.red, 6.5);
            this.applyDamageToBoss(purifyDmg, this.boss.x, this.boss.y, true, 'PURIFICADO');
          } else {
            this.effects.spawnTextPop(peg.x, peg.y - 10, 'PURIFICADA', COLORS.cyan, 0.85);
          }

          // Octa-Vórtice full corruption purge check!
          this.checkVortexFullPurification();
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
    ignorePegId: number,
    currentChainDepth: number
  ): void {
    const rSq = radius * radius;
    for (let i = 0; i < this.pegs.length; i++) {
      const target = this.pegs[i];
      if (!target.alive || target.id === ignorePegId) continue;
      const dx = target.x - cx;
      const dy = target.y - cy;
      if (dx * dx + dy * dy <= rSq) {
        // Domino Chain Reaction: Bombs & Electric pegs trigger 60ms later with +20% cumulative damage!
        if (target.type === 'bomb' || target.type === 'electric') {
          const alreadyQueued = this.pendingDetonations.some((d) => d.pegId === target.id);
          if (!alreadyQueued) {
            target.hitFlash = 1;
            target.springScale = 1.25;
            this.pendingDetonations.push({
              pegId: target.id,
              delay: 0.06,
              chainDepth: currentChainDepth + 1,
              ballDamage: ball.damage,
              sourceX: cx,
              sourceY: cy,
            });
          }
          continue;
        }

        this.turnCombo++;
        this.addOverdriveBounce();
        ball.damage += this.getBaseBallDamage() * 0.85;
        this.triggerPegEffect(target, ball, target.x, target.y, true, currentChainDepth, 1);
      }
    }
  }

  private triggerChainLightning(
    originPeg: Peg,
    ball: Ball,
    maxTargets: number,
    chainMult = 1
  ): void {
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
      this.addOverdriveBounce();
      ball.damage += this.getBaseBallDamage() * 1.2 * chainMult;
      ball.multiplier += 0.08;
      this.triggerPegEffect(target, ball, target.x, target.y, true, 0, chainMult);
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
      this.triggerPegEffect(closest, ball, closest.x, closest.y, true, 0, 1);
    }
  }

  // --- Collector Slots & Boss Laser Damage ---

  private handleSlotEnter(ball: Ball, slot: CollectorSlot): void {
    slot.flash = 1;
    slot.compress = 1;

    if (slot.kind === 'rebound' && ball.reboundCount < MAX_REBOUNDS_PER_BALL) {
      ball.reboundCount += 1;
      const turboStacks = this.getRelicCount('turbo_rebound');
      if (turboStacks > 0) this.pulseRelic('turbo_rebound');

      ball.y = SLOT_TOP - ball.radius - 2;
      ball.vy = -(865 + Math.random() * 85);
      ball.vx = clamp(ball.vx * 0.65 + (Math.random() - 0.5) * 260, -280, 280);
      ball.multiplier *=
        (turboStacks > 0 ? 1.85 + (turboStacks - 1) * 0.5 : 1.35) *
        (this.overdriveActive ? 1.25 : 1);
      ball.lowSpeedTimer = 0;

      synthAudio.playRebound();
      this.effects.spawnShockwave(ball.x, SLOT_TOP, 54, slot.color, 3, 0.28);
      this.effects.spawnBurst(ball.x, SLOT_TOP, slot.color, 14, 70, 240, 3);
      this.effects.spawnTextPop(ball.x, SLOT_TOP - 18, '¡REBOTE!', slot.color, 1.0);

      if (turboStacks > 0) {
        const turboDmg = ball.damage * ball.multiplier * 0.65 * this.getGlobalTurnMultiplier();
        this.effects.spawnLaser(ball.x, SLOT_TOP, this.boss.x, this.boss.y, COLORS.green, 5.5);
        this.applyDamageToBoss(turboDmg, this.boss.x, this.boss.y, false, 'TURBO');
      }
      return;
    }

    ball.alive = false;

    if (this.getRelicCount('boosted_x2') > 0 && slot.baseMultiplier >= 2) {
      this.pulseRelic('boosted_x2');
    }

    const slotMult = slot.kind === 'rebound' ? 3 : slot.multiplier;
    const catalystStacks = this.getRelicCount('supernova_catalyst');
    const isCatalystPowered =
      catalystStacks > 0 && (ball.isSupernova || ball.damage * ball.multiplier >= 400);
    if (isCatalystPowered) this.pulseRelic('supernova_catalyst');
    const catalystMult = isCatalystPowered ? 1.8 + (catalystStacks - 1) * 0.65 : 1;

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
    if (dmg > this.bestSingleHitRun) {
      this.bestSingleHitRun = dmg;
    }
    if (this.turnDamage > this.bestTurnDamageRun) {
      this.bestTurnDamageRun = this.turnDamage;
    }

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
    this.effects.pulseGrid(dmg >= 1500 ? 0.75 : 0.35, this.overdriveActive ? COLORS.gold : style.color);

    if (dmg >= 1500 || isCrit) {
      this.effects.spawnShockwave(this.boss.x, this.boss.y, dmg >= 10000 ? 130 : 84, style.color, 3.6, 0.34);
      this.effects.addShake(dmg >= 10000 ? 14 : 7.5);
      this.effects.triggerHitstop(0.025);
    } else {
      this.effects.addShake(2.8);
    }

    if (
      this.boss.archetype === 'abyssal' &&
      !this.boss.phase2Triggered &&
      this.boss.hp > 0 &&
      this.boss.hp <= this.boss.maxHp * 0.5
    ) {
      this.triggerAbyssalPhase2();
    }
  }

  // --- Turn & Wave Lifecycle ---

  private handleBossDefeated(): void {
    this.balls = [];
    this.launchQueue = 0;
    this.pendingDetonations = [];
    this.phase = 'WAVE_CLEAR';
    // Snappy max 1.15s transition (<= 1.3s); tapping anywhere skips immediately to Relic Draft
    this.waveClearDelay = 1.15;

    synthAudio.playWaveClear();
    haptics.pulseHeavy();
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 210, this.boss.accentColor, 5, 0.65);
    this.effects.spawnShockwave(this.boss.x, this.boss.y, 150, COLORS.gold, 4, 0.5);
    this.effects.spawnBurst(this.boss.x, this.boss.y, this.boss.accentColor, 42, 100, 420, 4.4);
    this.effects.spawnBurst(this.boss.x, this.boss.y, COLORS.gold, 28, 80, 340, 3.8);
    this.effects.flashScreen(0.32, COLORS.white);
    this.effects.addShake(16);
    this.effects.triggerHitstop(0.035);

    const bossShards = (this.boss.isElite ? 25 : 15) + Math.floor((this.wave - 1) * 4);
    this.runShardsEarned += bossShards;
    this.effects.spawnTextPop(this.boss.x, this.boss.y - 10, `+${bossShards} ◈`, COLORS.cyan, 1.2);
    this.effects.spawnFlyingShards(this.boss.x, this.boss.y, 134, 22, 6);

    const aegisStacks = this.getRelicCount('boss_aegis');
    if (aegisStacks > 0) {
      this.pulseRelic('boss_aegis');
      this.hp = Math.min(this.maxHp, this.hp + aegisStacks);
      this.tempShield += aegisStacks;
      this.effects.spawnTextPop(this.boss.x, this.boss.y + 42, `+${aegisStacks} ÉGIDA`, COLORS.shield, 1.05);
    }

    const updatedSave: PersistentSave = {
      ...this.save,
      neonShards: this.save.neonShards + bossShards,
      bestWave: Math.max(this.save.bestWave, this.wave),
      bestTurnDamage: Math.max(this.save.bestTurnDamage, this.bestTurnDamageRun),
    };
    const { nextSave } = unlockWaveThemes(updatedSave, this.wave);
    this.save = nextSave;
    persistSave(this.save);

    this.showBanner(`¡JEFE DESTRUIDO! · TOCA PARA CONTINUAR`, COLORS.gold, 1.15);
    this.emitHud();
  }

  private regenerateDestroyedPegs(): void {
    const deadPegs = this.pegs.filter((p) => !p.alive);
    if (deadPegs.length === 0) return;

    const cx = BOARD_W * 0.5;
    const cy = 468;
    const scored = deadPegs.map((peg) => {
      const dist = Math.hypot(peg.x - cx, peg.y - cy);
      return { peg, score: dist * 0.55 + Math.random() * 160 };
    });
    scored.sort((a, b) => a.score - b.score);

    const restoreCount = Math.max(1, Math.ceil(deadPegs.length * 0.35));
    const toRestore = scored.slice(0, restoreCount);

    for (let i = 0; i < toRestore.length; i++) {
      const peg = toRestore[i].peg;
      peg.alive = true;
      peg.hp = peg.maxHp;
      peg.lit = false;
      peg.spawnAnim = 0;
      peg.springScale = 0.25;
      peg.springVel = 12;
      peg.hitFlash = 0.9;
      const col = this.getPegAccentColor(peg);
      this.effects.spawnShockwave(peg.x, peg.y, peg.radius * 2.5, col, 1.8, 0.26);
      this.effects.spawnBurst(peg.x, peg.y, col, 4, 30, 95, 2.1);
    }
  }

  private finishTurn(): void {
    if (this.overdriveActive) {
      if (this.overdriveStartedDuringDrop) {
        this.overdriveStartedDuringDrop = false;
      } else {
        this.deactivateOverdrive();
      }
    }

    const survivingCorrupted = this.pegs.filter((p) => p.alive && p.type === 'corrupted');
    if (survivingCorrupted.length > 0) {
      this.energyPenalty = Math.min(0.45, survivingCorrupted.length * 0.15);
      synthAudio.playCorruptDrain();
      for (const cp of survivingCorrupted) {
        this.effects.spawnLightning(cp.x, cp.y, this.boss.x, 94, COLORS.red);
        this.effects.spawnBurst(cp.x, cp.y, COLORS.red, 8, 40, 120, 2.5);
      }
      this.effects.spawnTextPop(
        BOARD_W * 0.5,
        104,
        `-${Math.round(this.energyPenalty * 100)}% ENERGÍA`,
        COLORS.red,
        0.95
      );
    } else {
      this.energyPenalty = 0;
    }

    this.boss.turnsToAttack -= 1;
    if (this.boss.turnsToAttack <= 0) {
      this.executeBossAttack();
      if (this.hp <= 0) {
        this.triggerGameOver();
        return;
      }
      this.boss.turnsToAttack = this.boss.maxTurnsToAttack;
    }

    this.regenerateDestroyedPegs();

    const aliveCount = this.pegs.filter((p) => p.alive).length;
    if (aliveCount < 10) {
      this.pegs = generatePegBoard(
        this.wave + Math.floor(Math.random() * 2),
        this.save.upgrades.specialChance * 0.07,
        this.boss.archetype
      );
      this.showBanner('TABLERO REGENERADO', getThemeDef(this.save.activeTheme).primary, 1.1);
    }

    if (this.boss.archetype === 'prism') {
      this.electrifyRandomPegs(3);
    }

    this.phase = 'AIMING';
    this.emitHud();
  }

  private executeBossAttack(): void {
    synthAudio.playBossAttack();
    haptics.pulseHeavy();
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
    this.pendingDetonations = [];
    this.overdriveActive = false;
    synthAudio.playGameOver();

    const totalRunShards = Math.max(
      this.runShardsEarned + 6,
      calculateShardsEarned(this.wave, this.bestTurnDamageRun, this.totalDamageRun)
    );
    const bonusAtEnd = Math.max(0, totalRunShards - this.runShardsEarned);
    const isNewBestWave = this.wave > this.save.bestWave;
    const isNewBestDamage = this.bestTurnDamageRun > this.save.bestTurnDamage;

    const updatedSave: PersistentSave = {
      ...this.save,
      bestWave: Math.max(this.save.bestWave, this.wave),
      bestTurnDamage: Math.max(this.save.bestTurnDamage, this.bestTurnDamageRun),
      neonShards: this.save.neonShards + bonusAtEnd,
      totalRuns: this.save.totalRuns + 1,
    };
    const { nextSave } = unlockWaveThemes(updatedSave, this.wave);
    this.save = nextSave;
    persistSave(this.save);

    const collectedRelics: Array<{ def: RelicDef; count: number }> = [];
    this.ownedRelics.forEach((count, id) => {
      const def = RELIC_BY_ID[id];
      if (def) collectedRelics.push({ def, count });
    });

    this.runSummary = {
      waveReached: this.wave,
      bestTurnDamage: this.bestTurnDamageRun,
      bestSingleHit: this.bestSingleHitRun,
      totalDamage: this.totalDamageRun,
      shardsEarned: totalRunShards,
      isNewBestWave,
      isNewBestDamage,
      relics: collectedRelics,
    };

    this.emitHud();
  }

  /**
   * Real-time turn charge gauge: combines already-dealt bomb/lightning/laser damage
   * with live accumulated charge across all active falling balls.
   */
  private getLiveTurnCharge(): number {
    if (this.phase !== 'DROPPING') return this.turnDamage;
    const globalMult = this.getGlobalTurnMultiplier();
    let liveBallsCharge = 0;
    for (let i = 0; i < this.balls.length; i++) {
      const b = this.balls[i];
      if (!b.alive) continue;
      liveBallsCharge += b.damage * b.multiplier * globalMult;
    }
    return Math.round(this.turnDamage + liveBallsCharge);
  }

  // --- Rendering & HUD Snapshot ---

  private renderFrame(): void {
    if (!this.ctx) return;

    const theme = getThemeDef(this.save.activeTheme);
    const trajectory =
      this.phase === 'AIMING'
        ? this.physics.predictTrajectory(
            LAUNCHER_X,
            LAUNCHER_Y,
            this.aimAngle,
            this.pegs,
            this.getMagnetStrength(),
            this.boss.archetype === 'vortex'
          )
        : null;

    this.renderer.render(this.ctx, {
      time: this.time,
      phase: this.phase,
      theme,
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
      liveTurnCharge: this.getLiveTurnCharge(),
      energyPenalty: this.energyPenalty,
      overdriveCharge: this.overdriveCharge,
      overdriveActive: this.overdriveActive,
    });
  }

  public getSnapshot(): HudSnapshot {
    const now = performance.now();
    const relics: Array<{ def: RelicDef; count: number; flashing: boolean }> = [];
    this.ownedRelics.forEach((count, id) => {
      const def = RELIC_BY_ID[id];
      if (def) {
        const flashUntil = this.relicFlashUntil.get(id) ?? 0;
        relics.push({ def, count, flashing: flashUntil > now });
      }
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
      liveTurnCharge: this.getLiveTurnCharge(),
      turnCombo: this.turnCombo,
      turnMultiplier: this.getGlobalTurnMultiplier(),
      speedMultiplier: this.speedMultiplier,
      muted: synthAudio.isMuted(),
      hasFiredFirstShot: this.hasFiredFirstShot,
      overdriveCharge: this.overdriveCharge,
      overdriveActive: this.overdriveActive,
      runShardsEarned: this.runShardsEarned,
      shardCounterPulse: this.shardCounterPulse,
      freeRerollsLeft: this.freeRerollsLeft,
      draftVersion: this.draftVersion,
      activeTheme: getThemeDef(this.save.activeTheme),
      boss: {
        name: this.boss.name,
        abilityLabel: this.boss.abilityLabel,
        isElite: this.boss.isElite,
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
      bannerFading: this.bannerFading,
    };
  }

  private emitHud(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }
}
