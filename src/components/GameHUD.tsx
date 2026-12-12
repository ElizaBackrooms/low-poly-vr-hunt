import React, { useEffect, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Download,
  Home,
  RotateCcw,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import type { GameConfig, GameModeId, TelemetrySnapshot } from '../types/game';
import { BIOME_META, MODE_META, PHYSICS_META } from '../types/game';

interface GameHUDProps {
  config: GameConfig;
  telemetry: TelemetrySnapshot;
  isModalOpen: boolean;
  onChangeConfig: (patch: Partial<GameConfig>) => void;
  onPauseToMenu: () => void;
  onRestart: () => void;
  onClearArrows: () => void;
  onOpenQuestExport: () => void;
  onOpenTrophies: () => void;
}

const MODES: GameModeId[] = ['freeroam', 'contracts', 'waves', 'range'];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  config,
  telemetry,
  isModalOpen,
  onChangeConfig,
  onPauseToMenu,
  onRestart,
  onClearArrows,
  onOpenQuestExport,
  onOpenTrophies,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [visibleShotId, setVisibleShotId] = useState<number>(0);

  // Keyboard shortcut H collapses/expands the bottom utility dock
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isModalOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isModalOpen]);

  useEffect(() => {
    if (!telemetry.lastShot) return;
    setVisibleShotId(telemetry.lastShot.id);
    const id = telemetry.lastShot.id;
    const timer = window.setTimeout(() => {
      setVisibleShotId((curr) => (curr === id ? 0 : curr));
    }, 2800);
    return () => clearTimeout(timer);
  }, [telemetry.lastShot]);

  const accent = BIOME_META[config.biome].accentHex;
  const relativeWindDeg = (telemetry.windAngleDeg - telemetry.playerYawDeg + 360) % 360;
  const showShot = telemetry.lastShot && visibleShotId === telemetry.lastShot.id;

  return (
    <>
      {/* Subtle crimson damage vignette for Predator Waves */}
      {telemetry.damageFlash > 0.02 && (
        <div
          className="pointer-events-none fixed inset-0 z-10 border-[14px] border-red-600/70"
          style={{ opacity: telemetry.damageFlash }}
        />
      )}

      {/* Minimal Center Reticle & Draw Tension Ring (Zero viewport occlusion) */}
      {!telemetry.isGameOver && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative flex items-center justify-center">
            <div className="h-1.5 w-1.5 rounded-full bg-[#F4EFE6] shadow-[0_0_4px_rgba(0,0,0,0.85)]" />
            {telemetry.drawPercent > 4 && (
              <svg className="absolute h-11 w-11 -rotate-90" viewBox="0 0 44 44">
                <circle
                  cx="22"
                  cy="22"
                  r="17"
                  fill="none"
                  stroke="rgba(244,239,230,0.22)"
                  strokeWidth="2"
                />
                <circle
                  cx="22"
                  cy="22"
                  r="17"
                  fill="none"
                  stroke={config.physics === 'arcade' ? '#FBBF24' : accent}
                  strokeWidth="2.4"
                  strokeDasharray={106.8}
                  strokeDashoffset={106.8 * (1 - telemetry.drawPercent / 100)}
                />
              </svg>
            )}
          </div>
        </div>
      )}

      {/* Top Minimal Unboxed Telemetry Strip */}
      <div className="pointer-events-none fixed top-4 left-4 right-4 z-20 flex flex-wrap items-start justify-between gap-4">
        <div className="rounded-lg border border-[#F4EFE6]/14 bg-[#0F1412]/88 px-4 py-2 text-xs text-[#F4EFE6]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-base font-bold tracking-wide">{MODE_META[config.mode].shortName}</span>
            <span className="text-[#9CA8A1]">·</span>
            <span className="text-[#9CA8A1]">{BIOME_META[config.biome].name}</span>
            <span className="text-[#9CA8A1]">·</span>
            <span style={{ color: accent }} className="font-semibold">
              {PHYSICS_META[config.physics].shortName}
            </span>
            {telemetry.isCrouching && (
              <>
                <span className="text-[#9CA8A1]">·</span>
                <span className="text-emerald-300">Stealth Crouch</span>
              </>
            )}
            {isModalOpen && (
              <>
                <span className="text-[#9CA8A1]">·</span>
                <span className="text-amber-300">Paused</span>
              </>
            )}
          </div>

          {/* Mode-Specific Live Objective Line */}
          {config.mode === 'contracts' && telemetry.activeContract && (
            <div className="mt-1 flex items-center gap-2 border-t border-[#F4EFE6]/10 pt-1 text-xs">
              <span className="font-medium text-amber-300">Contract: {telemetry.activeContract.title}</span>
              <span className="font-mono-tabular text-[#9CA8A1]">
                ({telemetry.activeContract.currentCount}/{telemetry.activeContract.targetCount})
              </span>
            </div>
          )}

          {config.mode === 'waves' && (
            <div className="mt-1 flex items-center gap-3 border-t border-[#F4EFE6]/10 pt-1 text-xs">
              <span className="font-mono-tabular font-semibold text-[#F4EFE6]">Wave {telemetry.waveNumber}</span>
              <span className="text-[#9CA8A1]">·</span>
              <span className="font-mono-tabular text-[#9CA8A1]">{telemetry.predatorsRemaining} predators active</span>
              <span className="text-[#9CA8A1]">·</span>
              <span className={`font-mono-tabular font-semibold ${telemetry.playerHealth <= 35 ? 'text-red-400' : 'text-emerald-300'}`}>
                HP {telemetry.playerHealth}/{telemetry.maxHealth}
              </span>
            </div>
          )}

          {config.mode === 'range' && (
            <div className="mt-1 border-t border-[#F4EFE6]/10 pt-1 text-xs text-[#9CA8A1]">
              Targets at 15m, 30m, 50m + moving 22m & 38m rail silhouettes · Best Shot{' '}
              <span className="font-mono-tabular text-[#F4EFE6]">{telemetry.rangeBestShot}</span>
            </div>
          )}
        </div>

        {/* Right Telemetry Cluster: Score, Timer, Wind Vector */}
        <div className="flex items-center gap-4 rounded-lg border border-[#F4EFE6]/14 bg-[#0F1412]/88 px-4 py-2 text-xs">
          <div>
            <div className="text-[11px] text-[#9CA8A1]">Score</div>
            <div className="font-mono-tabular text-lg font-semibold text-[#F4EFE6]">
              {telemetry.score.toLocaleString()}
            </div>
          </div>

          {config.mode === 'contracts' && (
            <div className="border-l border-[#F4EFE6]/12 pl-4">
              <div className="text-[11px] text-[#9CA8A1]">Time</div>
              <div
                className={`font-mono-tabular text-lg font-semibold ${
                  telemetry.timeRemaining <= 25 ? 'text-red-400' : 'text-[#F4EFE6]'
                }`}
              >
                {formatTimer(telemetry.timeRemaining)}
              </div>
            </div>
          )}

          <div className="flex items-center gap-2 border-l border-[#F4EFE6]/12 pl-4">
            <Wind className="h-4 w-4 text-[#9CA8A1]" />
            <div>
              <div className="text-[11px] text-[#9CA8A1]">Wind</div>
              <div className="flex items-center gap-1.5 font-mono-tabular text-sm font-semibold text-[#F4EFE6]">
                <span>{telemetry.windSpeed.toFixed(1)} m/s</span>
                <span
                  aria-label="Wind direction"
                  className="inline-block text-xs"
                  style={{ transform: `rotate(${relativeWindDeg}deg)` }}
                >
                  ↑
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Transient Shot Confirmation Banner */}
      {showShot && telemetry.lastShot && (
        <div className="pointer-events-none fixed top-24 left-1/2 z-20 -translate-x-1/2 rounded-lg border border-[#F4EFE6]/16 bg-[#0F1412]/92 px-4 py-2 text-center shadow-lg">
          <div className={`font-display text-lg font-bold tracking-wide ${telemetry.lastShot.isVital ? 'text-amber-400' : 'text-[#F4EFE6]'}`}>
            {telemetry.lastShot.label}
            {telemetry.lastShot.points > 0 && (
              <span className="ml-2 font-mono-tabular text-sm">+{telemetry.lastShot.points}</span>
            )}
          </div>
          <div className="text-xs text-[#9CA8A1]">{telemetry.lastShot.detail}</div>
        </div>
      )}

      {/* Subtle Pointer-Lock Hint cleanly docked above controls with zero top-HUD overlap */}
      {!telemetry.isPointerLocked && !telemetry.isGameOver && !isModalOpen && !showShot && (
        <div
          className={`pointer-events-none fixed left-1/2 z-20 -translate-x-1/2 rounded-md border border-[#F4EFE6]/10 bg-[#0F1412]/82 px-3 py-1 text-center text-xs text-[#9CA8A1] whitespace-nowrap max-w-[92vw] truncate ${
            dockCollapsed ? 'bottom-14' : 'bottom-28 sm:bottom-24'
          }`}
        >
          Click the 3D scene to lock aim & draw bow · Hold Left-Click or Space to draw · Esc to release cursor
        </div>
      )}

      {/* Game Over Modal (Predator Waves or Timed Contracts finish) */}
      {telemetry.isGameOver && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#090D0B]/80 p-4">
          <div className="w-full max-w-md rounded-xl border border-[#F4EFE6]/16 bg-[#121816] p-6 text-center shadow-2xl">
            <div className="text-xs font-medium text-[#9CA8A1]">{MODE_META[config.mode].name} Complete</div>
            <h2 className="mt-1 font-display text-3xl font-bold text-[#F4EFE6]">{telemetry.gameOverReason}</h2>
            <div className="mt-5 grid grid-cols-3 gap-3 rounded-lg bg-[#0D1210] p-4">
              <div>
                <div className="text-xs text-[#9CA8A1]">Score</div>
                <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-[#F4EFE6]">
                  {telemetry.score.toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9CA8A1]">Hits</div>
                <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-[#F4EFE6]">
                  {telemetry.hits}/{telemetry.arrowsFired}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#9CA8A1]">Vital Hits</div>
                <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-amber-400">
                  {telemetry.vitalHits}
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={onRestart}
                style={{ backgroundColor: accent }}
                className="flex-1 rounded-lg px-4 py-2.5 text-sm font-bold text-[#0F1412] transition-opacity hover:opacity-90 cursor-pointer"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={onPauseToMenu}
                className="rounded-lg border border-[#F4EFE6]/15 px-4 py-2.5 text-sm font-semibold text-[#F4EFE6] transition-colors hover:bg-[#F4EFE6]/10 cursor-pointer"
              >
                Main Menu
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero left/right flank occlusion) */}
      <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 flex -translate-x-1/2 flex-col items-center">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-md border border-[#F4EFE6]/14 bg-[#0F1412]/88 px-3 py-1 text-[11px] font-medium text-[#9CA8A1] transition-colors hover:text-[#F4EFE6] cursor-pointer"
        >
          {dockCollapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          {dockCollapsed ? 'Show Controls (H)' : 'Hide Controls (H)'}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto flex max-w-[95vw] flex-wrap items-center justify-center gap-2 rounded-xl border border-[#F4EFE6]/15 bg-[#0F1412]/92 px-3 py-2 text-xs shadow-2xl">
            {/* Physics Toggle */}
            <div className="flex items-center rounded-lg bg-[#18201D] p-0.5">
              <button
                type="button"
                onClick={() => onChangeConfig({ physics: 'realistic' })}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  config.physics === 'realistic' ? 'bg-[#F4EFE6] text-[#0F1412]' : 'text-[#9CA8A1] hover:text-[#F4EFE6]'
                }`}
              >
                Realistic
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ physics: 'arcade' })}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  config.physics === 'arcade' ? 'bg-amber-400 text-[#0F1412]' : 'text-[#9CA8A1] hover:text-[#F4EFE6]'
                }`}
              >
                Arcade Arc
              </button>
            </div>

            {/* Biome Quick Switch */}
            <div className="flex items-center rounded-lg bg-[#18201D] p-0.5">
              <button
                type="button"
                onClick={() => onChangeConfig({ biome: 'autumn' })}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  config.biome === 'autumn' ? 'bg-[#D97706] text-[#0F1412] font-semibold' : 'text-[#9CA8A1] hover:text-[#F4EFE6]'
                }`}
              >
                Autumn Pine
              </button>
              <button
                type="button"
                onClick={() => onChangeConfig({ biome: 'winter' })}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  config.biome === 'winter' ? 'bg-[#38BDF8] text-[#0F1412] font-semibold' : 'text-[#9CA8A1] hover:text-[#F4EFE6]'
                }`}
              >
                Alpine Winter
              </button>
            </div>

            {/* Mode Selector */}
            <select
              aria-label="Game Mode"
              value={config.mode}
              onChange={(e) => onChangeConfig({ mode: e.target.value as GameModeId })}
              className="rounded-lg border border-[#F4EFE6]/14 bg-[#18201D] px-2.5 py-1.5 text-xs font-medium text-[#F4EFE6] outline-none cursor-pointer"
            >
              {MODES.map((m) => (
                <option key={m} value={m} className="bg-[#121816] text-[#F4EFE6]">
                  {MODE_META[m].shortName}
                </option>
              ))}
            </select>

            <div className="hidden h-5 w-px bg-[#F4EFE6]/12 sm:block" />

            {/* Utility Actions */}
            <button
              type="button"
              onClick={onClearArrows}
              title="Clear lodged arrows (R)"
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[#9CA8A1] transition-colors hover:bg-[#F4EFE6]/10 hover:text-[#F4EFE6] whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear Arrows
            </button>

            <button
              type="button"
              onClick={() => onChangeConfig({ muted: !config.muted })}
              aria-label={config.muted ? 'Unmute audio' : 'Mute audio'}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[#9CA8A1] transition-colors hover:bg-[#F4EFE6]/10 hover:text-[#F4EFE6] cursor-pointer"
            >
              {config.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={onOpenTrophies}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[#9CA8A1] transition-colors hover:bg-[#F4EFE6]/10 hover:text-[#F4EFE6] whitespace-nowrap cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              Trophies
            </button>

            <button
              type="button"
              onClick={onOpenQuestExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4EFE6]/20 bg-[#18201D] px-3 py-1.5 font-semibold text-[#F4EFE6] transition-colors hover:bg-[#232F2B] whitespace-nowrap cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Quest APK (.zip)
            </button>

            <button
              type="button"
              onClick={onPauseToMenu}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[#9CA8A1] transition-colors hover:bg-[#F4EFE6]/10 hover:text-[#F4EFE6] whitespace-nowrap cursor-pointer"
            >
              <Home className="h-3.5 w-3.5" />
              Menu
            </button>
          </div>
        )}
      </div>
    </>
  );
};
