import React, { useEffect, useState } from 'react';
import {
  Award,
  Coins,
  Map as MapIcon,
  RotateCcw,
  Settings,
  Timer,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { GameHudSnapshot, MedalTier } from '../game/types';

interface GameHudProps {
  hud: GameHudSnapshot;
  isTouchDevice: boolean;
  muted: boolean;
  contextLost: boolean;
  onToggleMute: () => void;
  onReset: () => void;
  onOpenLobby: () => void;
  onOpenSettings: () => void;
}

function formatSeconds(sec: number): string {
  return `${sec.toFixed(2)}s`;
}

const DIFFICULTY_TEXT_CLASS: Record<GameHudSnapshot['difficulty'], string> = {
  Easy: 'text-emerald-300',
  Medium: 'text-pink-300',
  Hard: 'text-cyan-300',
};

const MEDAL_STYLE: Record<
  MedalTier,
  { label: string; iconBg: string; textColor: string }
> = {
  gold: {
    label: 'Gold Medal',
    iconBg: 'bg-amber-400 text-slate-950',
    textColor: 'text-amber-300',
  },
  silver: {
    label: 'Silver Medal',
    iconBg: 'bg-slate-200 text-slate-950',
    textColor: 'text-slate-200',
  },
  bronze: {
    label: 'Bronze Medal',
    iconBg: 'bg-orange-400 text-slate-950',
    textColor: 'text-orange-300',
  },
};

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  isTouchDevice,
  muted,
  contextLost,
  onToggleMute,
  onReset,
  onOpenLobby,
  onOpenSettings,
}) => {
  const [confirmingRestart, setConfirmingRestart] = useState(false);
  const medalInfo = hud.awardedMedal ? MEDAL_STYLE[hud.awardedMedal] : MEDAL_STYLE.bronze;

  useEffect(() => {
    if (hud.completed) {
      setConfirmingRestart(false);
    }
  }, [hud.completed]);

  useEffect(() => {
    if (!confirmingRestart) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        setConfirmingRestart(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmingRestart]);

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex h-[100dvh] flex-col justify-between safe-area-hud no-callout">
      {/* Top 3-Zone HUD Row: Left (Map + Checkpoint) | Center (Live Timer) | Right (Coins + Actions) */}
      <div className="flex flex-wrap items-start justify-between gap-2 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-4">
        {/* Top-Left: Map Name & Checkpoint Progress */}
        <div className="pointer-events-auto min-w-0 max-w-full justify-self-start rounded-xl border border-white/15 bg-slate-950/80 px-2.5 py-1.5 sm:px-3.5 sm:py-2 lg:px-4 lg:py-2.5 text-white shadow-lg">
          <div className="flex items-baseline gap-1.5 sm:gap-2">
            <h1 className="font-display truncate text-xs sm:text-sm lg:text-base font-bold tracking-tight text-white">
              {hud.mapName}
            </h1>
            <span aria-hidden="true" className="hidden sm:inline text-slate-500 text-xs shrink-0">
              ·
            </span>
            <span
              className={`hidden sm:inline text-xs font-semibold whitespace-nowrap shrink-0 ${DIFFICULTY_TEXT_CLASS[hud.difficulty]}`}
            >
              {hud.difficulty}
            </span>
          </div>

          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-200">
            <span className="font-mono-num font-bold text-sky-300 whitespace-nowrap">
              Checkpoint {hud.checkpointNumber}/{hud.totalCheckpoints}
            </span>
            {hud.speedBoostActive && (
              <>
                <span aria-hidden="true" className="text-slate-500">
                  ·
                </span>
                <span className="font-bold text-rose-300 whitespace-nowrap">
                  Speed Boost
                </span>
              </>
            )}
          </div>
        </div>

        {/* Top-Center: Live Speedrun Timer */}
        <div className="order-3 flex basis-full justify-center md:order-none md:basis-auto md:justify-self-center">
          <div className="pointer-events-auto rounded-xl border border-white/15 bg-slate-950/85 px-3.5 py-1.5 sm:px-5 sm:py-2 lg:py-2.5 text-center text-white shadow-lg">
            <div className="flex items-center justify-center gap-1.5">
              <Timer className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-amber-300 shrink-0" />
              <span className="font-mono-num text-sm sm:text-lg lg:text-xl font-bold tracking-tight text-white">
                {formatSeconds(hud.elapsedSeconds)}
              </span>
            </div>
            {hud.bestTime !== null && (
              <div className="font-mono-num mt-0.5 text-[10px] sm:text-[11px] font-semibold text-emerald-300 whitespace-nowrap">
                PB {formatSeconds(hud.bestTime)}
              </div>
            )}
          </div>
        </div>

        {/* Top-Right: Coin Count + Functional Controls */}
        <div className="pointer-events-auto flex items-center justify-self-end gap-1 sm:gap-1.5 lg:gap-2 shrink-0">
          <div
            aria-label={`Coins: ${hud.totalCoins}`}
            className="flex h-9 sm:h-10 lg:h-11 items-center gap-1 sm:gap-1.5 rounded-xl border border-amber-300/30 bg-slate-950/85 px-2 sm:px-3 lg:px-3.5 text-xs sm:text-sm font-bold text-amber-300 shadow-lg"
          >
            <Coins className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="font-mono-num">{hud.totalCoins}</span>
          </div>

          <button
            type="button"
            onClick={onOpenLobby}
            aria-label="Open map lobby"
            title="Maps"
            className="flex h-9 w-9 sm:h-10 sm:w-10 lg:h-11 lg:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 lg:px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
          >
            <MapIcon className="h-4 w-4" />
            <span className="hidden lg:inline">Maps</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            title={muted ? 'Unmute sound' : 'Mute sound'}
            className="flex h-9 w-9 sm:h-10 sm:w-10 lg:h-11 lg:w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-white shrink-0"
          >
            {muted ? (
              <VolumeX className="h-4 w-4 sm:h-5 sm:w-5" />
            ) : (
              <Volume2 className="h-4 w-4 sm:h-5 sm:w-5" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            aria-label="Settings and Save Code"
            title="Settings & Save Code"
            className="flex h-9 w-9 sm:h-10 sm:w-10 lg:h-11 lg:w-11 items-center justify-center rounded-xl border border-white/15 bg-slate-950/80 text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-white shrink-0"
          >
            <Settings className="h-4 w-4 sm:h-5 sm:w-5" />
          </button>

          <button
            type="button"
            onClick={() => setConfirmingRestart(true)}
            aria-label="Restart full map from Checkpoint 1"
            title="Restart full map"
            className="flex h-9 w-9 sm:h-10 sm:w-10 lg:h-11 lg:w-auto items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/80 lg:px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden lg:inline">Restart</span>
          </button>
        </div>
      </div>

      {/* Checkpoint Activated Toast */}
      {hud.checkpointBanner && !hud.completed && (
        <div className="pointer-events-none fixed safe-area-toast-top left-1/2 -translate-x-1/2 rounded-xl border border-emerald-300/35 bg-slate-950/85 px-4 py-2 text-sm font-semibold text-emerald-300 shadow-lg whitespace-nowrap">
          {hud.checkpointBanner}
        </div>
      )}

      {/* WebGL Context Lost Banner */}
      {contextLost && (
        <div className="pointer-events-auto fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/20 bg-slate-950/90 px-6 py-4 text-center text-white shadow-2xl">
          <p className="font-display text-base font-bold">Graphics context paused</p>
          <p className="mt-1 text-xs text-slate-300">Waiting for WebGL to restore…</p>
        </div>
      )}

      {/* Course Finish Victory Modal */}
      {hud.completed && hud.completionTime !== null && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-slate-950/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-white/20 bg-slate-950/95 p-6 text-center text-white shadow-2xl">
            <div
              className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${medalInfo.iconBg}`}
            >
              <Award className="h-8 w-8" />
            </div>

            <div className={`mt-3 text-xs font-bold ${medalInfo.textColor}`}>
              {medalInfo.label}
              {hud.isNewBest ? ' · New Personal Best!' : ''}
            </div>

            <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-white">
              {hud.mapName.replace(/^Map \d+:\s*/, '')} Complete
            </h2>

            <div className="mt-4 grid grid-cols-3 gap-2.5 rounded-xl border border-white/10 bg-white/5 p-3">
              <div>
                <div className="text-xs text-slate-400">Clear Time</div>
                <div className="font-mono-num mt-0.5 text-base font-bold text-white">
                  {formatSeconds(hud.completionTime)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Personal Best</div>
                <div className="font-mono-num mt-0.5 text-base font-bold text-emerald-300">
                  {hud.bestTime !== null ? formatSeconds(hud.bestTime) : '--'}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-400">Coins Earned</div>
                <div className="font-mono-num mt-0.5 text-base font-bold text-amber-300">
                  +{hud.runCoinsCollected + hud.bonusCoinsAwarded}
                </div>
              </div>
            </div>

            <div className="mt-3 text-xs text-slate-400 font-mono-num">
              Gold ≤ {hud.goldSeconds.toFixed(0)}s · Silver ≤ {hud.silverSeconds.toFixed(0)}s · Path Coins {hud.runCoinsCollected}/{hud.runTotalCoins} (+{hud.bonusCoinsAwarded} Bonus)
            </div>

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={onOpenLobby}
                className="font-display flex-1 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-sm font-bold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
              >
                Choose Map
              </button>
              <button
                type="button"
                onClick={onReset}
                className="font-display flex-1 rounded-xl bg-amber-400 px-4 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-white"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Restart Full Map Confirmation Popup */}
      {confirmingRestart && !hud.completed && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="restart-confirm-title"
          className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-4"
          onClick={() => setConfirmingRestart(false)}
        >
          <div
            className="w-full max-w-xs rounded-2xl border border-white/20 bg-slate-950 p-5 text-center text-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-rose-500/20 text-rose-300">
              <RotateCcw className="h-5 w-5" />
            </div>
            <h3
              id="restart-confirm-title"
              className="font-display mt-3 text-base font-bold text-white"
            >
              Restart full map from Checkpoint 1?
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Your timer and checkpoint progress for this run will reset. Press R anytime to respawn at your last checkpoint.
            </p>
            <div className="mt-4 flex gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmingRestart(false)}
                className="flex-1 h-10 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-bold text-white transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingRestart(false);
                  onReset();
                }}
                className="flex-1 h-10 rounded-xl bg-rose-500 px-4 text-xs font-bold text-white transition-colors hover:bg-rose-400 focus-visible:outline-2 focus-visible:outline-white"
              >
                Restart
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Bottom Desktop Hint */}
      {!isTouchDevice && (
        <div className="flex justify-center">
          <div className="rounded-xl border border-white/15 bg-slate-950/75 px-4 py-1.5 text-xs font-medium text-slate-100 shadow-md whitespace-nowrap">
            WASD / Arrows Move · Space Jump · Q/E or Drag Look · Scroll Zoom · R Checkpoint
          </div>
        </div>
      )}
    </div>
  );
};
