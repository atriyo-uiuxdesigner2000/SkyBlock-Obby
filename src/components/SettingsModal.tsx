import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  exportSaveCode,
  importSaveCode,
  resetAllProgression,
} from '../game/progression';
import type { PlayerProgression } from '../game/types';

interface SettingsModalProps {
  muted: boolean;
  onToggleMute: () => void;
  onClose: () => void;
  onProgressionImported: (progression: PlayerProgression) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  muted,
  onToggleMute,
  onClose,
  onProgressionImported,
}) => {
  const [importInput, setImportInput] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [showRestore, setShowRestore] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [confirmingReset, setConfirmingReset] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyCode = async () => {
    const code = exportSaveCode();
    let success = false;

    try {
      await navigator.clipboard.writeText(code);
      success = true;
    } catch {
      // Fallback for restricted clipboard contexts
      try {
        const helper = document.createElement('textarea');
        helper.value = code;
        helper.setAttribute('readonly', '');
        helper.style.position = 'fixed';
        helper.style.opacity = '0';
        document.body.appendChild(helper);
        helper.select();
        success = document.execCommand('copy');
        document.body.removeChild(helper);
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      setStatusMessage(null);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopied(false);
        copyTimerRef.current = null;
      }, 2000);
    } else {
      setStatusMessage({
        type: 'error',
        text: 'Clipboard access was blocked. Please allow clipboard permission to copy.',
      });
    }
  };

  const handleImport = () => {
    const result = importSaveCode(importInput);
    if (!result.ok) {
      setStatusMessage({
        type: 'error',
        text: result.error ?? 'That backup code is invalid.',
      });
      return;
    }
    onProgressionImported(result.progression);
    setImportInput('');
    setShowRestore(false);
    setStatusMessage({
      type: 'success',
      text: 'Progress restored! Coins, skins, and best times updated.',
    });
  };

  const handleConfirmReset = () => {
    const fresh = resetAllProgression();
    onProgressionImported(fresh);
    setConfirmingReset(false);
    setShowRestore(false);
    setImportInput('');
    setStatusMessage({
      type: 'success',
      text: 'Progress reset to defaults.',
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-white/20 bg-slate-950 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Settings &amp; Backup
            </h2>
            <p className="text-xs text-slate-400">
              Your progress saves automatically on this device.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto p-5">
          {/* Sound Effects Row */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div>
              <div className="text-sm font-bold text-white">Sound Effects</div>
              <div className="text-xs text-slate-400">
                Jump, coin, checkpoint, and win chimes
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleMute}
              className={`flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                muted
                  ? 'border border-white/15 bg-white/10 text-slate-300 hover:bg-white/15'
                  : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
              }`}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
              <span>{muted ? 'Muted' : 'Enabled'}</span>
            </button>
          </div>

          {/* Progress Backup */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div className="text-sm font-bold text-white">Progress Backup</div>
            <p className="mt-0.5 text-xs text-slate-400">
              Copy a backup code to save or transfer your progress anytime.
            </p>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                  copied
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-sky-400 text-slate-950 hover:bg-sky-300'
                }`}
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? 'Copied!' : 'Copy Backup Code'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowRestore((prev) => !prev);
                  setStatusMessage(null);
                }}
                aria-expanded={showRestore}
                className={`flex h-10 flex-1 items-center justify-center gap-2 rounded-xl border px-4 text-xs font-bold transition-colors whitespace-nowrap ${
                  showRestore
                    ? 'border-amber-400/50 bg-amber-400/15 text-amber-200'
                    : 'border-white/15 bg-slate-900 text-white hover:bg-white/10'
                }`}
              >
                <Download className="h-4 w-4" />
                <span>Restore Backup</span>
              </button>
            </div>

            {showRestore && (
              <div className="mt-3 space-y-2 border-t border-white/10 pt-3">
                <textarea
                  id="import-save-code"
                  value={importInput}
                  onChange={(e) => {
                    setImportInput(e.target.value);
                    setStatusMessage(null);
                  }}
                  placeholder="Paste your backup code here..."
                  rows={3}
                  className="w-full resize-none rounded-xl border border-white/15 bg-slate-900 p-3 font-mono text-xs text-white placeholder:font-sans placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
                />
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRestore(false);
                      setImportInput('');
                      setStatusMessage(null);
                    }}
                    className="h-10 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 whitespace-nowrap"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleImport}
                    className="flex h-10 items-center gap-1.5 rounded-xl bg-amber-400 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-300 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Load</span>
                  </button>
                </div>
              </div>
            )}

            {statusMessage && (
              <p
                className={`mt-3 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  statusMessage.type === 'success'
                    ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-300'
                    : 'border-rose-400/35 bg-rose-400/10 text-rose-300'
                }`}
              >
                {statusMessage.text}
              </p>
            )}
          </div>

          {/* Compact Reset Progress Row */}
          <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3.5">
            <div>
              <div className="text-sm font-bold text-white">Reset Progress</div>
              <div className="text-xs text-slate-400">
                Clear coins, skins, and best times
              </div>
            </div>

            {!confirmingReset ? (
              <button
                type="button"
                onClick={() => setConfirmingReset(true)}
                className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3.5 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Progress</span>
              </button>
            ) : (
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className="h-10 rounded-xl bg-rose-500 px-3 text-xs font-bold text-white transition-colors hover:bg-rose-400 whitespace-nowrap"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmingReset(false)}
                  className="h-10 rounded-xl border border-white/15 bg-white/5 px-3 text-xs font-semibold text-slate-300 hover:bg-white/10 whitespace-nowrap"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
