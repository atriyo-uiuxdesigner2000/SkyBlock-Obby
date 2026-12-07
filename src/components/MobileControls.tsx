import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, RotateCcw } from 'lucide-react';

interface MobileControlsProps {
  onMove: (x: number, y: number) => void;
  onJump: () => void;
  onRespawnCheckpoint: () => void;
  onCameraDrag: (deltaX: number, deltaY: number) => void;
}

const JOYSTICK_MAX_RADIUS = 44;
const JOYSTICK_DEADZONE = 0.12;

function hasTouchId(touches: TouchList, id: number): boolean {
  for (let i = 0; i < touches.length; i++) {
    if (touches[i].identifier === id) return true;
  }
  return false;
}

export const MobileControls: React.FC<MobileControlsProps> = ({
  onMove,
  onJump,
  onRespawnCheckpoint,
  onCameraDrag,
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);

  // Independent touch.identifier tracking for every touch control
  const joystickTouchIdRef = useRef<number | null>(null);
  const cameraTouchIdRef = useRef<number | null>(null);
  const jumpTouchIdRef = useRef<number | null>(null);
  const respawnTouchIdRef = useRef<number | null>(null);
  const lastCamPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const callbacksRef = useRef({
    onMove,
    onJump,
    onRespawnCheckpoint,
    onCameraDrag,
  });
  callbacksRef.current = {
    onMove,
    onJump,
    onRespawnCheckpoint,
    onCameraDrag,
  };

  const [thumbOffset, setThumbOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joystickActive, setJoystickActive] = useState(false);
  const [jumpPressed, setJumpPressed] = useState(false);
  const [respawnPressed, setRespawnPressed] = useState(false);

  const isTouchIdClaimed = (id: number): boolean =>
    joystickTouchIdRef.current === id ||
    cameraTouchIdRef.current === id ||
    jumpTouchIdRef.current === id ||
    respawnTouchIdRef.current === id;

  const findUnclaimedTouch = (touches: React.TouchList): React.Touch | null => {
    for (let i = 0; i < touches.length; i++) {
      const t = touches[i];
      if (!isTouchIdClaimed(t.identifier)) {
        return t;
      }
    }
    return null;
  };

  const updateJoystickFromClient = (clientX: number, clientY: number) => {
    const base = joystickBaseRef.current;
    if (!base) return;
    const rect = base.getBoundingClientRect();
    const centerX = rect.left + rect.width * 0.5;
    const centerY = rect.top + rect.height * 0.5;

    let dx = clientX - centerX;
    let dy = clientY - centerY;
    const dist = Math.hypot(dx, dy);

    if (dist > JOYSTICK_MAX_RADIUS) {
      dx = (dx / dist) * JOYSTICK_MAX_RADIUS;
      dy = (dy / dist) * JOYSTICK_MAX_RADIUS;
    }

    setThumbOffset({ x: dx, y: dy });

    const normX = dx / JOYSTICK_MAX_RADIUS;
    const normY = -dy / JOYSTICK_MAX_RADIUS; // Up on screen = +forward
    const normMag = Math.hypot(normX, normY);

    if (normMag < JOYSTICK_DEADZONE) {
      callbacksRef.current.onMove(0, 0);
    } else {
      const scaled = (normMag - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE);
      const factor = Math.min(1, scaled) / normMag;
      callbacksRef.current.onMove(normX * factor, normY * factor);
    }
  };

  const releaseJoystick = () => {
    if (joystickTouchIdRef.current === null) return;
    joystickTouchIdRef.current = null;
    setJoystickActive(false);
    setThumbOffset({ x: 0, y: 0 });
    callbacksRef.current.onMove(0, 0);
  };

  const releaseCamera = () => {
    if (cameraTouchIdRef.current === null) return;
    cameraTouchIdRef.current = null;
  };

  const releaseJump = () => {
    if (jumpTouchIdRef.current === null) return;
    jumpTouchIdRef.current = null;
    setJumpPressed(false);
  };

  const releaseRespawn = () => {
    if (respawnTouchIdRef.current === null) return;
    respawnTouchIdRef.current = null;
    setRespawnPressed(false);
  };

  useEffect(() => {
    const root = rootRef.current;

    const preventDefaultTouch = (e: Event) => {
      e.preventDefault();
    };

    const handleGlobalTouchMove = (e: TouchEvent) => {
      const joyId = joystickTouchIdRef.current;
      const camId = cameraTouchIdRef.current;

      if (joyId !== null) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === joyId) {
            updateJoystickFromClient(t.clientX, t.clientY);
            break;
          }
        }
      }

      if (camId !== null) {
        for (let i = 0; i < e.changedTouches.length; i++) {
          const t = e.changedTouches[i];
          if (t.identifier === camId) {
            const dx = t.clientX - lastCamPosRef.current.x;
            const dy = t.clientY - lastCamPosRef.current.y;
            lastCamPosRef.current = { x: t.clientX, y: t.clientY };
            callbacksRef.current.onCameraDrag(dx, dy);
            break;
          }
        }
      }
    };

    // Reconcile against active e.touches on every touchend/touchcancel so touches never stick
    const handleGlobalTouchEnd = (e: TouchEvent) => {
      if (
        joystickTouchIdRef.current !== null &&
        !hasTouchId(e.touches, joystickTouchIdRef.current)
      ) {
        releaseJoystick();
      }
      if (
        cameraTouchIdRef.current !== null &&
        !hasTouchId(e.touches, cameraTouchIdRef.current)
      ) {
        releaseCamera();
      }
      if (
        jumpTouchIdRef.current !== null &&
        !hasTouchId(e.touches, jumpTouchIdRef.current)
      ) {
        releaseJump();
      }
      if (
        respawnTouchIdRef.current !== null &&
        !hasTouchId(e.touches, respawnTouchIdRef.current)
      ) {
        releaseRespawn();
      }
    };

    const resetAllTouches = () => {
      releaseJoystick();
      releaseCamera();
      releaseJump();
      releaseRespawn();
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        resetAllTouches();
      }
    };

    if (root) {
      root.addEventListener('touchmove', preventDefaultTouch, { passive: false });
      root.addEventListener('gesturestart', preventDefaultTouch, { passive: false });
      root.addEventListener('gesturechange', preventDefaultTouch, { passive: false });
    }

    window.addEventListener('touchmove', handleGlobalTouchMove, { passive: true });
    window.addEventListener('touchend', handleGlobalTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleGlobalTouchEnd, { passive: true });
    window.addEventListener('orientationchange', resetAllTouches);
    window.addEventListener('blur', resetAllTouches);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      if (root) {
        root.removeEventListener('touchmove', preventDefaultTouch);
        root.removeEventListener('gesturestart', preventDefaultTouch);
        root.removeEventListener('gesturechange', preventDefaultTouch);
      }
      window.removeEventListener('touchmove', handleGlobalTouchMove);
      window.removeEventListener('touchend', handleGlobalTouchEnd);
      window.removeEventListener('touchcancel', handleGlobalTouchEnd);
      window.removeEventListener('orientationchange', resetAllTouches);
      window.removeEventListener('blur', resetAllTouches);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      resetAllTouches();
    };
  }, []);

  const handleJoystickTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (joystickTouchIdRef.current !== null) return;
    const touch = findUnclaimedTouch(e.changedTouches);
    if (!touch) return;
    joystickTouchIdRef.current = touch.identifier;
    setJoystickActive(true);
    updateJoystickFromClient(touch.clientX, touch.clientY);
  };

  const handleJoystickTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    const joyId = joystickTouchIdRef.current;
    if (joyId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyId) {
        releaseJoystick();
        break;
      }
    }
  };

  const handleJumpTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (jumpTouchIdRef.current !== null) return;
    const touch = findUnclaimedTouch(e.changedTouches);
    if (!touch) return;
    jumpTouchIdRef.current = touch.identifier;
    setJumpPressed(true);
    callbacksRef.current.onJump();
  };

  const handleJumpTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    const jumpId = jumpTouchIdRef.current;
    if (jumpId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === jumpId) {
        releaseJump();
        break;
      }
    }
  };

  const handleRespawnTouchStart = (e: React.TouchEvent) => {
    e.stopPropagation();
    if (respawnTouchIdRef.current !== null) return;
    const touch = findUnclaimedTouch(e.changedTouches);
    if (!touch) return;
    respawnTouchIdRef.current = touch.identifier;
    setRespawnPressed(true);
    callbacksRef.current.onRespawnCheckpoint();
  };

  const handleRespawnTouchEnd = (e: React.TouchEvent) => {
    e.stopPropagation();
    const respawnId = respawnTouchIdRef.current;
    if (respawnId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === respawnId) {
        releaseRespawn();
        break;
      }
    }
  };

  const handleCameraTouchStart = (e: React.TouchEvent) => {
    if (cameraTouchIdRef.current !== null) return;
    const touch = findUnclaimedTouch(e.changedTouches);
    if (!touch) return;
    cameraTouchIdRef.current = touch.identifier;
    lastCamPosRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleCameraTouchEnd = (e: React.TouchEvent) => {
    const camId = cameraTouchIdRef.current;
    if (camId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === camId) {
        releaseCamera();
        break;
      }
    }
  };

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-20 h-[100dvh] no-callout"
    >
      {/* Right-half Touch-Drag Camera Zone */}
      <div
        aria-label="Drag to rotate camera"
        className="pointer-events-auto absolute top-0 right-0 bottom-0 w-1/2 no-callout"
        onTouchStart={handleCameraTouchStart}
        onTouchEnd={handleCameraTouchEnd}
        onTouchCancel={handleCameraTouchEnd}
      />

      {/* Left Virtual Joystick */}
      <div
        ref={joystickBaseRef}
        aria-label="Movement joystick"
        onTouchStart={handleJoystickTouchStart}
        onTouchEnd={handleJoystickTouchEnd}
        onTouchCancel={handleJoystickTouchEnd}
        className={`pointer-events-auto absolute mobile-joystick-pos flex h-32 w-32 items-center justify-center rounded-full border-2 transition-colors duration-150 no-callout ${
          joystickActive
            ? 'border-white/60 bg-slate-900/45'
            : 'border-white/35 bg-slate-900/30'
        }`}
      >
        {/* Crosshair guide */}
        <div className="pointer-events-none h-20 w-20 rounded-full border border-white/15" />

        {/* Thumb knob */}
        <div
          style={{
            transform: `translate3d(${thumbOffset.x}px, ${thumbOffset.y}px, 0)`,
          }}
          className={`pointer-events-none absolute h-14 w-14 rounded-full border-2 shadow-lg transition-colors duration-100 ${
            joystickActive
              ? 'border-white bg-sky-400'
              : 'border-white/85 bg-white/85'
          }`}
        />
      </div>

      {/* Smaller Checkpoint Respawn Button near Jump */}
      <button
        type="button"
        aria-label="Respawn at last checkpoint"
        title="Respawn at Checkpoint"
        onTouchStart={handleRespawnTouchStart}
        onTouchEnd={handleRespawnTouchEnd}
        onTouchCancel={handleRespawnTouchEnd}
        onContextMenu={(e) => e.preventDefault()}
        className={`pointer-events-auto absolute mobile-respawn-pos flex h-12 w-12 items-center justify-center rounded-full border-2 shadow-lg transition-transform duration-75 no-callout ${
          respawnPressed
            ? 'scale-90 border-white bg-sky-400 text-slate-950'
            : 'scale-100 border-white/65 bg-slate-950/80 text-white'
        }`}
      >
        <RotateCcw className="h-5 w-5 stroke-[2.5]" />
      </button>

      {/* Large Right Jump Button */}
      <button
        type="button"
        aria-label="Jump"
        onTouchStart={handleJumpTouchStart}
        onTouchEnd={handleJumpTouchEnd}
        onTouchCancel={handleJumpTouchEnd}
        onContextMenu={(e) => e.preventDefault()}
        className={`pointer-events-auto absolute mobile-jump-pos flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 shadow-xl transition-transform duration-75 no-callout ${
          jumpPressed
            ? 'scale-90 border-white bg-amber-400 text-slate-950'
            : 'scale-100 border-white/75 bg-amber-500/95 text-slate-950'
        }`}
      >
        <ArrowUp className="h-8 w-8 stroke-[2.75]" />
        <span className="font-display text-xs font-bold tracking-wide">JUMP</span>
      </button>
    </div>
  );
};
