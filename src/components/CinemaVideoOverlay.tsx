import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, Volume2, VolumeX } from 'lucide-react';

interface CinemaVideoOverlayProps {
  visible: boolean;
  videoUrl: string | null;
  title?: string;
  replayNonce: number;
  onStarted: () => void;
  onProgress: (sec: number) => void;
  onEnded: () => void;
  onError: (msg: string) => void;
}

// Hardware-accelerated zero-copy HTML5 Cinema Screen Overlay!
// Eliminates WebGL VideoTexture frame drops, GPU upload stalls, and CORS stuttering completely.
export const CinemaVideoOverlay: React.FC<CinemaVideoOverlayProps> = ({
  visible,
  videoUrl,
  title = 'Our Film',
  replayNonce,
  onStarted,
  onProgress,
  onEnded,
  onError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastReportRef = useRef(0);
  const [buffering, setBuffering] = useState(true);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);

  useEffect(() => {
    const vid = videoRef.current;
    if (!visible || !vid || !videoUrl) return;

    lastReportRef.current = 0;
    setBuffering(true);
    setPaused(false);
    vid.currentTime = 0;
    vid.muted = false;

    const tryPlay = () => {
      void vid
        .play()
        .then(() => {
          setMuted(vid.muted);
          setPaused(false);
          onStarted();
        })
        .catch(() => {
          // If unmuted autoplay is blocked on mobile, retry muted cleanly so film plays smoothly
          vid.muted = true;
          setMuted(true);
          void vid
            .play()
            .then(() => {
              setPaused(false);
              onStarted();
            })
            .catch(() => {
              setPaused(true);
              setBuffering(false);
              onError('Tap Play to start the film.');
            });
        });
    };

    tryPlay();

    return () => {
      vid.pause();
    };
  }, [visible, videoUrl, replayNonce, onStarted, onError]);

  if (!visible || !videoUrl) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-3 sm:p-8 safe-area-pad">
      <div className="relative flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-gold-400/75 bg-black shadow-[0_0_60px_rgba(0,0,0,0.92)]">
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          preload="auto"
          className="max-h-[78vh] w-full bg-black object-contain"
          onWaiting={() => setBuffering(true)}
          onPlaying={() => setBuffering(false)}
          onCanPlay={() => setBuffering(false)}
          onEnded={() => {
            onEnded();
          }}
          onError={() => {
            setBuffering(false);
            onError('Could not load the uploaded film. Please verify MP4/WebM format.');
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            if (t - lastReportRef.current >= 3) {
              lastReportRef.current = t;
              onProgress(t);
            }
          }}
        />

        {buffering && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/45">
            <Loader2 className="h-9 w-9 animate-spin text-gold-300" />
          </div>
        )}

        {/* Discreet bottom cinema bar */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/80 via-black/30 to-transparent px-4 py-2.5 text-xs text-cream-100">
          <span className="font-display italic text-gold-200">{title}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                if (v.paused) {
                  void v.play();
                  setPaused(false);
                } else {
                  v.pause();
                  setPaused(true);
                }
              }}
              aria-label={paused ? 'Play film' : 'Pause film'}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-gold-400/40 bg-black/60 text-gold-200 hover:bg-black/85"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                v.muted = !v.muted;
                setMuted(v.muted);
              }}
              aria-label={muted ? 'Unmute film' : 'Mute film'}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-gold-400/40 bg-black/60 text-gold-200 hover:bg-black/85"
            >
              {muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
