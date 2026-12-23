import { COLORS, formatNumber, getDamageStyle } from './constants';
import type {
  FloatingNumber,
  FlyingShard,
  LaserBeam,
  LightningBolt,
  Particle,
  PegPopEffect,
  Shockwave,
  Vec2,
} from './types';

const MAX_PARTICLES = 420;
const MAX_NUMBERS = 64;

export class EffectsEngine {
  public particles: Particle[] = [];
  public shockwaves: Shockwave[] = [];
  public pegPops: PegPopEffect[] = [];
  public flyingShards: FlyingShard[] = [];
  public lightning: LightningBolt[] = [];
  public lasers: LaserBeam[] = [];
  public numbers: FloatingNumber[] = [];

  public shakeAmount = 0;
  public shakeX = 0;
  public shakeY = 0;
  public hitstopTimer = 0;

  public gridPulse = 0;
  public gridPulseColor: string = COLORS.cyan;
  public screenFlash = 0;
  public screenFlashColor: string = COLORS.white;
  public comboPulse = 0;

  private onShardArrive: (() => void) | null = null;

  public clear(): void {
    this.particles.length = 0;
    this.shockwaves.length = 0;
    this.pegPops.length = 0;
    this.flyingShards.length = 0;
    this.lightning.length = 0;
    this.lasers.length = 0;
    this.numbers.length = 0;
    this.shakeAmount = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.hitstopTimer = 0;
    this.gridPulse = 0;
    this.screenFlash = 0;
    this.comboPulse = 0;
  }

  public setShardArriveCallback(cb: () => void): void {
    this.onShardArrive = cb;
  }

  public triggerComboPulse(): void {
    this.comboPulse = 1;
  }

  public spawnPegPop(x: number, y: number, radius: number, color: string): void {
    this.pegPops.push({
      x,
      y,
      radius,
      color,
      life: 0.24,
      maxLife: 0.24,
    });
  }

  public spawnFlyingShards(
    fromX: number,
    fromY: number,
    targetX: number,
    targetY: number,
    count: number
  ): void {
    const n = Math.min(10, Math.max(3, count));
    for (let i = 0; i < n; i++) {
      const spreadX = (Math.random() - 0.5) * 180;
      const spreadY = 30 + Math.random() * 90;
      this.flyingShards.push({
        x: fromX,
        y: fromY,
        startX: fromX + (Math.random() - 0.5) * 24,
        startY: fromY + (Math.random() - 0.5) * 24,
        ctrlX: fromX + spreadX,
        ctrlY: fromY + spreadY,
        targetX,
        targetY,
        progress: 0,
        duration: 0.52 + Math.random() * 0.2,
        delay: i * 0.045,
      });
    }
  }

  public triggerHitstop(durationSec = 0.025): void {
    this.hitstopTimer = Math.max(this.hitstopTimer, durationSec);
  }

  public addShake(amount: number): void {
    this.shakeAmount = Math.min(22, Math.max(this.shakeAmount, amount));
  }

  public pulseGrid(intensity: number, color: string): void {
    this.gridPulse = Math.min(1, Math.max(this.gridPulse, intensity));
    this.gridPulseColor = color;
  }

  public flashScreen(alpha: number, color: string): void {
    this.screenFlash = Math.min(0.45, Math.max(this.screenFlash, alpha));
    this.screenFlashColor = color;
  }

