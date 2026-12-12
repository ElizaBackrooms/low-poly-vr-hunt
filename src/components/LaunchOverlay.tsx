import React from 'react';
import { Award, Download, Play, Volume2, VolumeX } from 'lucide-react';
import type { BiomeId, BowPhysicsMode, GameConfig, GameModeId, LedgerState } from '../types/game';
import { BIOME_META, MODE_META, PHYSICS_META } from '../types/game';

interface LaunchOverlayProps {
  config: GameConfig;
  ledger: LedgerState;
  onChangeConfig: (patch: Partial<GameConfig>) => void;
  onPlay: () => void;
  onOpenQuestExport: () => void;
  onOpenTrophies: () => void;
}

const BIOMES: BiomeId[] = ['autumn', 'winter'];
const MODES: GameModeId[] = ['freeroam', 'contracts', 'waves', 'range'];
const PHYSICS: BowPhysicsMode[] = ['realistic', 'arcade'];

export const LaunchOverlay: React.FC<LaunchOverlayProps> = ({
  config,
  ledger,
  onChangeConfig,
  onPlay,
  onOpenQuestExport,
  onOpenTrophies,
}) => {
  const accent = BIOME_META[config.biome].accentHex;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 md:p-8">
      {/* Clean 3-zone top bar */}
      <header className="pointer-events-auto flex items-center justify-between gap-6">
        <div className="font-display text-2xl font-bold tracking-wider text-[#F4EFE6] whitespace-nowrap shrink-0 drop-shadow">
          TIMBERLINE VR
        </div>

        <nav className="hidden items-center gap-6 text-sm font-medium text-[#F4EFE6]/85 md:flex">
          <button
            type="button"
            onClick={onOpenQuestExport}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Meta Quest APK Source
          </button>
          <button
            type="button"
            onClick={onOpenTrophies}
            className="transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Trophy Ledger ({ledger.totalHits})
          </button>
          <button
            type="button"
            onClick={() => onChangeConfig({ muted: !config.muted })}
            className="inline-flex items-center gap-1.5 transition-colors hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {config.muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            {config.muted ? 'Audio Muted' : 'Audio On'}
          </button>
        </nav>

        <button
          type="button"
          onClick={onOpenQuestExport}
          className="inline-flex items-center gap-2 rounded-lg border border-[#F4EFE6]/20 bg-[#0F1412]/90 px-4 py-2 text-xs font-semibold text-[#F4EFE6] transition-colors hover:bg-[#1A221F] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="h-3.5 w-3.5" />
          Export Quest App (.zip)
        </button>
      </header>

      {/* Main bottom-left grounded setup panel leaving right & upper 3D biome open */}
      <div className="pointer-events-auto max-w-xl rounded-xl border border-[#F4EFE6]/15 bg-[#0F1412]/92 p-6 shadow-2xl">
        <div className="text-xs font-medium text-[#9CA8A1]">
          Native Meta Quest OpenXR App · Live 3D Playtest Simulator
        </div>
        <h1 className="mt-1 font-display text-4xl font-bold leading-tight tracking-wide text-[#F4EFE6] [text-wrap:balance]">
          Low-Poly First-Person Bow Hunting
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-[#B9C3BD]">
          Playtest both biomes, all four hunting modes, and dual bow ballistics live here, then download the native
          Godot 4 OpenXR Android project to compile and install your standalone Meta Quest APK.
        </p>

        {/* Biome Switcher */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs text-[#9CA8A1]">
            <span className="font-medium text-[#F4EFE6]">Hunting Biome</span>
            <span>{BIOME_META[config.biome].elevationLabel}</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {BIOMES.map((b) => {
              const active = config.biome === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => onChangeConfig({ biome: b })}
                  style={active ? { borderColor: BIOME_META[b].accentHex } : undefined}
                  className={`rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1A2420] text-[#F4EFE6]'
                      : 'border-[#F4EFE6]/12 bg-[#141B18] text-[#9CA8A1] hover:border-[#F4EFE6]/25 hover:text-[#F4EFE6]'
                  }`}
                >
                  <div className="text-sm font-semibold">{BIOME_META[b].name}</div>
                  <div className="mt-0.5 line-clamp-1 text-xs text-[#9CA8A1]">{BIOME_META[b].subtitle}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 4 Gameplay Modes */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#F4EFE6]">Gameplay Mode</span>
            <span className="text-[#9CA8A1]">Best: {ledger.bestScores[config.mode].toLocaleString()}</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MODES.map((m) => {
              const active = config.mode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => onChangeConfig({ mode: m })}
                  style={active ? { borderColor: accent } : undefined}
                  className={`rounded-lg border px-2.5 py-2 text-center text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#1A2420] text-[#F4EFE6]'
                      : 'border-[#F4EFE6]/12 bg-[#141B18] text-[#9CA8A1] hover:border-[#F4EFE6]/25 hover:text-[#F4EFE6]'
                  }`}
                >
                  {MODE_META[m].shortName}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-[#9CA8A1]">{MODE_META[config.mode].description}</p>
        </div>

        {/* Bow Physics Toggle */}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#F4EFE6]">Bow Physics & Aiming</span>
            <span className="text-[#9CA8A1]">Press B in-game to switch anytime</span>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {PHYSICS.map((p) => {
              const active = config.physics === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => onChangeConfig({ physics: p })}
                  style={active ? { borderColor: accent } : undefined}
                  className={`rounded-lg border px-3.5 py-2 text-left transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1A2420] text-[#F4EFE6]'
                      : 'border-[#F4EFE6]/12 bg-[#141B18] text-[#9CA8A1] hover:border-[#F4EFE6]/25 hover:text-[#F4EFE6]'
                  }`}
                >
                  <div className="text-xs font-semibold">{PHYSICS_META[p].name}</div>
                  <div className="mt-0.5 line-clamp-1 text-[11px] text-[#9CA8A1]">{PHYSICS_META[p].description}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primary CTA Row */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onPlay}
            style={{ backgroundColor: accent }}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-bold text-[#0F1412] transition-opacity hover:opacity-90 whitespace-nowrap cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            Play Live 3D Simulator
          </button>

          <button
            type="button"
            onClick={onOpenTrophies}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4EFE6]/15 bg-[#141B18] px-3.5 py-2.5 text-xs font-semibold text-[#F4EFE6] transition-colors hover:bg-[#1D2723] whitespace-nowrap shrink-0 cursor-pointer md:hidden"
          >
            <Award className="h-4 w-4" />
            Trophies
          </button>
        </div>

        <div className="mt-3 text-[11px] text-[#9CA8A1]">
          Desktop Controls: Click & Hold Left Mouse (or Space) to Draw · Release to Fire · WASD Move · C Crouch · Right-Click Zoom · B Switch Physics
        </div>
      </div>
    </div>
  );
};
