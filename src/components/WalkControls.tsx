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

  const MAX_RADIUS = 34;

  const setKnobTransform = useCallback((x: number, y: number) => {
    if (knobElRef.current) {
      knobElRef.current.style.transform = `translate(${x}px, ${y}px)`;
    }
  }, []);

  const resetJoystick = useCallback(() => {
    pointerIdRef.current = null;
    setKnobTransform(0, 0);
    inputRef.current.x = 0;
    inputRef.current.y = 0;
  }, [inputRef, setKnobTransform]);

  // ONLY the bottom-right joystick moves the character — canvas touch/grab ONLY rotates the camera!
  useEffect(() => {
    resetJoystick();
    if (!active) return;
    window.addEventListener('blur', resetJoystick);
    document.addEventListener('visibilitychange', resetJoystick);
    return () => {
      window.removeEventListener('blur', resetJoystick);
      document.removeEventListener('visibilitychange', resetJoystick);
      resetJoystick();
    };
  }, [active, resetJoystick]);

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
          Drag to look around • Scroll to zoom • Use joystick to walk
        </span>
      </div>

      {/* Touch/Mouse Virtual Joystick — the ONLY control that moves Milly! */}
      <div className="pointer-events-auto flex flex-col items-center gap-1" data-joystick-pad="true">
        <div
          ref={padRef}
          data-joystick-pad="true"
          onPointerDown={(e) => {
            e.stopPropagation();
            if (pointerIdRef.current !== null) return;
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
            resetJoystick();
          }}
          onPointerCancel={(e) => {
            e.stopPropagation();
            resetJoystick();
          }}
          className="relative flex h-20 w-20 touch-none items-center justify-center rounded-full border border-gold-400/45 bg-burgundy-950/55 shadow-luxury sm:h-24 sm:w-24"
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
        <span className="hidden rounded-full border border-gold-400/25 bg-burgundy-950/65 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-gold-200/85 [@media(pointer:fine)]:inline">
          Move
        </span>
      </div>
    </div>
  );
};
