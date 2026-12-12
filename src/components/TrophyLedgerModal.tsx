import React, { useEffect } from 'react';
import { Trash2, X } from 'lucide-react';
import type { GameModeId, LedgerState } from '../types/game';
import { BIOME_META, MODE_META, PHYSICS_META } from '../types/game';

interface TrophyLedgerModalProps {
  ledger: LedgerState;
  onReset: () => void;
  onClose: () => void;
}

const MODES: GameModeId[] = ['freeroam', 'contracts', 'waves', 'range'];

export const TrophyLedgerModal: React.FC<TrophyLedgerModalProps> = ({ ledger, onReset, onClose }) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D0B]/85 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Hunting Trophy Ledger"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#F4EFE6]/15 bg-[#121816] text-[#F4EFE6] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#F4EFE6]/12 px-6 py-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#F4EFE6]">Trophy Ledger</h2>
            <p className="mt-0.5 text-xs text-[#9CA8A1]">
              Saved locally across hunting sessions · Longest Shot, Vital Hits & Mode Records
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#F4EFE6]/15 px-3 py-1.5 text-xs font-medium text-[#9CA8A1] transition-colors hover:border-red-500/40 hover:text-red-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear Records
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close trophy ledger"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#F4EFE6]/15 text-[#9CA8A1] transition-colors hover:bg-[#F4EFE6]/10 hover:text-[#F4EFE6] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI strip */}
        <div className="grid grid-cols-2 gap-4 border-b border-[#F4EFE6]/10 bg-[#0D1210] px-6 py-4 sm:grid-cols-4">
          <div>
            <div className="text-xs text-[#9CA8A1]">Longest Shot</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#F4EFE6]">
              {ledger.longestShotMeters}m
            </div>
          </div>
          <div>
            <div className="text-xs text-[#9CA8A1]">Vital Hits</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#F4EFE6]">
              {ledger.totalVitalHits}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#9CA8A1]">Total Targets</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#F4EFE6]">
              {ledger.totalHits}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#9CA8A1]">Best Wave</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#F4EFE6]">
              {ledger.bestWave > 0 ? `Wave ${ledger.bestWave}` : '—'}
            </div>
          </div>
        </div>

        {/* Mode High Scores */}
        <div className="grid grid-cols-2 gap-3 border-b border-[#F4EFE6]/10 px-6 py-4 sm:grid-cols-4">
          {MODES.map((m) => (
            <div key={m} className="rounded-lg bg-[#18211E] px-3.5 py-2.5">
              <div className="text-xs text-[#9CA8A1]">{MODE_META[m].shortName}</div>
              <div className="mt-0.5 font-mono-tabular text-lg font-semibold text-[#F4EFE6]">
                {ledger.bestScores[m].toLocaleString()}
              </div>
            </div>
          ))}
        </div>

        {/* Recent Trophies Table */}
        <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
          <h3 className="text-xs font-semibold text-[#9CA8A1]">Recent Logged Shots</h3>
          {ledger.trophies.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#9CA8A1]">
              No trophies logged yet. Draw your bow in any hunting mode to record your best shots.
            </div>
          ) : (
            <div className="mt-3 divide-y divide-[#F4EFE6]/8">
              {ledger.trophies.map((entry) => (
                <div key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-[#F4EFE6]">{entry.species}</div>
                    <div className="mt-0.5 text-xs text-[#9CA8A1]">
                      {BIOME_META[entry.biome].name} · {MODE_META[entry.mode].shortName} ·{' '}
                      {PHYSICS_META[entry.physics].shortName}
                    </div>
                  </div>
                  <div className="flex items-center gap-4 font-mono-tabular text-xs shrink-0">
                    <span className="text-[#9CA8A1]">{entry.distanceM}m</span>
                    <span className={entry.hitZone === 'vital' || entry.hitZone === 'bullseye' ? 'text-amber-400' : 'text-[#F4EFE6]'}>
                      {entry.hitZone === 'vital'
                        ? 'Vital'
                        : entry.hitZone === 'bullseye'
                          ? 'Bullseye'
                          : entry.hitZone === 'inner'
                            ? 'Inner'
                            : 'Body'}
                    </span>
                    <span className="min-w-[60px] text-right font-semibold text-[#F4EFE6]">+{entry.points}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
