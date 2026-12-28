import React from 'react';

export type CatMood = 'idle' | 'shock' | 'judge' | 'plead' | 'urgent' | 'party';

interface CatCharacter2DProps {
  mood: CatMood;
  message?: string;
}

// Expressive, warm cream-and-gold luxury illustrated cat that reacts uniquely
// to every NO tap and celebrates joyfully when Milly presses YES.
export const CatCharacter2D: React.FC<CatCharacter2DProps> = ({ mood, message }) => {
  const animClass =
    mood === 'party' ? 'cat-party' : mood === 'shock' || mood === 'urgent' ? 'cat-shock' : 'cat-idle';

  return (
    <div className="flex flex-col items-center gap-1.5 select-none pointer-events-none">
      {message && (
        <div className="relative max-w-[180px] rounded-2xl border border-gold-400/50 bg-burgundy-950/90 px-3 py-1.5 text-center text-xs font-medium text-cream-100 shadow-lg backdrop-blur-sm">
          <span>{message}</span>
          <span className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 border-b border-r border-gold-400/50 bg-burgundy-950/90" />
        </div>
      )}

      <svg
        viewBox="0 0 120 112"
        className={`h-20 w-20 sm:h-24 sm:w-24 drop-shadow-[0_8px_18px_rgba(0,0,0,0.45)] ${animClass}`}
        aria-label="Cute animated cat"
      >
        {/* Tail */}
        <path
          d={
            mood === 'party'
              ? 'M88 88 Q112 72 104 48'
              : mood === 'shock'
              ? 'M86 90 Q108 62 98 38'
              : 'M86 90 Q106 84 100 66'
          }
          stroke="#e8d4b4"
          strokeWidth="9"
          strokeLinecap="round"
          fill="none"
        />

        {/* Body */}
        <ellipse cx="60" cy="84" rx="28" ry="22" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.8" />
        {/* Little golden bow tie */}
        <polygon points="52,72 60,76 52,80" fill="#8b2442" />
        <polygon points="68,72 60,76 68,80" fill="#8b2442" />
        <circle cx="60" cy="76" r="2.8" fill="#d4af37" />

        {/* Ears */}
        <path d="M35 42 L28 16 L50 32 Z" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.6" />
        <path d="M36 37 L32 23 L45 32 Z" fill="#ebb0bf" />
        <path d="M85 42 L92 16 L70 32 Z" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.6" />
        <path d="M84 37 L88 23 L75 32 Z" fill="#ebb0bf" />

        {/* Head */}
        <ellipse cx="60" cy="52" rx="30" ry="24" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.8" />

        {/* Blush cheeks */}
        <ellipse cx="39" cy="57" rx="5.5" ry="3.2" fill="#ebb0bf" opacity="0.7" />
        <ellipse cx="81" cy="57" rx="5.5" ry="3.2" fill="#ebb0bf" opacity="0.7" />

        {/* Eyes based on mood */}
        {mood === 'idle' && (
          <>
            <circle cx="48" cy="49" r="4.2" fill="#2d0c16" />
            <circle cx="49.5" cy="47.5" r="1.4" fill="#fff" />
            <circle cx="72" cy="49" r="4.2" fill="#2d0c16" />
            <circle cx="73.5" cy="47.5" r="1.4" fill="#fff" />
          </>
        )}
        {mood === 'shock' && (
          <>
            <circle cx="48" cy="48" r="6.2" fill="#fff" stroke="#2d0c16" strokeWidth="1.8" />
            <circle cx="48" cy="48" r="2.2" fill="#2d0c16" />
            <circle cx="72" cy="48" r="6.2" fill="#fff" stroke="#2d0c16" strokeWidth="1.8" />
            <circle cx="72" cy="48" r="2.2" fill="#2d0c16" />
          </>
        )}
        {mood === 'judge' && (
          <>
            <line x1="42" y1="49" x2="54" y2="50.5" stroke="#2d0c16" strokeWidth="2.8" strokeLinecap="round" />
            <line x1="66" y1="50.5" x2="78" y2="49" stroke="#2d0c16" strokeWidth="2.8" strokeLinecap="round" />
            <circle cx="48" cy="51" r="2" fill="#2d0c16" />
            <circle cx="72" cy="51" r="2" fill="#2d0c16" />
          </>
        )}
        {(mood === 'plead' || mood === 'urgent') && (
          <>
            <circle cx="48" cy="49" r="5.8" fill="#2d0c16" />
            <circle cx="46.2" cy="47" r="2.1" fill="#fff" />
            <circle cx="50" cy="51" r="1.1" fill="#fff" />
            <circle cx="72" cy="49" r="5.8" fill="#2d0c16" />
            <circle cx="70.2" cy="47" r="2.1" fill="#fff" />
            <circle cx="74" cy="51" r="1.1" fill="#fff" />
          </>
        )}
        {mood === 'party' && (
          <>
            <path d="M43 50 Q48 43 53 50" stroke="#2d0c16" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            <path d="M67 50 Q72 43 77 50" stroke="#2d0c16" strokeWidth="2.8" strokeLinecap="round" fill="none" />
            {/* Sparkles */}
            <circle cx="24" cy="28" r="2.6" fill="#d4af37" />
            <circle cx="96" cy="26" r="3" fill="#e6c56e" />
            <circle cx="105" cy="42" r="2" fill="#d9849b" />
          </>
        )}

        {/* Nose */}
        <polygon points="57,54 63,54 60,57.5" fill="#d9849b" />

        {/* Mouth */}
        {mood === 'shock' ? (
          <ellipse cx="60" cy="63" rx="3.8" ry="4.5" fill="#8b2442" />
        ) : mood === 'party' ? (
          <path d="M52 60 Q60 69 68 60" stroke="#2d0c16" strokeWidth="2.2" fill="#d9849b" strokeLinecap="round" />
        ) : mood === 'judge' ? (
          <line x1="54" y1="62" x2="66" y2="61.5" stroke="#2d0c16" strokeWidth="2" strokeLinecap="round" />
        ) : (
          <path
            d="M53 60 Q56.5 64 60 60 Q63.5 64 67 60"
            stroke="#2d0c16"
            strokeWidth="2"
            fill="none"
            strokeLinecap="round"
          />
        )}

        {/* Whiskers */}
        <g stroke="#b8a282" strokeWidth="1.2" strokeLinecap="round">
          <line x1="25" y1="53" x2="36" y2="54" />
          <line x1="24" y1="58" x2="35" y2="58" />
          <line x1="84" y1="54" x2="95" y2="53" />
          <line x1="85" y1="58" x2="96" y2="58" />
        </g>

        {/* Paws (raised in plead/party!) */}
        {mood === 'plead' || mood === 'urgent' ? (
          <>
            <ellipse cx="48" cy="70" rx="6" ry="5" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.4" />
            <ellipse cx="72" cy="70" rx="6" ry="5" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.4" />
          </>
        ) : (
          <>
            <ellipse cx="45" cy="100" rx="7.5" ry="5" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.4" />
            <ellipse cx="75" cy="100" rx="7.5" ry="5" fill="#fbf3e4" stroke="#d4af37" strokeWidth="1.4" />
          </>
        )}
      </svg>
    </div>
  );
};
