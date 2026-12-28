import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Lock, Unlock, X } from 'lucide-react';

interface PinVaultModalProps {
  open: boolean;
  hint: string;
  correctPin: string;
  onUnlock: () => void;
  onClose: () => void;
}

export const PinVaultModal: React.FC<PinVaultModalProps> = ({
  open,
  hint,
  correctPin,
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
        if (next === correctPin) {
          setStatus('success');
          window.setTimeout(() => {
            onUnlock();
          }, 520);
        } else {
          setStatus('wrong');
          window.setTimeout(() => {
            setDigits('');
            setStatus('idle');
          }, 720);
        }
      }
    },
    [digits, correctPin, onUnlock, status]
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
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-burgundy-950/82 p-3 backdrop-blur-md"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-xs rounded-3xl border-2 bg-gradient-to-b from-burgundy-900 to-burgundy-950 p-4 text-center shadow-gold-lg transition-transform sm:max-w-sm sm:p-6 ${
          status === 'success'
            ? 'border-emerald-300/80 scale-[1.02]'
            : status === 'wrong'
            ? 'border-blush-400/80 -translate-x-1'
            : 'border-gold-400/75'
        }`}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close vault"
          className="absolute right-3 top-3 rounded-full border border-gold-400/30 p-1.5 text-cream-200/80 transition hover:border-gold-300 hover:text-gold-200"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Gold lock emblem */}
        <div
          className={`mx-auto flex h-11 w-11 items-center justify-center rounded-full border transition sm:h-12 sm:w-12 ${
            status === 'success'
              ? 'border-emerald-300 bg-emerald-500/20 text-emerald-200'
              : 'border-gold-300/70 bg-gold-400/15 text-gold-300'
          }`}
        >
          {status === 'success' ? (
            <Unlock className="h-5 w-5" />
          ) : (
            <Lock className="h-5 w-5" />
          )}
        </div>

        <h3 className="mt-2 font-display text-2xl font-semibold gold-text sm:mt-3">
          Memory #16
        </h3>
        <p className="mt-0.5 text-[11px] uppercase tracking-[0.2em] text-gold-200/80">
          Hint: &ldquo;{hint}&rdquo;
        </p>

        {/* 4 individual PIN placement slots */}
        <div className="mt-3 flex items-center justify-center gap-2.5 sm:mt-4 sm:gap-3">
          {[0, 1, 2, 3].map((slot) => {
            const val = digits[slot];
            const filled = val !== undefined;
            return (
              <div
                key={slot}
                className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 font-display text-2xl font-semibold transition sm:h-12 sm:w-12 ${
                  status === 'success'
                    ? 'border-emerald-300 bg-emerald-500/20 text-emerald-100'
                    : status === 'wrong'
                    ? 'border-blush-400 bg-blush-500/15 text-blush-100'
                    : filled
                    ? 'border-gold-300 bg-gold-400/20 text-gold-100 shadow-gold'
                    : 'border-gold-400/35 bg-burgundy-950/80 text-cream-300/40'
                }`}
              >
                {filled ? val : '•'}
              </div>
            );
          })}
        </div>

        {status === 'wrong' && (
          <p className="mt-2 text-xs font-medium text-blush-200">
            Not quite — think about {hint.toLowerCase()}
          </p>
        )}
        {status === 'success' && (
          <p className="mt-2 text-xs font-semibold text-emerald-300">
            Unlocked ❤️
          </p>
        )}

        {/* Touch-friendly compact keypad (works effortlessly in mobile landscape!) */}
        <div className="mt-3 grid grid-cols-3 gap-1.5 sm:mt-4 sm:gap-2">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => submitDigit(n)}
              className="flex h-10 items-center justify-center rounded-xl border border-gold-400/30 bg-burgundy-900/80 font-display text-xl font-medium text-cream-100 transition hover:border-gold-300 hover:bg-burgundy-800 active:scale-95 sm:h-11"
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
            className="flex h-10 items-center justify-center rounded-xl border border-gold-400/20 bg-burgundy-950/80 text-[10px] font-semibold uppercase tracking-wider text-cream-300/75 transition hover:text-gold-200 active:scale-95 sm:h-11"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => submitDigit('0')}
            className="flex h-10 items-center justify-center rounded-xl border border-gold-400/30 bg-burgundy-900/80 font-display text-xl font-medium text-cream-100 transition hover:border-gold-300 hover:bg-burgundy-800 active:scale-95 sm:h-11"
          >
            0
          </button>
          <button
            type="button"
            onClick={handleBackspace}
            aria-label="Backspace"
            className="flex h-10 items-center justify-center rounded-xl border border-gold-400/25 bg-burgundy-950/80 text-gold-200 transition hover:bg-burgundy-800 active:scale-95 sm:h-11"
          >
            <Delete className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
