import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, RotateCcw, Sparkles, X } from 'lucide-react';
import type { ExperienceBundle, GalleryPhoto, SceneId } from '../types/cms';
import type { GalleryFrameSlot } from '../three/GalleryEnvironment';
import { FINALE_TIMELINE } from '../three/SunsetFinaleScene';
import { CatCharacter2D, type CatMood } from '../three/CatCharacter2D';
import { analyticsTracker } from '../lib/analyticsTracker';
import { audioEngine } from '../lib/audioEngine';
import { downloadKeepsakePostcard } from '../lib/keepsakePostcard';

interface SceneHUDProps {
  scene: SceneId;
  bundle: ExperienceBundle;
  bouquetStep: 'approach' | 'kneel' | 'receive' | 'stand' | 'done';
  galleryIntroVisible: boolean;
  activePhoto: GalleryPhoto | null;
  activePhotoIndex: number;
  focusedFrame: GalleryFrameSlot | null;
  totalFrameSlots: number;
  secretUnlocked: boolean;
  finaleTime: number;
  noCount: number;
  onStartExperience: () => void;
  onAdvanceScene: () => void;
  onPrevPhoto: () => void;
  onNextPhoto: () => void;
  onExitFocus: () => void;
  onPressYes: () => void;
  onPressNo: () => void;
  onReplayExperience: () => void;
}

