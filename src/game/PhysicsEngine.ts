import {
  BALL_RADIUS,
  BOARD_W,
  DIVIDER_PIN_RADIUS,
  GRAVITY,
  LAUNCH_SPEED,
  PLAY_LEFT,
  PLAY_RIGHT,
  PLAY_TOP,
  SLOT_COUNT,
  SLOT_TOP,
  SUBSTEPS,
  WATCHDOG_SPEED,
  WATCHDOG_TIME,
} from './constants';
import type { Ball, BossState, CollectorSlot, Peg, TrajectoryResult, Vec2 } from './types';

export interface PhysicsCallbacks {
  onPegHit: (ball: Ball, peg: Peg, impactX: number, impactY: number, isGhostPass: boolean) => void;
  onWallHit: (ball: Ball, x: number, y: number) => void;
  onBossDirectHit: (ball: Ball, x: number, y: number) => void;
  onOrbitalShieldHit: (ball: Ball, shieldIndex: number, hitX: number, hitY: number) => void;
  onSlotEnter: (ball: Ball, slot: CollectorSlot) => void;
  onWatchdogKick: (ball: Ball) => void;
}

export interface PhysicsOptions {
  magnetStrength: number; // 0 when no magnet relic, >0 when active
  ghostChance: number; // 0..0.75 probability to phase through pegs
  vortexActive: boolean; // Octa-Vórtice subtle pull toward alive corrupted pegs
}

const WALL_RESTITUTION = 0.80;
const PEG_RESTITUTION = 0.79;
const BALL_RESTITUTION = 0.70;
const DIVIDER_RESTITUTION = 0.36;
const MIN_PEG_BOUNCE_SPEED = 278;
const MAX_BALL_SPEED = 1160;

