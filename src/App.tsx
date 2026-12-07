import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { LobbyOverlay } from './components/LobbyOverlay';
import { MobileControls } from './components/MobileControls';
import { SettingsModal } from './components/SettingsModal';
import { SkinShopModal } from './components/SkinShopModal';
import { sfx } from './game/audio';
import { MAPS } from './game/maps';
import { ParkourEngine } from './game/ParkourEngine';
import {
  loadProgression,
  purchaseOrEquipSkin,
  purchaseOrEquipTrail,
} from './game/progression';
import type { GameHudSnapshot, MapId, PlayerProgression } from './game/types';

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

const INITIAL_MAP = MAPS['sky-islands'];

const INITIAL_HUD: GameHudSnapshot = {
  mapId: INITIAL_MAP.id,
  mapName: INITIAL_MAP.displayName,
  difficulty: INITIAL_MAP.difficulty,
  checkpointNumber: 1,
  totalCheckpoints: INITIAL_MAP.totalCheckpoints,
  elapsedSeconds: 0,
  falls: 0,
  speedBoostActive: false,
  totalCoins: 0,
  runCoinsCollected: 0,
  runTotalCoins: INITIAL_MAP.coins.length,
  completed: false,
  completionTime: null,
  awardedMedal: null,
  bonusCoinsAwarded: 0,
  isNewBest: false,
  bestTime: null,
  goldSeconds: INITIAL_MAP.medals.goldSeconds,
  silverSeconds: INITIAL_MAP.medals.silverSeconds,
  checkpointBanner: null,
};

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ParkourEngine | null>(null);

  const [hud, setHud] = useState<GameHudSnapshot>(INITIAL_HUD);
  const [progression, setProgression] = useState<PlayerProgression>(loadProgression);
  const [showLobby, setShowLobby] = useState<boolean>(true);
  const [showShop, setShowShop] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);
  const [hasStartedAnyRun, setHasStartedAnyRun] = useState<boolean>(false);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(detectTouchDevice);
  const [muted, setMuted] = useState<boolean>(() => sfx.muted);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new ParkourEngine({
      container,
      initialMapId: 'sky-islands',
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
        setProgression(loadProgression());
      },
      onContextLost: (lost) => {
        setContextLost(lost);
      },
    });
    engineRef.current = engine;

    const removeAudioUnlock = sfx.installAutoUnlock();

    const handleFirstTouch = () => {
      setIsTouchDevice(true);
    };
    window.addEventListener('touchstart', handleFirstTouch, { passive: true, once: true });

    return () => {
      removeAudioUnlock();
      window.removeEventListener('touchstart', handleFirstTouch);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectMap = useCallback((mapId: MapId) => {
    engineRef.current?.loadMap(mapId, true);
    setHasStartedAnyRun(true);
    setShowShop(false);
    setShowSettings(false);
    setShowLobby(false);
  }, []);

  const handleOpenLobby = useCallback(() => {
    setProgression(loadProgression());
    engineRef.current?.setLobbyActive(true);
    setShowLobby(true);
  }, []);

  const handleResumeRun = useCallback(() => {
    engineRef.current?.setLobbyActive(false);
    setShowShop(false);
    setShowSettings(false);
    setShowLobby(false);
  }, []);

  const handleSelectSkin = useCallback((skinId: string) => {
    sfx.unlock();
    const res = purchaseOrEquipSkin(skinId);
    setProgression(res.progression);
    if (res.action === 'unlocked') {
      sfx.playUnlock();
    } else if (res.action === 'equipped') {
      sfx.playCoin();
    }
    engineRef.current?.applyCosmetics(
      res.progression.equippedSkin,
      res.progression.equippedTrail,
    );
  }, []);

  const handleSelectTrail = useCallback((trailId: string) => {
    sfx.unlock();
    const res = purchaseOrEquipTrail(trailId);
    setProgression(res.progression);
    if (res.action === 'unlocked') {
      sfx.playUnlock();
    } else if (res.action === 'equipped') {
      sfx.playCoin();
    }
    engineRef.current?.applyCosmetics(
      res.progression.equippedSkin,
      res.progression.equippedTrail,
    );
  }, []);

  const handleProgressionImported = useCallback((nextProg: PlayerProgression) => {
    setProgression(nextProg);
    engineRef.current?.syncProgression();
    sfx.playUnlock();
  }, []);

  const handleMove = useCallback((x: number, y: number) => {
    engineRef.current?.setVirtualJoystick(x, y);
  }, []);

  const handleJump = useCallback(() => {
    engineRef.current?.triggerJump();
  }, []);

  const handleRespawnCheckpoint = useCallback(() => {
    engineRef.current?.respawnAtCheckpoint();
  }, []);

  const handleCameraDrag = useCallback((dx: number, dy: number) => {
    engineRef.current?.rotateCameraByDelta(dx, dy);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      sfx.muted = next;
      return next;
    });
  }, []);

  const handleReset = useCallback(() => {
    engineRef.current?.resetRun(true);
  }, []);

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden bg-slate-950 no-callout">
      <div ref={mountRef} className="h-full w-full no-callout" />

      {showLobby ? (
        <>
          <LobbyOverlay
            activeMapId={hud.mapId}
            progression={progression}
            hasActiveRun={hasStartedAnyRun}
            muted={muted}
            onSelectMap={handleSelectMap}
            onResume={handleResumeRun}
            onToggleMute={handleToggleMute}
            onOpenShop={() => setShowShop(true)}
            onOpenSettings={() => setShowSettings(true)}
          />

          {showShop && (
            <SkinShopModal
              progression={progression}
              onClose={() => setShowShop(false)}
              onSelectSkin={handleSelectSkin}
              onSelectTrail={handleSelectTrail}
            />
          )}
        </>
      ) : (
        <>
          <GameHud
            hud={hud}
            isTouchDevice={isTouchDevice}
            muted={muted}
            contextLost={contextLost}
            onToggleMute={handleToggleMute}
            onReset={handleReset}
            onOpenLobby={handleOpenLobby}
            onOpenSettings={() => setShowSettings(true)}
          />

          {isTouchDevice && !hud.completed && !showSettings && (
            <MobileControls
              onMove={handleMove}
              onJump={handleJump}
              onRespawnCheckpoint={handleRespawnCheckpoint}
              onCameraDrag={handleCameraDrag}
            />
          )}
        </>
      )}

      {showSettings && (
        <SettingsModal
          muted={muted}
          onToggleMute={handleToggleMute}
          onClose={() => setShowSettings(false)}
          onProgressionImported={handleProgressionImported}
        />
      )}
    </main>
  );
}
