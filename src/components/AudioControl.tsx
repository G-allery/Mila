import React, { useEffect, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { audioEngine } from '../lib/audioEngine';
import { analyticsTracker } from '../lib/analyticsTracker';

interface AudioControlProps {
  onLabel: string;
  offLabel: string;
  enabled: boolean;
}

export const AudioControl: React.FC<AudioControlProps> = ({ onLabel, offLabel, enabled }) => {
  const [status, setStatus] = useState(audioEngine.getStatus());

  useEffect(() => {
    return audioEngine.subscribe(setStatus);
  }, []);

  if (!enabled) return null;

  return (
    <button
      type="button"
      onClick={() => {
        audioEngine.unlock();
        const willMute = !status.muted;
        audioEngine.toggleMute();
        if (willMute) analyticsTracker.trackMusicPause();
        else analyticsTracker.trackMusicPlay(status.trackName);
      }}
      aria-label={status.muted ? offLabel : onLabel}
      className="pointer-events-auto flex items-center gap-2 rounded-full border border-gold-400/40 bg-burgundy-950/70 px-3.5 py-2 text-xs font-medium tracking-wide text-cream-100 shadow-lg backdrop-blur-md transition hover:border-gold-300/70 hover:bg-burgundy-900/80 active:scale-95"
    >
      {status.muted ? (
        <VolumeX className="h-4 w-4 text-cream-300/80" />
      ) : (
        <Volume2 className="h-4 w-4 text-gold-300" />
      )}
      <span className="hidden sm:inline">{status.muted ? offLabel : onLabel}</span>
    </button>
  );
};
