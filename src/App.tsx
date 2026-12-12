/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GameHUD } from './components/GameHUD';
import { LaunchOverlay } from './components/LaunchOverlay';
import { QuestExportModal } from './components/QuestExportModal';
import { TrophyLedgerModal } from './components/TrophyLedgerModal';
import { TimberlineEngine } from './game/TimberlineEngine';
import type { GameConfig, GameModeId, LedgerState, TelemetrySnapshot, TrophyEntry } from './types/game';
import {
  LEDGER_STORAGE_KEY,
  createDefaultLedger,
  loadConfig,
  loadLedger,
  sanitizeConfig,
  saveConfig,
  saveLedger,
} from './types/game';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  isPlaying: false,
  isPointerLocked: false,
  isGameOver: false,
  gameOverReason: '',
  score: 0,
  arrowsFired: 0,
  hits: 0,
  vitalHits: 0,
  streak: 0,
  drawPercent: 0,
  isCrouching: false,
  windSpeed: 2.5,
  windAngleDeg: 35,
  playerYawDeg: 0,
  playerHealth: 100,
  maxHealth: 100,
  waveNumber: 1,
  predatorsRemaining: 0,
  timeRemaining: 180,
  contractsCompleted: 0,
  activeContract: null,
  lastShot: null,
  damageFlash: 0,
  rangeBestShot: 0,
};

function TimberlineAppShell() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TimberlineEngine | null>(null);

  const [config, setConfig] = useState<GameConfig>(() => loadConfig());
  const [ledger, setLedger] = useState<LedgerState>(() => loadLedger());
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [showQuestExport, setShowQuestExport] = useState(false);
  const [showTrophies, setShowTrophies] = useState(false);
  const [contextLost, setContextLost] = useState(false);

  const initialConfigRef = useRef<GameConfig>(config);
  const hasMountedConfigEffect = useRef(false);
  const hasMountedLedgerEffect = useRef(false);

  // Pure state updaters (StrictMode safe — no side effects inside setState callbacks)
  const handleTrophy = useCallback((entry: TrophyEntry) => {
    setLedger((prev) => ({
      ...prev,
      longestShotMeters: Math.max(prev.longestShotMeters, entry.distanceM),
      totalVitalHits: prev.totalVitalHits + (entry.hitZone === 'vital' || entry.hitZone === 'bullseye' ? 1 : 0),
      totalHits: prev.totalHits + 1,
      trophies: [entry, ...prev.trophies].slice(0, 40),
    }));
  }, []);

  const handleModeScore = useCallback((mode: GameModeId, score: number, wave: number) => {
    setLedger((prev) => {
      const nextBest = Math.max(prev.bestScores[mode], score);
      const nextWave = Math.max(prev.bestWave, wave);
      if (nextBest === prev.bestScores[mode] && nextWave === prev.bestWave) return prev;
      return {
        ...prev,
        bestScores: { ...prev.bestScores, [mode]: nextBest },
        bestWave: nextWave,
      };
    });
  }, []);

  // Persist config and push updates to WebGL engine outside state updaters
  useEffect(() => {
    saveConfig(config);
    if (!hasMountedConfigEffect.current) {
      hasMountedConfigEffect.current = true;
      return;
    }
    engineRef.current?.updateConfig(config);
  }, [config]);

  // Persist sanitized ledger outside state updaters
  useEffect(() => {
    if (!hasMountedLedgerEffect.current) {
      hasMountedLedgerEffect.current = true;
      return;
    }
    saveLedger(ledger);
  }, [ledger]);

  // Cross-tab trophy ledger sync
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LEDGER_STORAGE_KEY) {
        setLedger(loadLedger());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  // Pause active hunting simulation while modals are open
  const isModalOpen = showQuestExport || showTrophies;
  useEffect(() => {
    engineRef.current?.setModalPaused(isModalOpen);
  }, [isModalOpen]);

  // Mount WebGL engine once inside isolated ref container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new TimberlineEngine(mountEl, initialConfigRef.current, {
      onTelemetry: (snap) => setTelemetry(snap),
      onTrophy: handleTrophy,
      onModeScore: handleModeScore,
      onPhysicsShortcut: (nextPhysics) => {
        setConfig((prev) => (prev.physics === nextPhysics ? prev : { ...prev, physics: nextPhysics }));
      },
      onContextLost: () => setContextLost(true),
      onContextRestored: () => setContextLost(false),
    });

    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleModeScore, handleTrophy]);

  const updateConfig = useCallback((patch: Partial<GameConfig>) => {
    setConfig((prev) => sanitizeConfig({ ...prev, ...patch }));
  }, []);

  const handlePlay = useCallback(() => {
    setShowQuestExport(false);
    setShowTrophies(false);
    engineRef.current?.startSession();
  }, []);

  const handlePauseToMenu = useCallback(() => {
    engineRef.current?.pauseToMenu();
  }, []);

  const handleResetLedger = useCallback(() => {
    setLedger(createDefaultLedger());
  }, []);

  const openQuestExport = useCallback(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setShowTrophies(false);
    setShowQuestExport(true);
  }, []);

  const openTrophies = useCallback(() => {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
    setShowQuestExport(false);
    setShowTrophies(true);
  }, []);

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#0F1412]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="fixed inset-0 h-full w-full" />

      {/* Graceful WebGL Context Lost Banner */}
      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F1412]/95 p-6 text-center">
          <div className="max-w-sm rounded-xl border border-[#F4EFE6]/15 bg-[#151D1A] p-6">
            <h2 className="font-display text-2xl font-bold text-[#F4EFE6]">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-[#9CA8A1]">
              WebGL rendering was interrupted by the browser. Reload the preview or export the native Meta Quest project.
            </p>
          </div>
        </div>
      )}

      {/* Wilderness Launch Menu vs Active Play HUD */}
      {!telemetry.isPlaying ? (
        <LaunchOverlay
          config={config}
          ledger={ledger}
          onChangeConfig={updateConfig}
          onPlay={handlePlay}
          onOpenQuestExport={openQuestExport}
          onOpenTrophies={openTrophies}
        />
      ) : (
        <GameHUD
          config={config}
          telemetry={telemetry}
          isModalOpen={isModalOpen}
          onChangeConfig={updateConfig}
          onPauseToMenu={handlePauseToMenu}
          onRestart={handlePlay}
          onClearArrows={() => engineRef.current?.clearArrows()}
          onOpenQuestExport={openQuestExport}
          onOpenTrophies={openTrophies}
        />
      )}

      {/* Native Meta Quest Project Inspector & ZIP Exporter Modal */}
      {showQuestExport && <QuestExportModal config={config} onClose={() => setShowQuestExport(false)} />}

      {/* Persistent Local Trophy Ledger Modal */}
      {showTrophies && (
        <TrophyLedgerModal
          ledger={ledger}
          onReset={handleResetLedger}
          onClose={() => setShowTrophies(false)}
        />
      )}
    </main>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <TimberlineAppShell />
    </ErrorBoundary>
  );
}
