import React from 'react';
import {
  ArrowRight,
  Award,
  Coins,
  Play,
  Settings,
  ShoppingBag,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MAP_LIST } from '../game/maps';
import type { MapId, MedalTier, PlayerProgression } from '../game/types';

interface LobbyOverlayProps {
  activeMapId: MapId;
  progression: PlayerProgression;
  hasActiveRun: boolean;
  muted: boolean;
  onSelectMap: (mapId: MapId) => void;
  onResume: () => void;
  onToggleMute: () => void;
  onOpenShop: () => void;
  onOpenSettings: () => void;
}

const CARD_STYLES: Record<
  MapId,
  {
    surface: string;
    accentBar: string;
    difficultyText: string;
    ctaBg: string;
  }
> = {
  'sky-islands': {
    surface: 'border-emerald-300/35 hover:border-emerald-300/75 bg-slate-950/88',
    accentBar: 'bg-emerald-400',
    difficultyText: 'text-emerald-300',
    ctaBg: 'bg-emerald-400 text-slate-950 group-hover:bg-emerald-300',
  },
  'candy-rush': {
    surface: 'border-pink-300/35 hover:border-pink-300/75 bg-slate-950/88',
    accentBar: 'bg-pink-400',
    difficultyText: 'text-pink-300',
    ctaBg: 'bg-pink-400 text-slate-950 group-hover:bg-pink-300',
  },
  'neon-tower': {
    surface: 'border-cyan-300/35 hover:border-cyan-300/75 bg-slate-950/88',
    accentBar: 'bg-cyan-400',
    difficultyText: 'text-cyan-300',
    ctaBg: 'bg-cyan-400 text-slate-950 group-hover:bg-cyan-300',
  },
};

const MEDAL_DISPLAY: Record<MedalTier, { label: string; color: string }> = {
  gold: { label: 'Gold', color: 'text-amber-300' },
  silver: { label: 'Silver', color: 'text-slate-200' },
  bronze: { label: 'Bronze', color: 'text-orange-300' },
};

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  progression,
  hasActiveRun,
  muted,
  onSelectMap,
  onResume,
  onToggleMute,
  onOpenShop,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-40 h-[100dvh] overflow-y-auto overscroll-contain touch-pan-y select-none bg-slate-950/50">
      <div className="mx-auto flex min-h-full w-full max-w-5xl flex-col justify-between gap-5 safe-area-lobby">
        {/* Top Row: Brand, Coins, Skin Shop, Settings & Sound */}
        <div className="flex w-full flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              SkyBlock Obby
            </h1>
            <p className="mt-0.5 text-sm text-slate-200">
              Pick a parkour course to jump in instantly.
            </p>
          </div>

          <div className="flex max-w-full flex-wrap items-center gap-2">
            <div className="flex min-h-10 h-11 items-center gap-2 rounded-xl border border-amber-300/30 bg-slate-950/85 px-3.5 text-sm font-bold text-amber-300 shrink-0">
              <Coins className="h-4 w-4 shrink-0" />
              <span className="font-mono-num">{progression.coins}</span>
            </div>

            <button
              type="button"
              onClick={onOpenShop}
              className="flex min-h-10 h-11 items-center gap-2 rounded-xl border border-sky-300/40 bg-sky-400 px-4 text-xs font-bold text-slate-950 transition-colors hover:bg-sky-300 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span>Skin Shop</span>
            </button>

            {hasActiveRun && (
              <button
                type="button"
                onClick={onResume}
                className="flex min-h-10 h-11 items-center gap-2 rounded-xl border border-white/20 bg-slate-950/85 px-4 text-xs font-semibold text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 shrink-0" />
                <span>Resume</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Settings and Save Code"
              title="Settings & Save Code"
              className="flex min-h-10 h-11 items-center gap-2 rounded-xl border border-white/20 bg-slate-950/85 px-3.5 text-xs font-semibold text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-white whitespace-nowrap shrink-0"
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Unmute sound' : 'Mute sound'}
              title={muted ? 'Unmute sound' : 'Mute sound'}
              className="flex min-h-10 h-11 w-11 items-center justify-center rounded-xl border border-white/20 bg-slate-950/85 text-white transition-colors hover:bg-slate-900 focus-visible:outline-2 focus-visible:outline-white shrink-0"
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Center Map Selection Grid (1-Click Start) */}
        <div className="my-auto w-full py-1 sm:py-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {MAP_LIST.map((map, idx) => {
              const style = CARD_STYLES[map.id];
              const record = progression.records[map.id];
              const bestTime = record?.bestTime ?? null;
              const bestMedal = record?.bestMedal ?? null;

              return (
                <button
                  key={map.id}
                  type="button"
                  onClick={() => onSelectMap(map.id)}
                  className={`group flex min-w-0 flex-col justify-between rounded-2xl border p-5 text-left text-white shadow-2xl transition-transform duration-150 hover:-translate-y-1 focus-visible:outline-2 focus-visible:outline-white ${style.surface}`}
                >
                  <div>
                    <div className={`h-1.5 w-14 rounded-full ${style.accentBar}`} />

                    <div className="mt-4 flex items-baseline justify-between gap-2">
                      <span className="text-xs font-medium text-slate-400">
                        Map {idx + 1} · +{map.completionBonusCoins} Bonus Coins
                      </span>
                      <span className={`text-xs font-bold whitespace-nowrap shrink-0 ${style.difficultyText}`}>
                        {map.difficulty}
                      </span>
                    </div>

                    <h2 className="font-display mt-1 text-2xl font-bold tracking-tight text-white">
                      {map.title}
                    </h2>

                    <p className="mt-2 text-sm leading-relaxed text-slate-300">
                      {map.tagline}
                    </p>
                  </div>

                  <div className="mt-5 border-t border-white/10 pt-4">
                    <div className="flex flex-nowrap items-center justify-between gap-2 text-xs md:text-[11px] lg:text-xs text-slate-300">
                      <span className="whitespace-nowrap">{map.features}</span>
                      {bestTime !== null ? (
                        <span className="flex items-center gap-1.5 font-mono-num font-bold whitespace-nowrap shrink-0">
                          {bestMedal && (
                            <span
                              className={`inline-flex items-center gap-1 ${MEDAL_DISPLAY[bestMedal].color}`}
                            >
                              <Award className="h-3.5 w-3.5" />
                              {MEDAL_DISPLAY[bestMedal].label}
                            </span>
                          )}
                          <span className="text-white">{bestTime.toFixed(2)}s</span>
                        </span>
                      ) : (
                        <span className="font-mono-num text-amber-300/90 whitespace-nowrap shrink-0">
                          Gold ≤ {map.medals.goldSeconds.toFixed(0)}s
                        </span>
                      )}
                    </div>

                    <div
                      className={`mt-3 flex min-h-10 items-center justify-between rounded-xl px-4 py-2.5 text-sm font-bold transition-colors ${style.ctaBg}`}
                    >
                      <span>Play Map</span>
                      <ArrowRight className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-0.5" />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Bottom Controls Summary */}
        <div className="flex w-full justify-center">
          <p className="w-full sm:w-auto max-w-full rounded-xl border border-white/15 bg-slate-950/80 px-4 py-2 text-center text-xs leading-relaxed text-slate-200 whitespace-normal">
            PC: WASD / Arrows to Move · Space to Jump · Drag to Look · Mobile: Touch Joystick &amp; Jump
          </p>
        </div>
      </div>
    </div>
  );
};