export class PhysicsEngine {
  public step(
    dt: number,
    balls: Ball[],
    pegs: Peg[],
    boss: BossState,
    slots: CollectorSlot[],
    options: PhysicsOptions,
    cb: PhysicsCallbacks
  ): void {
    const subDt = dt / SUBSTEPS;
    const dividerXs = this.getDividerPins(slots);
    const corruptedPegs = options.vortexActive
      ? pegs.filter((p) => p.alive && p.type === 'corrupted')
      : [];

    for (let s = 0; s < SUBSTEPS; s++) {
      for (let i = 0; i < balls.length; i++) {
        const b = balls[i];
        if (!b.alive) continue;

        if (b.lastHitCooldown > 0) {
          b.lastHitCooldown = Math.max(0, b.lastHitCooldown - subDt);
          if (b.lastHitCooldown === 0) {
            b.lastHitPegId = -1;
          }
        }
        if (b.lastShieldCooldown > 0) {
          b.lastShieldCooldown = Math.max(0, b.lastShieldCooldown - subDt);
        }

        // Weighted gravity + crisp minimal air drag
        b.vy += GRAVITY * subDt;
        b.vx *= 1 - 0.018 * subDt;
        b.vy *= 1 - 0.012 * subDt;

        // Singularity Magnet pulls balls smoothly toward center (x5 zone)
        if (options.magnetStrength > 0 && b.y > 240) {
          const dxCenter = BOARD_W * 0.5 - b.x;
          b.vx += dxCenter * options.magnetStrength * subDt;
        }

        // Octa-Vórtice subtle gravity well curving balls gently toward nearest corrupted peg
        if (corruptedPegs.length > 0 && b.y > 235 && b.y < SLOT_TOP - 25) {
          let nearest: Peg | null = null;
          let bestDistSq = 185 * 185;
          for (let c = 0; c < corruptedPegs.length; c++) {
            const cp = corruptedPegs[c];
            if (!cp.alive) continue;
            const dx = cp.x - b.x;
            const dy = cp.y - b.y;
            const dSq = dx * dx + dy * dy;
            if (dSq < bestDistSq && dSq > 400) {
              bestDistSq = dSq;
              nearest = cp;
            }
          }
          if (nearest) {
            const dist = Math.sqrt(bestDistSq);
            const pull = (1 - dist / 185) * 290;
            b.vx += ((nearest.x - b.x) / dist) * pull * subDt;
            b.vy += ((nearest.y - b.y) / dist) * pull * 0.45 * subDt;
          }
        }

        // Subtle edge magnetism near bottom slots so balls funnel cleanly off dividers
        if (b.y >= SLOT_TOP - 34 && b.y <= SLOT_TOP + 22 && b.vy > -80) {
          const playableW = PLAY_RIGHT - PLAY_LEFT;
          const slotIdx = Math.max(
            0,
            Math.min(
              SLOT_COUNT - 1,
              Math.floor(((b.x - PLAY_LEFT) / playableW) * SLOT_COUNT)
            )
          );
          const nearestSlot = slots[slotIdx];
          if (nearestSlot) {
            const slotCenterX = nearestSlot.x + nearestSlot.width * 0.5;
            const offsetFromCenter = slotCenterX - b.x;
            const edgeFactor = Math.min(1, Math.abs(offsetFromCenter) / (nearestSlot.width * 0.5));
            b.vx += offsetFromCenter * (5.2 + edgeFactor * 8.5) * subDt;
            if (Math.abs(b.vy) < 120 && edgeFactor > 0.65) {
              b.vy += 320 * subDt;
            }
          }
        }

        // Clamp maximum velocity to keep tunneling impossible
        const speedSq = b.vx * b.vx + b.vy * b.vy;
        if (speedSq > MAX_BALL_SPEED * MAX_BALL_SPEED) {
          const inv = MAX_BALL_SPEED / Math.sqrt(speedSq);
          b.vx *= inv;
          b.vy *= inv;
        }

        // Integrate position
        b.x += b.vx * subDt;
        b.y += b.vy * subDt;
        b.lifeTime += subDt;

        // Wall collisions (left, right, ceiling)
        if (b.x - b.radius < PLAY_LEFT) {
          b.x = PLAY_LEFT + b.radius;
          b.vx = Math.abs(b.vx) * WALL_RESTITUTION;
          if (b.vx < 55) b.vx = 55;
          cb.onWallHit(b, PLAY_LEFT, b.y);
        } else if (b.x + b.radius > PLAY_RIGHT) {
          b.x = PLAY_RIGHT - b.radius;
          b.vx = -Math.abs(b.vx) * WALL_RESTITUTION;
          if (b.vx > -55) b.vx = -55;
          cb.onWallHit(b, PLAY_RIGHT, b.y);
        }

        if (b.y - b.radius < PLAY_TOP) {
          b.y = PLAY_TOP + b.radius;
          b.vy = Math.abs(b.vy) * 0.72;
          cb.onWallHit(b, b.x, PLAY_TOP);
        }

        // Hexa-Centinela orbital mini-shields collision (+50% charge bounce!)
        if (boss.orbitalShields.length > 0 && b.y < boss.y + boss.radius + 54 && b.lastShieldCooldown <= 0) {
          for (let shIdx = 0; shIdx < boss.orbitalShields.length; shIdx++) {
            const sh = boss.orbitalShields[shIdx];
            const sx = boss.x + Math.cos(sh.angle) * sh.orbitRadius;
            const sy = boss.y + Math.sin(sh.angle) * sh.orbitRadius;
            const dx = b.x - sx;
            const dy = b.y - sy;
            const minDist = b.radius + sh.radius;
            const distSq = dx * dx + dy * dy;
            if (distSq < minDist * minDist && distSq > 0.0001) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = sx + nx * (minDist + 1);
              b.y = sy + ny * (minDist + 1);
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                b.vx -= (1 + 0.92) * vn * nx;
                b.vy -= (1 + 0.92) * vn * ny;
              }
              if (b.vy < 140) b.vy = 190;
              b.lastShieldCooldown = 0.09;
              cb.onOrbitalShieldHit(b, shIdx, sx + nx * sh.radius, sy + ny * sh.radius);
              break;
            }
          }
        }

        // Direct collision with Boss Core (e.g., when catapulted up by REBOTE!)
        if (b.y < boss.y + boss.radius + b.radius + 8 && b.vy < 0) {
          const dx = b.x - boss.x;
          const dy = b.y - boss.y;
          const minDist = b.radius + boss.radius;
          const distSq = dx * dx + dy * dy;
          if (distSq < minDist * minDist && distSq > 0.0001) {
            const dist = Math.sqrt(distSq);
            const nx = dx / dist;
            const ny = dy / dist;
            b.x = boss.x + nx * (minDist + 1);
            b.y = boss.y + ny * (minDist + 1);

            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              b.vx -= (1 + 0.85) * vn * nx;
              b.vy -= (1 + 0.85) * vn * ny;
              if (b.vy < 140) b.vy = 185;
              cb.onBossDirectHit(b, boss.x + nx * boss.radius, boss.y + ny * boss.radius);
            }
          }
        }