  public spawnBurst(
    x: number,
    y: number,
    color: string,
    count: number,
    speedMin = 60,
    speedMax = 240,
    size = 3.2
  ): void {
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= MAX_PARTICLES) {
        this.particles.shift();
      }
      const angle = Math.random() * Math.PI * 2;
      const speed = speedMin + Math.random() * (speedMax - speedMin);
      const maxLife = 0.24 + Math.random() * 0.34;
      const shapeRoll = Math.random();
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: size * (0.65 + Math.random() * 0.7),
        color,
        alpha: 1,
        life: maxLife,
        maxLife,
        shape: shapeRoll < 0.45 ? 'shard' : shapeRoll < 0.75 ? 'circle' : 'diamond',
        drag: 2.6 + Math.random() * 1.4,
      });
    }
  }

  public spawnShockwave(
    x: number,
    y: number,
    maxRadius: number,
    color: string,
    lineWidth = 3,
    duration = 0.32
  ): void {
    this.shockwaves.push({
      x,
      y,
      radius: 6,
      maxRadius,
      color,
      lineWidth,
      life: duration,
      maxLife: duration,
    });
  }

  public spawnLightning(x1: number, y1: number, x2: number, y2: number, color: string = COLORS.violet): void {
    const segments = 6;
    const points: Vec2[] = [{ x: x1, y: y1 }];
    const dx = x2 - x1;
    const dy = y2 - y1;
    const dist = Math.hypot(dx, dy);
    const nx = dist > 1 ? -dy / dist : 0;
    const ny = dist > 1 ? dx / dist : 1;

    for (let i = 1; i < segments; i++) {
      const t = i / segments;
      const jitter = (Math.random() - 0.5) * Math.min(26, dist * 0.24);
      points.push({
        x: x1 + dx * t + nx * jitter,
        y: y1 + dy * t + ny * jitter,
      });
    }
    points.push({ x: x2, y: y2 });

    this.lightning.push({
      points,
      color,
      life: 0.22,
      maxLife: 0.22,
      width: 2.8,
    });
  }

  public spawnLaser(
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    color: string,
    width = 6
  ): void {
    this.lasers.push({
      x1,
      y1,
      x2,
      y2,
      color,
      width,
      life: 0.24,
      maxLife: 0.24,
    });
  }

  public spawnDamageNumber(
    x: number,
    y: number,
    damage: number,
    isCrit = false,
    subtext?: string
  ): void {
    if (this.numbers.length >= MAX_NUMBERS) {
      this.numbers.shift();
    }
    const style = getDamageStyle(damage);
    const text = isCrit ? `${formatNumber(damage)}!` : formatNumber(damage);
    const scale = style.scale * (isCrit ? 1.18 : 1.0);
    const maxLife = damage >= 1500 || isCrit ? 1.05 : 0.78;
    const now = performance.now();

    this.numbers.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 10,
      vy: -58 - scale * 16,
      text,
      stackCount: 1,
      lastStackTime: now,
      popBump: 0,
      subtext,
      color: isCrit && damage < 10000 ? COLORS.gold : style.color,
      scale,
      life: maxLife,
      maxLife,
      isCrit,
    });
  }

  /**
   * Deduplicates repeated floating pop texts in the same zone within 250ms:
   * updates "¡REBOTE!" -> "¡REBOTE x2!" -> "¡REBOTE x3!" with a crisp scale bump.
   */
  public spawnTextPop(x: number, y: number, text: string, color: string, scale = 0.92): void {
    const now = performance.now();
    const radiusSq = 95 * 95;

    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const existing = this.numbers[i];
      if (existing.baseText !== text) continue;
      if (now - existing.lastStackTime > 250) continue;

      const dx = existing.x - x;
      const dy = existing.y - y;
      if (dx * dx + dy * dy <= radiusSq) {
        existing.stackCount += 1;
        existing.lastStackTime = now;
        existing.text = formatStackedPop(text, existing.stackCount);
        existing.life = existing.maxLife * 0.94;
        existing.popBump = 1;
        existing.scale = Math.min(1.42, existing.scale + 0.06);
        existing.vy = -34;
        return;
      }
    }

    if (this.numbers.length >= MAX_NUMBERS) {
      this.numbers.shift();
    }
    this.numbers.push({
      x,
      y,
      vy: -52,
      text,
      baseText: text,
      stackCount: 1,
      lastStackTime: now,
      popBump: 0,
      color,
      scale,
      life: 0.85,
      maxLife: 0.85,
      isCrit: false,
    });
  }

  public update(dt: number): void {
    if (this.shakeAmount > 0.1) {
      const angle = Math.random() * Math.PI * 2;
      this.shakeX = Math.cos(angle) * this.shakeAmount;
      this.shakeY = Math.sin(angle) * this.shakeAmount;
      this.shakeAmount *= Math.exp(-15 * dt);
    } else {
      this.shakeAmount = 0;
      this.shakeX = 0;
      this.shakeY = 0;
    }

    if (this.gridPulse > 0) {
      this.gridPulse = Math.max(0, this.gridPulse - dt * 2.2);
    }
    if (this.comboPulse > 0) {
      this.comboPulse = Math.max(0, this.comboPulse - dt * 6.5);
    }
    if (this.screenFlash > 0) {
      this.screenFlash = Math.max(0, this.screenFlash - dt * 2.6);
    }

    for (let i = this.pegPops.length - 1; i >= 0; i--) {
      this.pegPops[i].life -= dt;
      if (this.pegPops[i].life <= 0) {
        this.pegPops.splice(i, 1);
      }
    }

    // Update flying Neon Shards arcing toward top HUD counter
    for (let i = this.flyingShards.length - 1; i >= 0; i--) {
      const sh = this.flyingShards[i];
      if (sh.delay > 0) {
        sh.delay -= dt;
        continue;
      }
      sh.progress += dt / sh.duration;
      if (sh.progress >= 1) {
        this.flyingShards.splice(i, 1);
        this.spawnBurst(sh.targetX, sh.targetY, COLORS.cyan, 4, 30, 90, 2);
        this.onShardArrive?.();
        continue;
      }
      const t = sh.progress * sh.progress * (3 - 2 * sh.progress); // smoothstep
      const inv = 1 - t;
      sh.x = inv * inv * sh.startX + 2 * inv * t * sh.ctrlX + t * t * sh.targetX;
      sh.y = inv * inv * sh.startY + 2 * inv * t * sh.ctrlY + t * t * sh.targetY;
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.alpha = p.life / p.maxLife;
    }

    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      if (sw.life <= 0) {
        this.shockwaves.splice(i, 1);
        continue;
      }
      const progress = 1 - sw.life / sw.maxLife;
      const eased = 1 - Math.pow(1 - progress, 3);
      sw.radius = 6 + (sw.maxRadius - 6) * eased;
    }

    for (let i = this.lightning.length - 1; i >= 0; i--) {
      this.lightning[i].life -= dt;
      if (this.lightning[i].life <= 0) {
        this.lightning.splice(i, 1);
      }
    }

    for (let i = this.lasers.length - 1; i >= 0; i--) {
      this.lasers[i].life -= dt;
      if (this.lasers[i].life <= 0) {
        this.lasers.splice(i, 1);
      }
    }

    for (let i = this.numbers.length - 1; i >= 0; i--) {
      const fn = this.numbers[i];
      fn.life -= dt;
      if (fn.life <= 0) {
        this.numbers.splice(i, 1);
        continue;
      }
      if (fn.popBump > 0) {
        fn.popBump = Math.max(0, fn.popBump - dt * 7);
      }
      fn.y += fn.vy * dt;
      fn.vy *= Math.exp(-3.4 * dt);
    }
  }
}

function formatStackedPop(baseText: string, count: number): string {
  if (count <= 1) return baseText;
  if (baseText.endsWith('!')) {
    return `${baseText.slice(0, -1)} x${count}!`;
  }
  return `${baseText} x${count}`;
}