export const SceneHUD: React.FC<SceneHUDProps> = ({
  scene,
  bundle,
  bouquetStep,
  galleryIntroVisible,
  activePhoto,
  activePhotoIndex,
  focusedFrame,
  totalFrameSlots,
  secretUnlocked,
  finaleTime,
  noCount,
  onStartExperience,
  onAdvanceScene,
  onPrevPhoto,
  onNextPhoto,
  onExitFocus,
  onPressYes,
  onPressNo,
  onReplayExperience,
}) => {
  const t = bundle.texts;
  const [openingStep, setOpeningStep] = useState(0);
  const [yesStep, setYesStep] = useState(0);
  const [letterAnimKey, setLetterAnimKey] = useState(0);
  const [letterRevealPct, setLetterRevealPct] = useState(0);
  const [sealBroken, setSealBroken] = useState(false);
  const [sealCracking, setSealCracking] = useState(false);

  useEffect(() => {
    if (scene === 'opening') {
      setOpeningStep(0);
      const t1 = window.setTimeout(() => setOpeningStep(1), 700);
      const t2 = window.setTimeout(() => setOpeningStep(2), 1650);
      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
      };
    }
  }, [scene]);

  useEffect(() => {
    if (scene === 'yes') {
      setYesStep(0);
      const timer = window.setTimeout(() => setYesStep(1), 1500);
      return () => window.clearTimeout(timer);
    }
  }, [scene]);

  // Reset wax seal whenever entering the letter scene or replaying the letter reveal
  useEffect(() => {
    if (scene === 'letter') {
      setSealBroken(false);
      setSealCracking(false);
      setLetterRevealPct(0);
      if (letterAnimKey === 0) {
        analyticsTracker.updateLetterMetrics({ openInc: true });
        analyticsTracker.logExpansionEvent('letter_opened', 'letter', {
          letter_id: bundle.letter?.id || 'default',
        });
      }
    }
  }, [scene, letterAnimKey, bundle.letter?.id]);

  // Active reading vs paused/hidden-tab time tracking for Letter Reading Analytics
  useEffect(() => {
    if (scene !== 'letter') return;
    let lastMs = Date.now();
    const timer = window.setInterval(() => {
      const now = Date.now();
      const dtSec = Math.max(1, Math.round((now - lastMs) / 1000));
      lastMs = now;
      if (document.visibilityState === 'visible') {
        analyticsTracker.updateLetterMetrics({
          totalSecInc: dtSec,
          activeSecInc: sealBroken ? dtSec : 0,
        });
      } else {
        analyticsTracker.updateLetterMetrics({ totalSecInc: dtSec });
      }
    }, 3000);
    const onVis = () => {
      if (document.visibilityState === 'hidden') {
        analyticsTracker.updateLetterMetrics({ pauseInc: true });
        analyticsTracker.logExpansionEvent('letter_reading_paused', 'letter');
      } else {
        analyticsTracker.logExpansionEvent('letter_reading_resumed', 'letter');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVis);
      analyticsTracker.logExpansionEvent('letter_closed', 'letter');
    };
  }, [scene, sealBroken]);

  // Progressive letter reveal animation (starts cleanly AFTER the wax seal is broken!)
  useEffect(() => {
    if (scene !== 'letter' || !sealBroken) return;
    setLetterRevealPct(0);
    analyticsTracker.logExpansionEvent('letter_reveal_started', 'letter');
    const start = performance.now();
    const duration = 2600;
    let raf = 0;
    let finished = false;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setLetterRevealPct(p);
      if (p < 1) raf = requestAnimationFrame(tick);
      else if (!finished) {
        finished = true;
        analyticsTracker.updateLetterMetrics({ revealCompleted: true });
        analyticsTracker.logExpansionEvent('letter_reveal_completed', 'letter');
        analyticsTracker.logExpansionEvent('letter_reading_started', 'letter');
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [scene, sealBroken, letterAnimKey]);

  const handleBreakSeal = () => {
    if (sealCracking || sealBroken) return;
    setSealCracking(true);
    analyticsTracker.logExpansionEvent('letter_seal_started', 'letter');
    audioEngine.unlock();
    audioEngine.playWaxSealCrack();
    window.setTimeout(() => {
      setSealBroken(true);
      setSealCracking(false);
      analyticsTracker.updateLetterMetrics({ sealBroken: true });
      analyticsTracker.logExpansionEvent('letter_seal_broken', 'letter');
    }, 520);
  };

  // Dynamic YES/NO scaling (NO gets smaller but stays accessible & visible!)
  const yesScale = Math.min(1.52, 1 + noCount * 0.13);
  const noScale = Math.max(0.56, 1 - noCount * 0.11);

  const noMessages = [
    t['pink_carpet.no_msg_1'],
    t['pink_carpet.no_msg_2'],
    t['pink_carpet.no_msg_3'],
    t['pink_carpet.no_msg_4'],
    t['pink_carpet.no_msg_5'],
  ].filter(Boolean);

  const catMessages = [
    t['pink_carpet.cat_idle'],
    t['pink_carpet.cat_no_1'],
    t['pink_carpet.cat_no_2'],
    t['pink_carpet.cat_no_3'],
    t['pink_carpet.cat_no_4'],
  ];

  const catMood: CatMood =
    scene === 'yes'
      ? 'party'
      : noCount === 0
      ? 'idle'
      : noCount === 1
      ? 'shock'
      : noCount === 2
      ? 'judge'
      : noCount === 3
      ? 'plead'
      : 'urgent';

  const currentNoMsg = noCount > 0 ? noMessages[Math.min(noCount - 1, noMessages.length - 1)] : null;
  const currentCatMsg =
    scene === 'yes'
      ? t['yes.cat_celebrate']
      : catMessages[Math.min(noCount, catMessages.length - 1)] || t['pink_carpet.cat_idle'];

  // SCENE 0 — OPENING
  if (scene === 'opening') {
    return (
      <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col items-center justify-center bg-burgundy-950/82 px-6 text-center backdrop-blur-[2px]">
        {/* Ambient golden floating CSS particles */}
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          {Array.from({ length: 22 }).map((_, i) => (
            <span
              key={i}
              className="absolute bottom-[-10px] rounded-full bg-gold-300/75"
              style={{
                left: `${(i * 17 + 7) % 98}%`,
                width: `${2 + (i % 3) * 1.5}px`,
                height: `${2 + (i % 3) * 1.5}px`,
                animation: `particleDrift ${8 + (i % 6) * 1.6}s linear infinite`,
                animationDelay: `${-(i * 0.9)}s`,
              }}
            />
          ))}
        </div>

        <div className="relative z-10 flex max-w-xl flex-col items-center gap-5">
          <p
            className={`font-display text-3xl font-medium tracking-wide text-cream-100 transition-all duration-1000 sm:text-5xl ${
              openingStep >= 0 ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
            }`}
          >
            {t['opening.main_message']}
          </p>
          <p
            className={`font-display text-xl italic text-gold-200/90 transition-all duration-1000 sm:text-3xl ${
              openingStep >= 1 ? 'translate-y-0 opacity-100' : 'translate-y-3 opacity-0'
            }`}
          >
            {t['opening.secondary_message']}
          </p>
          <div
            className={`pt-4 transition-all duration-1000 ${
              openingStep >= 2 ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
            }`}
          >
            <button
              type="button"
              onClick={onStartExperience}
              className="group relative inline-flex items-center gap-3 overflow-hidden rounded-full border border-gold-300/70 bg-gradient-to-b from-gold-300 via-gold-400 to-gold-500 px-9 py-3.5 text-base font-semibold tracking-wider text-burgundy-950 shadow-gold-lg transition duration-300 hover:scale-105 active:scale-95 sm:text-lg"
            >
              <Sparkles className="h-4 w-4 transition-transform group-hover:rotate-12" />
              <span>{t['opening.button_label']}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SCENE 1 — BOUQUET (compact bottom caption so characters & bouquet stay completely visible on phone!)
  if (scene === 'bouquet') {
    const caption =
      bouquetStep === 'approach'
        ? t['bouquet.caption_1']
        : bouquetStep === 'kneel'
        ? t['bouquet.caption_2']
        : t['bouquet.dialogue'];
    return (
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center justify-end px-4 pb-3 sm:pb-8 safe-area-pad">
        <div
          key={bouquetStep}
          className="animate-spring-pop max-w-md rounded-2xl border border-gold-400/35 bg-burgundy-950/68 px-4 py-2 text-center shadow-luxury backdrop-blur-md sm:px-6 sm:py-3"
        >
          <p className="font-display text-base italic tracking-wide text-cream-50 sm:text-2xl">
            {caption}
          </p>
        </div>
      </div>
    );
  }

  // SCENE 2 — GALLERY (supports persistent click-to-focus photo/video mode + clean top caption)
  if (scene === 'gallery') {
    if (focusedFrame) {
      const isFocusedVideo = Boolean(focusedFrame.url && focusedFrame.mediaType === 'video');
      return (
        <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-3 sm:p-7 safe-area-pad">
          <div className="flex items-center justify-between">
            <span className="rounded-full border border-gold-400/45 bg-burgundy-950/80 px-3.5 py-1 text-[10px] font-semibold uppercase tracking-[0.22em] text-gold-200 backdrop-blur-md sm:text-[11px]">
              {focusedFrame.isSecret
                ? `Secret Memory #${focusedFrame.slotNumber}`
                : `Memory ${focusedFrame.slotNumber} / ${totalFrameSlots}`}
            </span>
            <button
              type="button"
              onClick={onExitFocus}
              className="pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-gold-300/60 bg-burgundy-950/85 px-3.5 py-1.5 text-xs font-semibold text-gold-100 shadow-luxury backdrop-blur-md transition hover:bg-burgundy-900 active:scale-95 sm:px-4 sm:py-2"
            >
              <X className="h-4 w-4 text-gold-300" />
              <span>Back to Gallery</span>
            </button>
          </div>

          {/* Crisp full playable video with sound when a focused frame contains a video! */}
          {isFocusedVideo && (
            <div className="pointer-events-auto my-auto flex items-center justify-center px-2">
              <video
                key={focusedFrame.url}
                src={focusedFrame.url}
                controls
                autoPlay
                playsInline
                className="max-h-[58vh] w-auto max-w-[88vw] rounded-2xl border-2 border-gold-400/75 bg-black shadow-gold-lg"
              />
            </div>
          )}

          <div className="pointer-events-auto mx-auto flex w-full max-w-md items-center justify-between gap-2.5 rounded-full border border-gold-400/55 bg-burgundy-950/92 px-3 py-1.5 shadow-luxury sm:max-w-lg sm:px-4 sm:py-2">
            <button
              type="button"
              onClick={onPrevPhoto}
              aria-label="Previous frame"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold-400/40 bg-burgundy-900 text-gold-200 transition hover:border-gold-300 active:scale-95"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="min-w-0 flex-1 text-center">
              <h3 className="truncate font-display text-sm font-medium text-cream-50 sm:text-lg">
                {focusedFrame.title}
              </h3>
              {focusedFrame.caption && (
                <p className="truncate text-[10px] leading-tight text-cream-200/85 sm:text-xs">
                  {focusedFrame.caption}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onNextPhoto}
              aria-label="Next frame"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gold-400/40 bg-burgundy-900 text-gold-200 transition hover:border-gold-300 active:scale-95"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      );
    }

    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-start px-28 pt-2.5 sm:px-44 sm:pt-3 safe-area-pad">
        {galleryIntroVisible && (
          <div className="animate-spring-pop max-w-[260px] rounded-full border border-gold-400/40 bg-burgundy-950/90 px-4 py-1.5 text-center shadow-lg sm:max-w-sm">
            <p className="truncate font-display text-xs italic text-cream-100 sm:text-sm">
              {t['gallery.intro']}
            </p>
          </div>
        )}

        {activePhoto && (() => {
          const isLockedSecret =
            activePhotoIndex === totalFrameSlots - 1 && !secretUnlocked;
          return (
            <div className="pointer-events-auto inline-flex max-w-[230px] items-center gap-2 rounded-full border border-gold-400/50 bg-burgundy-950/92 px-3 py-1 shadow-lg sm:max-w-xs sm:px-3.5 sm:py-1.5">
              <span className="shrink-0 rounded-full bg-gold-400/20 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-gold-200">
                {activePhotoIndex + 1}/{totalFrameSlots}
              </span>
              <div className="min-w-0 text-left">
                <h3 className="truncate font-display text-xs font-medium leading-tight text-cream-50 sm:text-sm">
                  {isLockedSecret ? 'Locked Secret' : activePhoto.title}
                </h3>
                {isLockedSecret ? (
                  <p className="truncate text-[9px] leading-tight text-gold-200/85 sm:text-[10px]">
                    Tap frame to enter PIN
                  </p>
                ) : (
                  activePhoto.caption && (
                    <p className="truncate text-[9px] leading-tight text-cream-200/80 sm:text-[10px]">
                      {activePhoto.caption}
                    </p>
                  )
                )}
              </div>
            </div>
          );
        })()}
      </div>
    );
  }

  // SCENE 3 & 4 — PINK CARPET QUESTION (compact on phone landscape so bulb, candles & couple shine!)
  if (scene === 'pink_carpet') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 py-2.5 sm:py-6 safe-area-pad">
        {/* Grand Screen Question */}
        <div className="mt-8 max-w-xl rounded-2xl border border-gold-400/50 bg-burgundy-950/72 px-4 py-2 text-center shadow-luxury backdrop-blur-md sm:mt-4 sm:rounded-3xl sm:px-9 sm:py-4">
          <h2 className="font-display text-lg font-medium leading-tight tracking-wide text-cream-50 sm:text-3xl">
            {t['pink_carpet.question']}
          </h2>
          {currentNoMsg && (
            <p
              key={noCount}
              className="animate-spring-pop mt-1 text-xs font-medium text-blush-200 sm:text-sm"
            >
              {currentNoMsg}
            </p>
          )}
        </div>

        {/* Bottom interactive zone with animated cat & spring-scaled buttons */}
        <div className="pointer-events-auto flex w-full max-w-xl flex-col items-center gap-3 pb-1 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div className="order-1 sm:order-2">
            <CatCharacter2D mood={catMood} message={currentCatMsg} />
          </div>

          <div className="order-2 flex flex-wrap items-center justify-center gap-4 sm:order-1">
            <button
              type="button"
              onClick={onPressYes}
              style={{
                transform: `scale(${yesScale})`,
                transition: 'transform 420ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
              className="origin-center rounded-full border border-gold-200 bg-gradient-to-b from-gold-300 via-gold-400 to-gold-500 px-8 py-3 text-base font-bold tracking-wide text-burgundy-950 shadow-gold-lg active:brightness-95 sm:px-9 sm:py-3.5 sm:text-lg"
            >
              {t['pink_carpet.yes_button']}
            </button>

            <button
              type="button"
              onClick={onPressNo}
              style={{
                transform: `scale(${noScale})`,
                transition: 'transform 380ms cubic-bezier(0.34, 1.56, 0.64, 1)',
              }}
              className="origin-center rounded-full border border-cream-200/40 bg-burgundy-900/85 px-6 py-2.5 text-sm font-medium tracking-wide text-cream-200 backdrop-blur-sm transition hover:border-blush-300/70"
            >
              {t['pink_carpet.no_button']}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // SCENE 5 — YES CELEBRATION
  if (scene === 'yes') {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center gap-5 px-6 text-center">
        <div className="animate-spring-pop rounded-3xl border border-gold-300/55 bg-burgundy-950/70 px-8 py-6 shadow-gold-lg backdrop-blur-md">
          <h2 className="font-display text-4xl font-semibold gold-text sm:text-6xl">
            {t['yes.celebration_message']}
          </h2>
          {yesStep >= 1 && (
            <p className="animate-spring-pop mt-3 font-display text-xl italic text-cream-100 sm:text-3xl">
              {t['yes.transition_message']}
            </p>
          )}
        </div>
        <CatCharacter2D mood="party" message={currentCatMsg} />
      </div>
    );
  }

  // SCENE 6 — THE LETTER
  if (scene === 'letter') {
    const activeLetter = bundle.letter;
    const title = activeLetter?.title || t['letter.heading'];
    const intro = activeLetter?.intro_text || t['letter.intro_text'];
    const signature = activeLetter?.signature || t['letter.signature'];
    const bodyHtml = activeLetter?.body_html || '<p>Happy New Year 2027.</p>';

    if (!sealBroken) {
      return (
        <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-burgundy-950/65 px-4 py-4 backdrop-blur-[3px] safe-area-pad">
          <div className="parchment-paper relative flex w-full max-w-md flex-col items-center justify-center rounded-2xl border-2 border-gold-500/75 px-8 py-10 text-center text-burgundy-950 shadow-luxury sm:py-12">
            {/* Subtle envelope diagonal crease lines */}
            <div className="pointer-events-none absolute inset-2.5 rounded-xl border border-gold-500/45" />
            <svg
              viewBox="0 0 400 260"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-25"
              preserveAspectRatio="none"
            >
              <path d="M 0 0 L 200 135 L 400 0" fill="none" stroke="#8b6914" strokeWidth="1.5" />
              <path d="M 0 260 L 145 145 M 400 260 L 255 145" fill="none" stroke="#8b6914" strokeWidth="1.2" />
            </svg>

            <p className="relative z-10 text-[10px] font-semibold uppercase tracking-[0.28em] text-burgundy-700/80">
              {intro}
            </p>
            <h2
              dir="auto"
              className="relative z-10 mt-2 font-display text-2xl font-semibold text-burgundy-900 sm:text-3xl"
              style={{ unicodeBidi: 'plaintext', fontFamily: "'Cormorant Garamond', 'Amiri', Georgia, serif" }}
            >
              {title}
            </h2>

            <button
              type="button"
              onClick={handleBreakSeal}
              aria-label="Tap the wax seal to open the letter"
              className={`wax-seal relative z-10 mt-7 flex h-24 w-24 items-center justify-center rounded-full border-2 border-gold-300/80 font-script text-5xl text-gold-100 shadow-gold-lg transition duration-500 hover:scale-105 active:scale-95 ${
                sealCracking ? 'scale-125 opacity-0 rotate-12' : 'animate-pulse'
              }`}
            >
              M
            </button>
            <p className="relative z-10 mt-4 font-display text-sm italic text-burgundy-800/80">
              {sealCracking ? 'Opening...' : 'Tap the seal to open'}
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center gap-4 bg-burgundy-950/55 px-4 py-4 backdrop-blur-[3px] safe-area-pad sm:gap-7 sm:px-8">
        {/* Small decorative card beside the screen reading "A letter for you" */}
        <div className="hidden w-36 shrink-0 flex-col items-center rounded-2xl border border-gold-400/50 bg-burgundy-900/90 p-4 text-center shadow-luxury md:flex">
          <div className="wax-seal flex h-10 w-10 items-center justify-center rounded-full border border-gold-300/60 font-script text-lg text-gold-200">
            M
          </div>
          <p className="mt-3 font-display text-base italic text-gold-200">{intro}</p>
          <div className="mt-3 h-px w-12 bg-gold-400/40" />
          <button
            type="button"
            onClick={() => {
              analyticsTracker.trackSectionReplay('Letter reveal');
              analyticsTracker.updateLetterMetrics({ replayInc: true });
              analyticsTracker.logExpansionEvent('letter_replayed', 'letter');
              setLetterAnimKey((k) => k + 1);
            }}
            className="mt-3 flex items-center gap-1.5 text-[11px] font-medium text-cream-200/80 transition hover:text-gold-200"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t['letter.replay_button']}</span>
          </button>
        </div>

        {/* Parchment Letter */}
        <div
          key={letterAnimKey}
          className="animate-letter-unfold parchment-paper relative flex max-h-[86vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border-2 border-gold-500/70 p-5 text-burgundy-950 sm:p-7"
        >
          {/* Decorative inner gold hairline border */}
          <div className="pointer-events-none absolute inset-2.5 rounded-lg border border-gold-500/45" />

          {/* Header & wax seal */}
          <div className="relative z-10 flex items-center justify-between border-b border-gold-500/35 pb-3">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.26em] text-burgundy-700/80 md:hidden">
                {intro}
              </p>
              <h2
                dir="auto"
                className="font-display text-2xl font-semibold text-burgundy-800 sm:text-3xl"
                style={{ unicodeBidi: 'plaintext', fontFamily: "'Cormorant Garamond', 'Amiri', Georgia, serif" }}
              >
                {title}
              </h2>
            </div>
            <div className="wax-seal flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-gold-300/50 font-script text-xl text-gold-100">
              M
            </div>
          </div>

          {/* Scrollable progressive letter body (supports mixed Arabic RTL + English LTR seamlessly!) */}
          <div
            onScroll={(e) => {
              const el = e.currentTarget;
              const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
              const pct = Math.min(100, Math.round(((el.scrollTop + el.clientHeight) / Math.max(1, el.scrollHeight)) * 100));
              analyticsTracker.updateLetterMetrics({ progressPct: pct });
              if (el.scrollTop >= maxScroll - 24) {
                analyticsTracker.updateLetterMetrics({ reachedBottom: true, progressPct: 100 });
                analyticsTracker.logExpansionEvent('letter_reached_bottom', 'letter');
                analyticsTracker.logExpansionEvent('letter_reading_completed', 'letter');
              }
            }}
            className="luxury-scroll relative z-10 my-4 flex-1 overflow-y-auto pr-2 font-display text-base text-burgundy-900 sm:text-lg"
            style={{
              maskImage:
                letterRevealPct < 0.99
                  ? `linear-gradient(to bottom, black ${letterRevealPct * 115}%, transparent ${
                      letterRevealPct * 115 + 12
                    }%)`
                  : undefined,
            }}
          >
            <div
              dir="auto"
              className="letter-rich-text"
              // Rich text authored exclusively by authenticated admin Mark
              dangerouslySetInnerHTML={{ __html: bodyHtml }}
            />

            <p
              dir="auto"
              className="mt-5 font-script text-3xl text-burgundy-800 sm:text-4xl"
              style={{ unicodeBidi: 'plaintext' }}
            >
              {signature}
            </p>
          </div>

          {/* Action footer */}
          <div className="relative z-10 flex items-center justify-between gap-3 border-t border-gold-500/35 pt-3">
            <button
              type="button"
              onClick={() => {
                analyticsTracker.trackSectionReplay('Letter reveal');
                analyticsTracker.updateLetterMetrics({ replayInc: true });
                analyticsTracker.logExpansionEvent('letter_replayed', 'letter');
                setLetterAnimKey((k) => k + 1);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-burgundy-700/30 px-3 py-1.5 text-xs font-medium text-burgundy-800 transition hover:bg-burgundy-700/10 md:hidden"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t['letter.replay_button']}</span>
            </button>
            <div className="flex-1" />
            {bundle.settings.final_scene_enabled && (
              <button
                type="button"
                onClick={() => {
                  analyticsTracker.logExpansionEvent('letter_continue_clicked', 'letter');
                  onAdvanceScene();
                }}
                className="inline-flex items-center gap-2 rounded-full border border-gold-500/60 bg-burgundy-800 px-6 py-2.5 text-xs font-semibold tracking-wider text-gold-100 shadow-md transition hover:bg-burgundy-700 active:scale-95 sm:text-sm"
              >
                <Sparkles className="h-3.5 w-3.5 text-gold-300" />
                <span>
                  {!t['letter.continue_button'] ||
                  /firework/i.test(t['letter.continue_button'])
                    ? 'Step into the memories'
                    : t['letter.continue_button']}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // New expansion scenes use their own clean overlays inside PublicExperience
  if (
    scene === 'hub' ||
    scene === 'cinema' ||
    scene === 'conversation_room' ||
    scene === 'train_station'
  ) {
    return null;
  }

  // SCENE 7 — CINEMATIC ENDING: Sunset -> Starry Night -> Shooting Star -> Crane Pullback -> Fade to Black
  const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
  const blackOpacity = clamp01(
    (finaleTime - FINALE_TIMELINE.FADE_BLACK_START) /
      (FINALE_TIMELINE.FADE_BLACK_END - FINALE_TIMELINE.FADE_BLACK_START)
  );
  // Smooth sumptuous cosine curve matched EXACTLY to the audio fade-out (33.0s -> 38.2s)
  const quoteInLin = clamp01((finaleTime - FINALE_TIMELINE.QUOTE_IN) / 2.2);
  const quoteIn = 0.5 - 0.5 * Math.cos(quoteInLin * Math.PI);
  const quoteOutLin = clamp01(
    (finaleTime - FINALE_TIMELINE.QUOTE_OUT) / (FINALE_TIMELINE.FADE_OUT_MS / 1000)
  );
  const quoteOut = 0.5 + 0.5 * Math.cos(quoteOutLin * Math.PI);
  const quoteOpacity = quoteIn * quoteOut;
  // Show Replay ONLY after both text & music have completely faded out into silence
  const replayVisible = finaleTime >= FINALE_TIMELINE.REPLAY_IN;
  const finalQuote =
    t['final.quote'] || "Out of all the places in the universe, I'm glad our paths crossed.";

  return (
    <div className="pointer-events-none fixed inset-0 z-20">
      {/* Seamless cinematic fade to black over the closing wide shot */}
      <div
        className="fixed inset-0 bg-black transition-opacity duration-300"
        style={{ opacity: blackOpacity }}
      />

      {/* Centered minimal romantic quote fading out synchronously with the music */}
      <div className="fixed inset-0 flex flex-col items-center justify-center px-8 text-center">
        <p
          className="max-w-2xl font-display text-2xl font-normal italic leading-relaxed tracking-wide text-cream-50 sm:text-4xl"
          style={{ opacity: quoteOpacity }}
        >
          {finalQuote}
        </p>

        {replayVisible && (
          <div className="animate-spring-pop pointer-events-auto absolute flex flex-wrap items-center justify-center gap-3">
            {bundle.settings.replay_enabled && (
              <button
                type="button"
                onClick={onReplayExperience}
                className="inline-flex items-center gap-2 rounded-full border border-cream-200/25 bg-white/5 px-6 py-2.5 text-xs font-medium tracking-[0.22em] uppercase text-cream-200/85 transition hover:border-gold-300/60 hover:text-gold-200 active:scale-95"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>{t['ui.replay_button']}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                downloadKeepsakePostcard({
                  partnerA: bundle.settings.partner_a_name || 'Mark',
                  partnerB: bundle.settings.partner_b_name || 'Milly',
                  year: bundle.settings.new_year_number || '2027',
                  quote: finalQuote,
                })
              }
              className="inline-flex items-center gap-2 rounded-full border border-gold-400/45 bg-gold-400/12 px-5 py-2.5 text-xs font-medium tracking-[0.18em] uppercase text-gold-200 transition hover:bg-gold-400/22 active:scale-95"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save keepsake</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
