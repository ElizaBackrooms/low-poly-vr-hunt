import React, { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Check, Copy, Download, FileCode2, FolderArchive, ShieldCheck, Terminal, X } from 'lucide-react';
import type { GameConfig } from '../types/game';
import { BIOME_META, MODE_META, PHYSICS_META } from '../types/game';
import {
  buildNativeQuestProjectFiles,
  downloadNativeQuestProjectZip,
  validateNativeQuestProjectBundle,
} from '../quest/nativeQuestProject';

interface QuestExportModalProps {
  config: GameConfig;
  onClose: () => void;
}

export const QuestExportModal: React.FC<QuestExportModalProps> = ({ config, onClose }) => {
  const files = useMemo(() => buildNativeQuestProjectFiles(config), [config]);
  const validation = useMemo(() => validateNativeQuestProjectBundle(files), [files]);
  const [selectedPath, setSelectedPath] = useState<string>(files[0]?.path ?? 'project.godot');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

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

  const selectedFile = files.find((f) => f.path === selectedPath) ?? files[0];
  const accent = BIOME_META[config.biome].accentHex;

  const handleDownload = async () => {
    setDownloading(true);
    setExportError(null);
    try {
      await downloadNativeQuestProjectZip(config);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Unable to package Quest ZIP archive.');
    } finally {
      setDownloading(false);
    }
  };

  const handleCopy = async () => {
    if (!selectedFile) return;
    try {
      await navigator.clipboard.writeText(selectedFile.content);
      setCopiedPath(selectedFile.path);
      window.setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      setExportError('Clipboard access was blocked by the browser frame. Download the ZIP archive instead.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090D0B]/85 p-4 md:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Meta Quest Native Android Project Exporter"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex h-[min(86vh,760px)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-[#F4EFE6]/15 bg-[#121816] text-[#F4EFE6] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F4EFE6]/12 px-6 py-4">
          <div className="min-w-0">
            <h2 className="font-display text-2xl font-bold tracking-wide text-[#F4EFE6]">
              Native Meta Quest Android Project
            </h2>
            <p className="mt-0.5 text-xs text-[#9CA8A1]">
              Godot 4.3+ OpenXR ARM64 APK Source · Default: {BIOME_META[config.biome].name} · {MODE_META[config.mode].shortName} ·{' '}
              {PHYSICS_META[config.physics].shortName}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading || !validation.valid}
              style={{ backgroundColor: accent }}
              className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold text-[#0F1412] transition-opacity hover:opacity-90 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="h-4 w-4" />
              {downloading ? 'Packaging ZIP...' : 'Download Quest Project (.zip)'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Quest exporter"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#F4EFE6]/15 text-[#9CA8A1] transition-colors hover:bg-[#F4EFE6]/10 hover:text-[#F4EFE6] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Optional Export Error Alert */}
        {exportError && (
          <div className="flex items-center gap-2 border-b border-red-500/30 bg-red-950/50 px-6 py-2.5 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
            <span>{exportError}</span>
          </div>
        )}

        {/* 4-Step Quest APK Build Strip */}
        <div className="grid grid-cols-1 gap-3 border-b border-[#F4EFE6]/10 bg-[#0D1210] px-6 py-3.5 text-xs sm:grid-cols-4">
          <div>
            <div className="font-mono-tabular text-[#9CA8A1]">01. Extract & Open</div>
            <div className="mt-0.5 text-[#F4EFE6]">Unzip archive and open project.godot in Godot 4.3+.</div>
          </div>
          <div>
            <div className="font-mono-tabular text-[#9CA8A1]">02. Enable Meta OpenXR</div>
            <div className="mt-0.5 text-[#F4EFE6]">Install Godot OpenXR Vendors Plugin & Android Build Template.</div>
          </div>
          <div>
            <div className="font-mono-tabular text-[#9CA8A1]">03. Compile ARM64 APK</div>
            <div className="mt-0.5 text-[#F4EFE6]">Export using the pre-configured Meta Quest Android preset.</div>
          </div>
          <div>
            <div className="font-mono-tabular text-[#9CA8A1]">04. Install on Quest</div>
            <div className="mt-0.5 font-mono-tabular text-[#F4EFE6]">adb install -r TimberlineVR-Quest.apk</div>
          </div>
        </div>

        {/* Split File Explorer + Code Viewer */}
        <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[270px_1fr]">
          {/* File list */}
          <div className="flex flex-col overflow-y-auto border-b border-[#F4EFE6]/10 bg-[#0F1512] p-3 md:border-b-0 md:border-r">
            <div className="mb-2 flex items-center justify-between gap-2 px-2 text-xs font-medium text-[#9CA8A1]">
              <span className="inline-flex items-center gap-1.5">
                <FolderArchive className="h-3.5 w-3.5" />
                {files.length} Native Project Files
              </span>
              {validation.valid && (
                <span className="inline-flex items-center gap-1 text-[11px] text-emerald-400">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verified
                </span>
              )}
            </div>

            <div className="space-y-1">
              {files.map((file) => {
                const active = file.path === selectedFile?.path;
                return (
                  <button
                    key={file.path}
                    type="button"
                    onClick={() => setSelectedPath(file.path)}
                    className={`flex w-full items-start gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#F4EFE6]/12 text-[#F4EFE6]'
                        : 'text-[#9CA8A1] hover:bg-[#F4EFE6]/6 hover:text-[#F4EFE6]'
                    }`}
                  >
                    <FileCode2 className="mt-0.5 h-3.5 w-3.5 shrink-0 opacity-80" />
                    <div className="min-w-0">
                      <div className="truncate font-mono-tabular font-medium">{file.path}</div>
                      <div className="mt-0.5 truncate text-[11px] text-[#9CA8A1]">{file.category}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Compact OpenXR & Manifest Integrity Checklist */}
            <div className="mt-4 border-t border-[#F4EFE6]/10 px-2 pt-3 text-[11px]">
              <div className="font-semibold text-[#9CA8A1]">Bundle Checks</div>
              <div className="mt-1.5 space-y-1">
                {validation.checks.map((c) => (
                  <div key={c.id} className="flex items-start gap-1.5 text-[#9CA8A1]" title={c.detail}>
                    <Check className={`mt-0.5 h-3 w-3 shrink-0 ${c.passed ? 'text-emerald-400' : 'text-red-400'}`} />
                    <span className={c.passed ? 'text-[#D8E1DC]' : 'text-red-300'}>{c.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Code Viewer */}
          <div className="flex min-h-0 flex-col bg-[#0B100E]">
            {selectedFile && (
              <>
                <div className="flex items-center justify-between gap-4 border-b border-[#F4EFE6]/10 px-4 py-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 font-mono-tabular text-xs font-semibold text-[#F4EFE6]">
                      <Terminal className="h-3.5 w-3.5 text-[#9CA8A1]" />
                      <span className="truncate">{selectedFile.path}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#9CA8A1]">{selectedFile.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1.5 rounded-md border border-[#F4EFE6]/15 px-3 py-1.5 text-xs font-medium text-[#F4EFE6] transition-colors hover:bg-[#F4EFE6]/10 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedPath === selectedFile.path ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy File
                      </>
                    )}
                  </button>
                </div>

                <pre className="min-h-0 flex-1 overflow-auto p-4 font-mono-tabular text-xs leading-relaxed text-[#D8E1DC]">
                  <code>{selectedFile.content}</code>
                </pre>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
