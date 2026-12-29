import React, { useEffect, useRef, useState } from 'react';
import { Download, FastForward, Loader2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface CinemaVideoOverlayProps {
  visible: boolean;
  videoUrl: string | null;
  title?: string;
  replayNonce: number;
  onStarted: () => void;
  onProgress: (sec: number) => void;
  onEnded: () => void;
  onSkipToPov: () => void;
  onError: (msg: string) => void;
}

// Hardware-accelerated zero-copy HTML5 Cinema Screen Overlay!
// - Zero WebGL VideoTexture lag
// - Detects buffering/stalls (> 3.5s) and offers Play Again, Download & Skip to POV!
// - Always provides a clean Skip button that transitions straight to the looking-at-each-other scene!
export const CinemaVideoOverlay: React.FC<CinemaVideoOverlayProps> = ({
  visible,
  videoUrl,
  title = 'Our Film',
  replayNonce,
  onStarted,
  onProgress,
  onEnded,
  onSkipToPov,
  onError,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastReportRef = useRef(0);
  const stallTimerRef = useRef<number | null>(null);
  const [buffering, setBuffering] = useState(true);
  const [stalled, setStalled] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);

  const clearStallTimer = () => {
    if (stallTimerRef.current !== null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  };

  const armStallTimer = () => {
    clearStallTimer();
    stallTimerRef.current = window.setTimeout(() => {
      setStalled(true);
    }, 3500);
  };

  const restartPlayback = () => {
    const vid = videoRef.current;
    if (!vid || !videoUrl) return;
    setHasError(false);
    setStalled(false);
    setBuffering(true);
    setPaused(false);
    lastReportRef.current = 0;
    vid.currentTime = 0;
    vid.muted = false;
    armStallTimer();
    void vid
      .play()
      .then(() => {
        setMuted(vid.muted);
        onStarted();
      })
      .catch(() => {
        vid.muted = true;
        setMuted(true);
        void vid
          .play()
          .then(() => {
            onStarted();
          })
          .catch(() => {
            clearStallTimer();
            setPaused(true);
            setBuffering(false);
            setStalled(true);
            onError('Tap Play Again or Skip to continue.');
          });
      });
  };

  useEffect(() => {
    if (!visible || !videoUrl) {
      clearStallTimer();
      return;
    }
    restartPlayback();
    return () => {
      clearStallTimer();
      videoRef.current?.pause();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, videoUrl, replayNonce]);

  if (!visible || !videoUrl) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-3 sm:p-8 safe-area-pad">
      <div className="relative flex max-h-[82vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-gold-400/75 bg-black shadow-[0_0_60px_rgba(0,0,0,0.92)]">
        <video
          ref={videoRef}
          src={videoUrl}
          playsInline
          preload="auto"
          className="max-h-[78vh] w-full bg-black object-contain"
          onWaiting={() => {
            setBuffering(true);
            armStallTimer();
          }}
          onStalled={() => {
            setBuffering(true);
            setStalled(true);
          }}
          onPlaying={() => {
            clearStallTimer();
            setBuffering(false);
            setStalled(false);
            setHasError(false);
          }}
          onCanPlay={() => {
            clearStallTimer();
            setBuffering(false);
          }}
          onEnded={() => {
            clearStallTimer();
            onEnded();
          }}
          onError={() => {
            clearStallTimer();
            setBuffering(false);
            setHasError(true);
            setStalled(true);
            onError('Could not play the video smoothly.');
          }}
          onTimeUpdate={(e) => {
            const t = e.currentTarget.currentTime;
            if (t - lastReportRef.current >= 3) {
              lastReportRef.current = t;
              onProgress(t);
            }
          }}
        />

        {/* Loading / Lagging / Error recovery overlay */}
        {(buffering || stalled || hasError) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/65 px-4 text-center backdrop-blur-[2px]">
            {buffering && !stalled && !hasError && (
              <>
                <Loader2 className="h-9 w-9 animate-spin text-gold-300" />
                <p className="text-xs text-cream-100/85">Loading film…</p>
              </>
            )}
            {(stalled || hasError) && (
              <>
                <p className="font-display text-xl text-gold-200">
                  {hasError ? 'Video playback hiccup' : 'Video is taking longer than expected'}
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 text-xs">
                  <button
                    type="button"
                    onClick={restartPlayback}
                    className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/50 bg-burgundy-900 px-4 py-2 font-medium text-gold-100 hover:bg-burgundy-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Play Again
                  </button>
                  <a
                    href={videoUrl}
                    download
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-gold-400/40 bg-black/75 px-4 py-2 font-medium text-cream-100 hover:bg-burgundy-950"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      clearStallTimer();
                      videoRef.current?.pause();
                      onSkipToPov();
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gold-400 px-4 py-2 font-semibold text-burgundy-950 hover:brightness-105"
                  >
                    <FastForward className="h-3.5 w-3.5" /> Skip
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Discreet bottom bar with always-accessible Skip, Play/Pause, Mute */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/85 via-black/35 to-transparent px-4 py-2.5 text-xs text-cream-100">
          <span className="truncate pr-2 font-display italic text-gold-200">{title}</span>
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
            <button
              type="button"
              onClick={() => {
                clearStallTimer();
                videoRef.current?.pause();
                onSkipToPov();
              }}
              className="inline-flex h-8 items-center gap-1 rounded-full border border-gold-400/50 bg-burgundy-950/85 px-3 text-[11px] font-medium text-gold-200 hover:border-gold-300"
            >
              <FastForward className="h-3 w-3" /> Skip
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