        // Peg collisions
        for (let p = 0; p < pegs.length; p++) {
          const peg = pegs[p];
          if (!peg.alive) continue;
          if (b.lastHitPegId === peg.id && b.lastHitCooldown > 0) continue;

          const dx = b.x - peg.x;
          const dy = b.y - peg.y;
          const minDist = b.radius + peg.radius;
          const distSq = dx * dx + dy * dy;

          if (distSq < minDist * minDist) {
            const dist = Math.max(0.001, Math.sqrt(distSq));
            const nx = dx / dist;
            const ny = dy / dist;
            const impactX = peg.x + nx * peg.radius;
            const impactY = peg.y + ny * peg.radius;

            const isGhostPass =
              b.isGhostCapable &&
              options.ghostChance > 0 &&
              Math.random() < options.ghostChance;

            if (!isGhostPass) {
              // Resolve penetration
              const overlap = minDist - dist;
              b.x += nx * (overlap + 0.25);
              b.y += ny * (overlap + 0.25);

              // Reflect velocity with lively arcade restitution
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                // Slightly crispier bounce on upper-hemisphere impacts for tactile pinball rhythm
                const rest = ny < -0.25 ? PEG_RESTITUTION + 0.05 : PEG_RESTITUTION;
                b.vx -= (1 + rest) * vn * nx;
                b.vy -= (1 + rest) * vn * ny;

                // Ensure energetic arcade bounce speed (never sluggish/dead)
                const newSpeed = Math.hypot(b.vx, b.vy);
                if (newSpeed < MIN_PEG_BOUNCE_SPEED) {
                  const boost = MIN_PEG_BOUNCE_SPEED / Math.max(1, newSpeed);
                  b.vx *= boost;
                  b.vy *= boost;
                }

                // Crisp lateral deflection if hitting dead-center top of a peg
                if (Math.abs(nx) < 0.09 && ny < -0.88) {
                  b.vx += (Math.random() < 0.5 ? -1 : 1) * 76;
                }
              }
            }

            b.lastHitPegId = peg.id;
            b.lastHitCooldown = isGhostPass ? 0.085 : 0.025;
            cb.onPegHit(b, peg, impactX, impactY, isGhostPass);
          }
        }

        // Bottom slot divider pins with anti-stall slide & edge funneling
        if (b.y + b.radius >= SLOT_TOP - DIVIDER_PIN_RADIUS - 2) {
          for (let d = 0; d < dividerXs.length; d++) {
            const pinX = dividerXs[d];
            const pinY = SLOT_TOP + 2;
            const dx = b.x - pinX;
            const dy = b.y - pinY;
            const minDist = b.radius + DIVIDER_PIN_RADIUS;
            const distSq = dx * dx + dy * dy;
            if (distSq < minDist * minDist && distSq > 0.0001) {
              const dist = Math.sqrt(distSq);
              const nx = dx / dist;
              const ny = dy / dist;
              b.x = pinX + nx * (minDist + 0.35);
              b.y = pinY + ny * (minDist + 0.35);
              const vn = b.vx * nx + b.vy * ny;
              if (vn < 0) {
                b.vx -= (1 + DIVIDER_RESTITUTION) * vn * nx;
                b.vy -= (1 + DIVIDER_RESTITUTION) * vn * ny;
              }
              // Decisive slide off pin apex so a ball can never bounce repeatedly on a divider
              const slideDir = Math.abs(dx) < 0.6 ? (b.vx >= 0 ? 1 : -1) : dx > 0 ? 1 : -1;
              if (Math.abs(b.vx) < 110) {
                b.vx = slideDir * 115;
              }
              if (b.vy < 0) {
                b.vy *= 0.45;
              }
            }
          }
        }

        // Collector slot entry check
        if (b.y >= SLOT_TOP + 16) {
          const playableW = PLAY_RIGHT - PLAY_LEFT;
          const idx = Math.max(
            0,
            Math.min(
              SLOT_COUNT - 1,
              Math.floor(((b.x - PLAY_LEFT) / playableW) * SLOT_COUNT)
            )
          );
          const slot = slots[idx];
          if (slot) {
            cb.onSlotEnter(b, slot);
          }
        }
      }

      // Ball-to-ball soft elastic separation (keeps dense cascades juicy without freezing)
      this.resolveBallCollisions(balls);
    }

    // Per-frame anti-stuck watchdog & trail recording
    for (let i = 0; i < balls.length; i++) {
      const b = balls[i];
      if (!b.alive) continue;

      const speed = Math.hypot(b.vx, b.vy);
      if (speed < WATCHDOG_SPEED) {
        b.lowSpeedTimer += dt;
        if (b.lowSpeedTimer >= WATCHDOG_TIME) {
          // Automatic lateral + slight upward rescue impulse
          const dir = b.x < BOARD_W * 0.5 ? 1 : -1;
          b.vx = dir * (165 + Math.random() * 65);
          b.vy = -105 - Math.random() * 35;
          b.lowSpeedTimer = 0;
          cb.onWatchdogKick(b);
        }
      } else {
        b.lowSpeedTimer = Math.max(0, b.lowSpeedTimer - dt * 2.5);
      }

      // Record luminous trail point
      b.trail.push({ x: b.x, y: b.y, alpha: 1 });
      const maxTrail = b.isSupernova ? 16 : b.isHeavy ? 14 : 11;
      if (b.trail.length > maxTrail) {
        b.trail.shift();
      }
      for (let t = 0; t < b.trail.length; t++) {
        b.trail[t].alpha = (t + 1) / b.trail.length;
      }
    }
  }

  private resolveBallCollisions(balls: Ball[]): void {
    const n = balls.length;
    if (n < 2) return;

    for (let i = 0; i < n; i++) {
      const a = balls[i];
      if (!a.alive) continue;
      for (let j = i + 1; j < n; j++) {
        const b = balls[j];
        if (!b.alive) continue;

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = a.radius + b.radius;
        const distSq = dx * dx + dy * dy;
        if (distSq < minDist * minDist && distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const ny = dy / dist;
          const overlap = (minDist - dist) * 0.5;

          a.x -= nx * overlap;
          a.y -= ny * overlap;
          b.x += nx * overlap;
          b.y += ny * overlap;

          const rvx = b.vx - a.vx;
          const rvy = b.vy - a.vy;
          const velAlongNormal = rvx * nx + rvy * ny;
          if (velAlongNormal < 0) {
            const impulse = (-(1 + BALL_RESTITUTION) * velAlongNormal) * 0.5;
            a.vx -= impulse * nx;
            a.vy -= impulse * ny;
            b.vx += impulse * nx;
            b.vy += impulse * ny;
          }
        }
      }
    }
  }

  private getDividerPins(slots: CollectorSlot[]): number[] {
    const xs: number[] = [];
    for (let i = 1; i < slots.length; i++) {
      xs.push(slots[i].x);
    }
    return xs;
  }

  /**
   * Simulates the true launch trajectory (including gravity, wall bounce, and first peg bounce)
   * so the aiming reticle gives the player genuine Peglin-grade tactical control.
   */
  public predictTrajectory(
    originX: number,
    originY: number,
    angle: number,
    pegs: Peg[],
    magnetStrength: number,
    vortexActive = false
  ): TrajectoryResult {
    const points: Vec2[] = [];
    const corruptedPegs = vortexActive
      ? pegs.filter((p) => p.alive && p.type === 'corrupted')
      : [];
    let x = originX;
    let y = originY;
    let vx = Math.cos(angle) * LAUNCH_SPEED;
    let vy = Math.sin(angle) * LAUNCH_SPEED;
    let impactPoint: Vec2 | null = null;
    let bounces = 0;

    const simDt = 1 / 120;
    const maxSteps = 135;

    for (let step = 0; step < maxSteps; step++) {
      vy += GRAVITY * simDt;
      if (magnetStrength > 0 && y > 240) {
        vx += (BOARD_W * 0.5 - x) * magnetStrength * simDt;
      }
      if (corruptedPegs.length > 0 && y > 235 && y < SLOT_TOP - 25) {
        let nearest: Peg | null = null;
        let bestDistSq = 185 * 185;
        for (let c = 0; c < corruptedPegs.length; c++) {
          const cp = corruptedPegs[c];
          const dx = cp.x - x;
          const dy = cp.y - y;
          const dSq = dx * dx + dy * dy;
          if (dSq < bestDistSq && dSq > 400) {
            bestDistSq = dSq;
            nearest = cp;
          }
        }
        if (nearest) {
          const dist = Math.sqrt(bestDistSq);
          const pull = (1 - dist / 185) * 290;
          vx += ((nearest.x - x) / dist) * pull * simDt;
          vy += ((nearest.y - y) / dist) * pull * 0.45 * simDt;
        }
      }
      x += vx * simDt;
      y += vy * simDt;

      // Wall bounce
      if (x - BALL_RADIUS < PLAY_LEFT) {
        x = PLAY_LEFT + BALL_RADIUS;
        vx = Math.abs(vx) * WALL_RESTITUTION;
      } else if (x + BALL_RADIUS > PLAY_RIGHT) {
        x = PLAY_RIGHT - BALL_RADIUS;
        vx = -Math.abs(vx) * WALL_RESTITUTION;
      }

      if (step % 3 === 0) {
        points.push({ x, y });
      }

      // Check first peg collision to show clean post-bounce vector preview
      if (bounces === 0) {
        for (let p = 0; p < pegs.length; p++) {
          const peg = pegs[p];
          if (!peg.alive) continue;
          const dx = x - peg.x;
          const dy = y - peg.y;
          const minDist = BALL_RADIUS + peg.radius;
          if (dx * dx + dy * dy <= minDist * minDist) {
            const dist = Math.max(0.001, Math.hypot(dx, dy));
            const nx = dx / dist;
            const ny = dy / dist;
            x = peg.x + nx * (minDist + 0.5);
            y = peg.y + ny * (minDist + 0.5);
            impactPoint = { x, y };
            points.push({ x, y });
            const vn = vx * nx + vy * ny;
            if (vn < 0) {
              vx -= (1 + PEG_RESTITUTION) * vn * nx;
              vy -= (1 + PEG_RESTITUTION) * vn * ny;
            }
            bounces = 1;
            break;
          }
        }
      } else {
        // Show 18 more steps after first bounce for clear tactical read
        if (points.length > 36) break;
      }

      if (y > SLOT_TOP) break;
    }

    return { points, impactPoint };
  }
}
