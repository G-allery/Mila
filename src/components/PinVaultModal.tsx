import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, Unlock, X } from 'lucide-react';

interface PinVaultModalProps {
  open: boolean;
  frameNumber: number;
  hint: string;
  correctPin: string;
  onAttempt?: (isCorrect: boolean) => void;
  onUnlock: () => void;
  onClose: () => void;
}

export const PinVaultModal: React.FC<PinVaultModalProps> = ({
  open,
  frameNumber,
  hint,
  correctPin,
  onAttempt,
  onUnlock,
  onClose,
}) => {
  const [digits, setDigits] = useState<string>('');
  const [status, setStatus] = useState<'idle' | 'wrong' | 'success'>('idle');

  useEffect(() => {
    if (open) {
      setDigits('');
      setStatus('idle');
    }
  }, [open]);

  const submitDigit = useCallback(
    (d: string) => {
      if (status === 'success' || digits.length >= 4) return;
      const next = digits + d;
      setDigits(next);
      setStatus('idle');
      if (next.length === 4) {
        const isCorrect = next === correctPin;
        // SECURITY: Only boolean result is sent to analytics — NEVER the PIN input itself!
        onAttempt?.(isCorrect);
        if (isCorrect) {
          setStatus('success');
          window.setTimeout(() => {
            onUnlock();
          }, 480);
        } else {
          setStatus('wrong');
          window.setTimeout(() => {
            setDigits('');
            setStatus('idle');
          }, 680);
        }
      }
    },
    [digits, correctPin, onAttempt, onUnlock, status]
  );

  const handleBackspace = useCallback(() => {
    if (status === 'success') return;
    setDigits((prev) => prev.slice(0, -1));
    setStatus('idle');
  }, [status]);

  // Desktop keyboard support (0-9, Backspace, Escape)
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        submitDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitDigit, handleBackspace, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-burgundy-950/88 p-3 safe-area-pad"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative flex max-h-[92vh] w-full max-w-[520px] flex-row items-center gap-4 rounded-2xl border bg-burgundy-900 p-4 shadow-luxury transition-transform sm:max-w-[560px] sm:gap-6 sm:rounded-3xl sm:p-6 ${
          status === 'success'
            ? 'border-emerald-300/80 scale-[1.01]'
            : status === 'wrong'
            ? 'border-blush-400/80 -translate-x-1'
            : 'border-gold-400/65'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close vault"
          className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full border border-gold-400/35 bg-burgundy-950 text-cream-200 transition hover:border-gold-300 hover:text-gold-200 sm:right-3.5 sm:top-3.5 sm:h-8 sm:w-8"
        >
          <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </button>

        {/* Left column: Lock badge, title, hint, and 4 crisp PIN boxes */}
        <div className="flex flex-1 flex-col items-center justify-center text-center">
          <div
            className={`flex h-10 w-10 items-center justify-center rounded-full border transition sm:h-12 sm:w-12 ${
              status === 'success'
                ? 'border-emerald-300 bg-emerald-500/20 text-emerald-200'
                : 'border-gold-300/70 bg-gold-400/15 text-gold-300'
            }`}
          >
            {status === 'success' ? (
              <Unlock className="h-4 w-4 sm:h-5 sm:w-5" />
            ) : (
              <Lock className="h-4 w-4 sm:h-5 sm:w-5" />
            )}
          </div>

          <h3 className="mt-2 font-display text-xl font-semibold leading-tight gold-text sm:text-2xl">
            Memory #{frameNumber}
          </h3>
          <p className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.18em] text-gold-200/80 sm:text-[11px]">
            Hint: &ldquo;{hint}&rdquo;
          </p>

          {/* 4 clean individual PIN boxes with crisp modern tabular numerals */}
          <div className="mt-3.5 flex items-center justify-center gap-2 sm:mt-4 sm:gap-2.5">
            {[0, 1, 2, 3].map((slot) => {
              const val = digits[slot];
              const filled = val !== undefined;
              return (
                <div
                  key={slot}
                  className={`flex h-10 w-10 items-center justify-center rounded-lg border-2 font-sans text-lg font-semibold tabular-nums transition sm:h-12 sm:w-12 sm:rounded-xl sm:text-xl ${
                    status === 'success'
                      ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                      : status === 'wrong'
                      ? 'border-blush-400 bg-blush-500/15 text-blush-100'
                      : filled
                      ? 'border-gold-300 bg-gold-400/20 text-gold-100 shadow-gold'
                      : 'border-gold-400/35 bg-burgundy-950 text-cream-300/30'
                  }`}
                >
                  {filled ? val : '•'}
                </div>
              );
            })}
          </div>

          <div className="mt-2 h-4">
            {status === 'wrong' && (
              <p className="text-[11px] font-medium text-blush-200">
                Try again — {hint.toLowerCase()}
              </p>
            )}
            {status === 'success' && (
              <p className="text-[11px] font-semibold text-emerald-300">
                Unlocked ❤️
              </p>
            )}
          </div>
        </div>

        {/* Right column: Sleek, compact tactile numeric keypad using aligned sans-serif digits */}
        <div className="w-[186px] shrink-0 border-l border-gold-400/20 pl-4 sm:w-[216px] sm:pl-6">
          <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => submitDigit(n)}
                className="flex h-10 items-center justify-center rounded-lg border border-gold-400/30 bg-burgundy-950 font-sans text-base font-medium tabular-nums text-cream-100 transition hover:border-gold-300 hover:bg-burgundy-800 active:scale-95 sm:h-11 sm:rounded-xl sm:text-lg"
              >
                {n}
              </button>
            ))}
            <button
              type="button"
              onClick={() => {
                setDigits('');
                setStatus('idle');
              }}
              className="flex h-10 items-center justify-center rounded-lg border border-gold-400/20 bg-burgundy-950 text-[10px] font-semibold uppercase tracking-wider text-cream-300/75 transition hover:border-gold-400/45 hover:text-gold-200 active:scale-95 sm:h-11 sm:rounded-xl"
            >
              Clr
            </button>
            <button
              type="button"
              onClick={() => submitDigit('0')}
              className="flex h-10 items-center justify-center rounded-lg border border-gold-400/30 bg-burgundy-950 font-sans text-base font-medium tabular-nums text-cream-100 transition hover:border-gold-300 hover:bg-burgundy-800 active:scale-95 sm:h-11 sm:rounded-xl sm:text-lg"
            >
              0
            </button>
            <button
              type="button"
              onClick={handleBackspace}
              aria-label="Backspace"
              className="flex h-10 items-center justify-center rounded-lg border border-gold-400/25 bg-burgundy-950 text-gold-200 transition hover:border-gold-300 hover:bg-burgundy-800 active:scale-95 sm:h-11 sm:rounded-xl"
            >
              <Delete className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
