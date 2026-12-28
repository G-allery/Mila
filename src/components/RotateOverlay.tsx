import React from 'react';
import { Smartphone } from 'lucide-react';

interface RotateOverlayProps {
  title: string;
  subtitle: string;
}

export const RotateOverlay: React.FC<RotateOverlayProps> = ({ title, subtitle }) => {
  return (
    <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-burgundy-950 px-8 text-center">
      {/* Subtle radial warm glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at center, rgba(139,36,66,0.38) 0%, rgba(22,4,9,0.96) 70%)',
        }}
      />
      <div className="relative z-10 flex flex-col items-center gap-6">
        <div className="flex h-24 w-24 items-center justify-center rounded-full border border-gold-400/40 bg-burgundy-900/60 shadow-gold">
          <Smartphone className="animate-rotate-phone h-11 w-11 text-gold-300" strokeWidth={1.5} />
        </div>
        <div className="space-y-2.5">
          <p className="font-display text-3xl font-medium tracking-wide gold-text">{title}</p>
          <p className="max-w-xs text-sm leading-relaxed text-cream-200/80">{subtitle}</p>
        </div>
        <div className="h-px w-16 bg-gradient-to-r from-transparent via-gold-400/70 to-transparent" />
      </div>
    </div>
  );
};
