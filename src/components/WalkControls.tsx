import React, { useCallback, useEffect, useRef } from 'react';

export interface WalkInput {
  /** -1 = left, +1 = right relative to screen */
  x: number;
  /** +1 = forward into aisle, -1 = backward */
  y: number;
}

interface WalkControlsProps {
  active: boolean;
  progressPct: number;
  inputRef: React.MutableRefObject<WalkInput>;
}

// Luxury mobile-first virtual thumbstick + subtle desktop WASD/Arrow indicator
export const WalkControls: React.FC<WalkControlsProps> = ({ active, progressPct, inputRef }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const knobElRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const keysRef = useRef<Set<string>>(new Set());

  const MAX_RADIUS = 34;

  const setKnobTransform = useCallback((x: number, y: number) => {
    if (knobElRef.current) {
      knobElRef.current.style.transform = `translate(${x}px, ${y}px)`;
    }
  }, []);

  const syncKeyboard = useCallback(() => {
    const keys = keysRef.current;
    let x = 0;
    let y = 0;
    if (keys.has('w') || keys.has('arrowup')) y += 1;
    if (keys.has('s') || keys.has('arrowdown')) y -= 1;
    if (keys.has('a') || keys.has('arrowleft')) x -= 1;
    if (keys.has('d') || keys.has('arrowright')) x += 1;
    if (x !== 0 && y !== 0) {
      const len = Math.hypot(x, y);
      x /= len;
      y /= len;
    }
    if (pointerIdRef.current === null) {
      inputRef.current.x = x;
      inputRef.current.y = y;
    }
  }, [inputRef]);

  useEffect(() => {
    if (!active) {
      inputRef.current.x = 0;
      inputRef.current.y = 0;
      setKnobTransform(0, 0);
      keysRef.current.clear();
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        keysRef.current.add(k);
        syncKeyboard();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      keysRef.current.delete(k);
      syncKeyboard();
    };
    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      inputRef.current.x = 0;
      inputRef.current.y = 0;
    };
  }, [active, inputRef, syncKeyboard]);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const pad = padRef.current;
    if (!pad) return;
    const rect = pad.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > MAX_RADIUS) {
      dx = (dx / dist) * MAX_RADIUS;
      dy = (dy / dist) * MAX_RADIUS;
    }
    setKnobTransform(dx, dy);
    inputRef.current.x = dx / MAX_RADIUS;
    inputRef.current.y = -dy / MAX_RADIUS;
  };

  if (!active) return null;

  const pct = Math.max(0, Math.min(100, Math.round(progressPct * 100)));

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex items-end justify-between px-3.5 pb-3 safe-area-pad sm:px-7 sm:pb-6">
      {/* Discreet aisle progress bar (bottom-left) */}
      <div className="mb-1.5 flex flex-col items-start gap-1">
        <span className="text-[9px] font-semibold uppercase tracking-[0.2em] text-gold-200/90 drop-shadow sm:text-[10px]">
          Walk to the lit room
        </span>
        <div className="h-1.5 w-28 overflow-hidden rounded-full border border-gold-400/30 bg-burgundy-950/70 backdrop-blur-sm sm:w-44">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold-500 via-gold-300 to-gold-100 transition-all duration-150"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="hidden text-[10px] text-cream-200/70 [@media(pointer:fine)]:inline">
          Move mouse to look • Scroll to zoom • Click any frame
        </span>
      </div>

      {/* Touch Virtual Joystick (bottom-RIGHT for right-thumb comfort, stops propagation to canvas look!) */}
      <div className="pointer-events-auto flex flex-col items-center gap-1">
        <div
          ref={padRef}
          onPointerDown={(e) => {
            e.stopPropagation();
            pointerIdRef.current = e.pointerId;
            e.currentTarget.setPointerCapture(e.pointerId);
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            e.stopPropagation();
            if (pointerIdRef.current !== e.pointerId) return;
            updateFromPointer(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            e.stopPropagation();
            if (pointerIdRef.current !== e.pointerId) return;
            pointerIdRef.current = null;
            setKnobTransform(0, 0);
            syncKeyboard();
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            pointerIdRef.current = null;
            setKnobTransform(0, 0);
            syncKeyboard();
          }}
          className="relative flex h-20 w-20 touch-none items-center justify-center rounded-full border border-gold-400/45 bg-burgundy-950/55 shadow-luxury backdrop-blur-md sm:h-24 sm:w-24"
          aria-label="Move Milly joystick"
        >
          <span className="absolute top-1.5 h-1.5 w-1.5 rounded-full bg-gold-300/60" />
          <span className="absolute bottom-1.5 h-1.5 w-1.5 rounded-full bg-gold-300/35" />
          <span className="absolute left-1.5 h-1.5 w-1.5 rounded-full bg-gold-300/35" />
          <span className="absolute right-1.5 h-1.5 w-1.5 rounded-full bg-gold-300/35" />
          <div
            ref={knobElRef}
            style={{ transform: 'translate(0px, 0px)' }}
            className="h-9 w-9 rounded-full border border-gold-200/80 bg-gradient-to-b from-gold-300/90 to-gold-500/85 shadow-gold will-change-transform sm:h-11 sm:w-11"
          />
        </div>
        <span className="hidden rounded-full border border-gold-400/25 bg-burgundy-950/65 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-gold-200/85 backdrop-blur-sm [@media(pointer:fine)]:inline">
          WASD / Arrows
        </span>
      </div>
    </div>
  );
};
