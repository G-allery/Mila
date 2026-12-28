import React, { useEffect, useState } from 'react';

interface LoadingScreenProps {
  progress: number;
  messages: string[];
  visible: boolean;
}

export const LoadingScreen: React.FC<LoadingScreenProps> = ({ progress, messages, visible }) => {
  const [msgIdx, setMsgIdx] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const id = window.setInterval(() => {
      setMsgIdx((i) => (i + 1) % Math.max(1, messages.length));
    }, 2200);
    return () => window.clearInterval(id);
  }, [visible, messages.length]);

  if (!visible) return null;

  const pct = Math.max(8, Math.min(100, Math.round(progress)));

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-burgundy-950 px-6 text-center transition-opacity duration-700">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(110,25,50,0.45) 0%, rgba(22,4,9,1) 68%)',
        }}
      />
      <div className="relative z-10 flex w-full max-w-sm flex-col items-center gap-6">
        <span className="font-script text-4xl text-gold-300">2027</span>
        <p className="font-display text-xl italic tracking-wide text-cream-100/90">
          {messages[msgIdx] || 'Preparing our gallery...'}
        </p>
        <div className="h-[2px] w-full overflow-hidden rounded-full bg-gold-400/20">
          <div
            className="h-full rounded-full bg-gradient-to-r from-gold-500 via-gold-300 to-gold-100 transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="text-[11px] uppercase tracking-[0.26em] text-gold-300/75">{pct}%</span>
      </div>
    </div>
  );
};
