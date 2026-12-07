import React, { useState } from 'react';
import { Check, Coins, Sparkles, User, X } from 'lucide-react';
import { CHARACTER_SKINS, JUMP_TRAILS } from '../game/cosmetics';
import type { PlayerProgression } from '../game/types';

interface SkinShopModalProps {
  progression: PlayerProgression;
  onClose: () => void;
  onSelectSkin: (skinId: string) => void;
  onSelectTrail: (trailId: string) => void;
}

type ShopTab = 'skins' | 'trails';

export const SkinShopModal: React.FC<SkinShopModalProps> = ({
  progression,
  onClose,
  onSelectSkin,
  onSelectTrail,
}) => {
  const [activeTab, setActiveTab] = useState<ShopTab>('skins');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4">
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/20 bg-slate-950 text-white shadow-2xl">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-4">
          <div>
            <h2 className="font-display text-xl font-bold tracking-tight text-white">
              Skin Shop
            </h2>
            <p className="text-xs text-slate-400">
              Spend collected coins to unlock runner skins and glowing jump trails.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5 rounded-xl border border-amber-300/30 bg-amber-400/10 px-3 py-1.5 text-sm font-bold text-amber-300">
              <Coins className="h-4 w-4" />
              <span className="font-mono-num">{progression.coins}</span>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Skin Shop"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-slate-200 transition-colors hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex gap-2 border-b border-white/10 px-5 py-3">
          <button
            type="button"
            onClick={() => setActiveTab('skins')}
            className={`flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap ${
              activeTab === 'skins'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <User className="h-4 w-4" />
            <span>Character Skins</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('trails')}
            className={`flex h-10 items-center gap-2 rounded-xl px-4 text-xs font-bold transition-colors whitespace-nowrap ${
              activeTab === 'trails'
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            <Sparkles className="h-4 w-4" />
            <span>Jump Trails</span>
          </button>
        </div>

        {/* Item Grid */}
        <div className="grid grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {activeTab === 'skins'
            ? CHARACTER_SKINS.map((skin) => {
                const unlocked = progression.unlockedSkins.includes(skin.id);
                const equipped = progression.equippedSkin === skin.id;
                const canAfford = progression.coins >= skin.cost;

                return (
                  <div
                    key={skin.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      equipped
                        ? 'border-sky-400/70 bg-sky-400/10'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Multi-tone geometric swatch */}
                      <div className="flex h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/20">
                        <div
                          className="h-full w-1/2"
                          style={{ backgroundColor: skin.swatchHex[0] }}
                        />
                        <div className="flex h-full w-1/2 flex-col">
                          <div
                            className="h-1/2 w-full"
                            style={{ backgroundColor: skin.swatchHex[1] }}
                          />
                          <div
                            className="h-1/2 w-full"
                            style={{ backgroundColor: skin.swatchHex[2] }}
                          />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-white">
                          {skin.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          {unlocked ? (equipped ? 'Active' : 'Unlocked') : `${skin.cost} Coins`}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={equipped || (!unlocked && !canAfford)}
                      onClick={() => onSelectSkin(skin.id)}
                      className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        equipped
                          ? 'bg-sky-400/20 text-sky-300 cursor-default'
                          : unlocked
                            ? 'bg-white text-slate-950 hover:bg-slate-200'
                            : canAfford
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                              : 'bg-white/10 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Equipped</span>
                        </>
                      ) : unlocked ? (
                        <span>Equip</span>
                      ) : (
                        <>
                          <Coins className="h-3.5 w-3.5" />
                          <span className="font-mono-num">{skin.cost}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })
            : JUMP_TRAILS.map((trail) => {
                const unlocked = progression.unlockedTrails.includes(trail.id);
                const equipped = progression.equippedTrail === trail.id;
                const canAfford = progression.coins >= trail.cost;

                return (
                  <div
                    key={trail.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      equipped
                        ? 'border-amber-400/70 bg-amber-400/10'
                        : 'border-white/10 bg-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-white/20">
                        <div
                          className="h-full w-1/2"
                          style={{ backgroundColor: trail.swatchHex[0] }}
                        />
                        <div
                          className="h-full w-1/2"
                          style={{ backgroundColor: trail.swatchHex[1] }}
                        />
                      </div>

                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold text-white">
                          {trail.name}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-400">
                          {unlocked ? (equipped ? 'Active' : 'Unlocked') : `${trail.cost} Coins`}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={equipped || (!unlocked && !canAfford)}
                      onClick={() => onSelectTrail(trail.id)}
                      className={`flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold transition-colors whitespace-nowrap ${
                        equipped
                          ? 'bg-amber-400/20 text-amber-300 cursor-default'
                          : unlocked
                            ? 'bg-white text-slate-950 hover:bg-slate-200'
                            : canAfford
                              ? 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                              : 'bg-white/10 text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {equipped ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Equipped</span>
                        </>
                      ) : unlocked ? (
                        <span>Equip</span>
                      ) : (
                        <>
                          <Coins className="h-3.5 w-3.5" />
                          <span className="font-mono-num">{trail.cost}</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
        </div>
      </div>
    </div>
  );
};
