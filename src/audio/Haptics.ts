/**
 * Safe tactile haptics wrapper around navigator.vibrate with silent fallback
 * on unsupported devices (iOS Safari, desktop browsers, muted/restricted contexts).
 */
class Haptics {
  private lastShortTime = 0;

  private canVibrate(): boolean {
    return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
  }

  /** Ultra-short 8ms pulse for bombs and electric arcs (throttled so cascades feel crisp). */
  public pulseShort(): void {
    if (!this.canVibrate()) return;
    const now = performance.now();
    if (now - this.lastShortTime < 45) return;
    this.lastShortTime = now;
    try {
      navigator.vibrate(8);
    } catch {
      // silent fallback
    }
  }

  /** Stronger 20ms impact pulse for breaking boss shield or defeating a boss. */
  public pulseHeavy(): void {
    if (!this.canVibrate()) return;
    try {
      navigator.vibrate(20);
    } catch {
      // silent fallback
    }
  }

  /** Subtle 5ms UI tick when entering cancel zone or releasing shot. */
  public pulseTick(): void {
    if (!this.canVibrate()) return;
    try {
      navigator.vibrate(5);
    } catch {
      // silent fallback
    }
  }
}

export const haptics = new Haptics();
