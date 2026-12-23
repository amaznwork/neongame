import { useEffect, useRef, useState } from 'react';
import { GameController } from './game/GameController';
import type { HudSnapshot } from './game/types';
import { GameOverModal } from './ui/GameOverModal';
import { RelicBar } from './ui/RelicBar';
import { RelicDraftModal } from './ui/RelicDraftModal';
import { TitleOverlay } from './ui/TitleOverlay';
import { TopHud } from './ui/TopHud';
import { UpgradesModal } from './ui/UpgradesModal';

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [controller] = useState(() => new GameController());
  const [hud, setHud] = useState<HudSnapshot>(() => controller.getSnapshot());
  const [showUpgrades, setShowUpgrades] = useState(false);

  useEffect(() => {
    const unsub = controller.subscribe(setHud);
    const canvas = canvasRef.current;
    const detach = canvas ? controller.attach(canvas) : undefined;
    return () => {
      unsub();
      detach?.();
    };
  }, [controller]);

  return (
    <main className="arcade-shell">
      <section className="arcade-cabinet" aria-label="NEON DROP Tablero">
        <canvas ref={canvasRef} className="game-canvas" />

        <TopHud
          hud={hud}
          onCycleSpeed={() => controller.cycleSpeed()}
          onToggleMute={() => controller.toggleMute()}
        />

        {hud.phase !== 'TITLE' && hud.relics.length > 0 && (
          <RelicBar relics={hud.relics} />
        )}

        {hud.bannerText && hud.phase !== 'TITLE' && (
          <div
            className={`phase-banner ${hud.bannerFading ? 'phase-banner--fading' : ''}`}
            style={{
              borderColor: `${hud.bannerColor}88`,
              color: hud.bannerColor,
              boxShadow: `0 0 20px ${hud.bannerColor}33`,
            }}
          >
            {hud.bannerText}
          </div>
        )}

        {hud.phase === 'AIMING' && !hud.hasFiredFirstShot && !hud.bannerText && (
          <div className="aim-prompt" aria-hidden="true">
            DESLIZA ABAJO · SUELTA PARA DISPARAR
          </div>
        )}

        {hud.phase === 'TITLE' && !showUpgrades && (
          <TitleOverlay
            save={hud.save}
            onPlay={() => controller.startNewRun()}
            onOpenUpgrades={() => setShowUpgrades(true)}
          />
        )}

        {hud.phase === 'RELIC_PICK' && (
          <RelicDraftModal
            waveCleared={hud.wave}
            draft={hud.relicDraft}
            owned={hud.relics}
            onSelect={(id) => controller.selectRelic(id)}
          />
        )}

        {hud.phase === 'GAME_OVER' && hud.runSummary && !showUpgrades && (
          <GameOverModal
            summary={hud.runSummary}
            save={hud.save}
            onRetry={() => controller.startNewRun()}
            onOpenUpgrades={() => setShowUpgrades(true)}
            onTitle={() => controller.returnToTitle()}
          />
        )}

        {showUpgrades && (
          <UpgradesModal
            save={hud.save}
            onBuy={(id) => controller.purchaseUpgrade(id)}
            onClose={() => setShowUpgrades(false)}
          />
        )}
      </section>
    </main>
  );
}
