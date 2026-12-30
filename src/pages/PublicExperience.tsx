import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Lock, Maximize, Minimize, RefreshCw } from 'lucide-react';
import { Link } from 'react-router-dom';
import { audioEngine } from '../lib/audioEngine';
import { analyticsTracker } from '../lib/analyticsTracker';
import { loadExperienceBundle } from '../lib/repository';
import { loadExpansionBundle } from '../lib/expansionRepository';
import { loadSpecialJourneyBundle } from '../lib/specialJourneyRepository';
import { useOrientation } from '../lib/useOrientation';
import type { ExperienceBundle, GalleryPhoto, SceneId } from '../types/cms';
import type { ExpansionBundle } from '../types/expansion';
import type { SpecialJourneyBundle } from '../types/specialJourney';
import { ExperienceCanvas } from '../three/ExperienceCanvas';
import { preloadSuppliedBouquet } from '../three/Bouquet3D';
import { RotateOverlay } from '../components/RotateOverlay';
import { LoadingScreen } from '../components/LoadingScreen';
import { AudioControl } from '../components/AudioControl';
import { SceneHUD } from '../components/SceneHUD';
import { WalkControls, type WalkInput } from '../components/WalkControls';
import { PinVaultModal } from '../components/PinVaultModal';
import { SpecialJourneyExperience } from '../components/SpecialJourneyExperience';
import {
  getSecretFrameIndex,
  MIN_PICTURE_FRAMES,
  SECRET_FRAME_HINT,
  SECRET_FRAME_PIN,
  type GalleryFrameSlot,
} from '../three/GalleryEnvironment';

interface PublicExperienceProps {
  draftPreview?: boolean;
}

class CanvasErrorBoundary extends React.Component<
  { fallbackMessage: string; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallbackMessage: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(err: unknown) {
    console.error('[3D ErrorBoundary]', err);
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-burgundy-950 p-6 text-center">
          <div className="max-w-sm rounded-2xl border border-gold-400/35 bg-burgundy-900/90 p-6">
            <p className="font-display text-2xl text-gold-200">Mark &amp; Milly 2027</p>
            <p className="mt-2 text-sm text-cream-200/80">{this.props.fallbackMessage}</p>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export const PublicExperience: React.FC<PublicExperienceProps> = ({ draftPreview = false }) => {
  const orientation = useOrientation();
  const [bundle, setBundle] = useState<ExperienceBundle | null>(null);
  const [expansion, setExpansion] = useState<ExpansionBundle | null>(null);
  const [specialJourney, setSpecialJourney] = useState<SpecialJourneyBundle | null>(null);
  const [scene, setScene] = useState<SceneId>('opening');
  const [loadProgress, setLoadProgress] = useState(14);
  const [modelProgress, setModelProgress] = useState<{ mark: number; milly: number }>({
    mark: 0,
    milly: 0,
  });
  const [modelsLoaded, setModelsLoaded] = useState<{ mark: boolean; milly: boolean }>({
    mark: false,
    milly: false,
  });
  const [loadFailed, setLoadFailed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Choreography HUD state
  const [bouquetStep, setBouquetStep] = useState<'approach' | 'kneel' | 'receive' | 'stand' | 'done'>('approach');
  const [galleryIntroVisible, setGalleryIntroVisible] = useState(false);
  const [activePhoto, setActivePhoto] = useState<GalleryPhoto | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(-1);
  const [focusedFrameIndex, setFocusedFrameIndex] = useState<number | null>(null);
  const [focusedFrame, setFocusedFrame] = useState<GalleryFrameSlot | null>(null);
  const [totalFrameSlots, setTotalFrameSlots] = useState(MIN_PICTURE_FRAMES);
  const [galleryProgress, setGalleryProgress] = useState(0);
  const [replayNonce, setReplayNonce] = useState(0);
  const [secretUnlocked, setSecretUnlocked] = useState(false);
  const [showPinVault, setShowPinVault] = useState(false);
  const [finaleTime, setFinaleTime] = useState(0);
  const [noCount, setNoCount] = useState(0);
  const [trainPhase, setTrainPhase] = useState<string>('');
  const trainBlackElRef = useRef<HTMLDivElement | null>(null);
  const walkInputRef = useRef<WalkInput>({ x: 0, y: 0 });
  const trainStartMsRef = useRef<number>(Date.now());
  const finaleAudioPeakFiredRef = useRef(false);
  const finaleAudioFadeFiredRef = useRef(false);

  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    let active = true;
    analyticsTracker.init({ draftPreview });
    // Preload bouquet.glb quietly during Opening so Scene 1 never freezes the main thread!
    void preloadSuppliedBouquet().catch(() => {});
    loadExperienceBundle(draftPreview).then((data) => {
      if (!active) return;
      setBundle(data);
      document.title = data.settings.experience_title;
      audioEngine.configureFromBundle(data);
      const totalF = Math.max(MIN_PICTURE_FRAMES, data.photos.length);
      analyticsTracker.setFrameConfig(totalF, getSecretFrameIndex(data.photos.length) + 1);
      setLoadProgress((p) => Math.max(p, 48));
    });
    loadExpansionBundle(draftPreview)
      .then((exp) => {
        if (active) setExpansion(exp);
      })
      .catch(() => {});
    loadSpecialJourneyBundle()
      .then((sj) => {
        if (active) setSpecialJourney(sj);
      })
      .catch(() => {});

    const refreshBundle = () => {
      loadExperienceBundle(draftPreview).then((data) => {
        if (active) {
          setBundle(data);
          document.title = data.settings.experience_title;
          audioEngine.configureFromBundle(data);
        }
      });
      loadSpecialJourneyBundle()
        .then((sj) => {
          if (active) setSpecialJourney(sj);
        })
        .catch(() => {});
    };

    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'mark_milly_last_update') refreshBundle();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshBundle();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', refreshBundle);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      active = false;
      clearTimers();
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', refreshBundle);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [draftPreview]);

  // Track real fullscreen state (for hiding mobile browser bar!)
  useEffect(() => {
    const onFs = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element };
      const fs = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(fs);
      analyticsTracker.trackFullscreenChange(fs);
    };
    document.addEventListener('fullscreenchange', onFs);
    document.addEventListener('webkitfullscreenchange', onFs);
    return () => {
      document.removeEventListener('fullscreenchange', onFs);
      document.removeEventListener('webkitfullscreenchange', onFs);
    };
  }, []);

  const enterFullscreen = useCallback(async () => {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void> | void;
      };
      if (el.requestFullscreen) {
        await el.requestFullscreen({ navigationUI: 'hide' } as FullscreenOptions);
      } else if (el.webkitRequestFullscreen) {
        await el.webkitRequestFullscreen();
      }
    } catch {
      // Safari iOS or blocked contexts fail gracefully without breaking the experience
    }
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      const doc = document as Document & {
        webkitExitFullscreen?: () => Promise<void> | void;
        webkitFullscreenElement?: Element;
      };
      if (document.fullscreenElement || doc.webkitFullscreenElement) {
        if (document.exitFullscreen) await document.exitFullscreen();
        else if (doc.webkitExitFullscreen) await doc.webkitExitFullscreen();
      } else {
        await enterFullscreen();
      }
    } catch {
      // ignore gracefully
    }
  }, [enterFullscreen]);

  // Real progress bar computed directly from actual GLB download bytes
  useEffect(() => {
    if (!bundle) {
      setLoadProgress(12);
      return;
    }
    const mPct = modelsLoaded.mark ? 1 : modelProgress.mark;
    const fPct = modelsLoaded.milly ? 1 : modelProgress.milly;
    const realPct = 18 + (mPct * 0.5 + fPct * 0.5) * 82;
    setLoadProgress(realPct);
  }, [modelsLoaded, modelProgress, bundle]);

  // Sync audio + analytics when scene transitions
  useEffect(() => {
    if (!bundle) return;
    analyticsTracker.trackSceneChange(scene);
    if (scene === 'final') {
      setFinaleTime(0);
      finaleAudioPeakFiredRef.current = false;
      finaleAudioFadeFiredRef.current = false;
    }
    if (scene !== 'opening') {
      void audioEngine.syncSceneAudio(bundle, scene);
    }
  }, [scene, bundle]);

  // Track frame focus open/close durations dynamically for every frame in the aisle
  useEffect(() => {
    if (!bundle) return;
    if (focusedFrameIndex === null) {
      analyticsTracker.closeActiveFrame();
      return;
    }
    const secretIdx = getSecretFrameIndex(bundle.photos.length);
    const isLockedFrame = focusedFrameIndex === secretIdx;
    const photo = bundle.photos[focusedFrameIndex];
    const title = isLockedFrame && !secretUnlocked
      ? `Memory #${focusedFrameIndex + 1} (Locked)`
      : photo?.title || `Memory #${focusedFrameIndex + 1}`;
    analyticsTracker.trackFrameOpen(focusedFrameIndex + 1, title, isLockedFrame);
  }, [focusedFrameIndex, bundle, secretUnlocked]);

  // Auto-advance timers for Bouquet -> Gallery and YES -> Special Journey (or Letter if disabled)
  useEffect(() => {
    clearTimers();
    if (scene === 'bouquet') {
      timersRef.current.push(window.setTimeout(() => audioEngine.playSfx('bouquet'), 2200));
      timersRef.current.push(window.setTimeout(() => setScene('gallery'), 11500));
    } else if (scene === 'yes') {
      timersRef.current.push(window.setTimeout(() => audioEngine.playSfx('hearts'), 650));
      const goSpecial = specialJourney?.config.enabled !== false;
      timersRef.current.push(
        window.setTimeout(() => setScene(goSpecial ? 'special_journey' : 'letter'), 4200)
      );
    }
    return clearTimers;
  }, [scene, specialJourney?.config.enabled]);

  const handleStartExperience = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playSfx('button_click');
    analyticsTracker.markExperienceStarted();
    void enterFullscreen();
    if (bundle) {
      void audioEngine.syncSceneAudio(bundle, 'bouquet');
    }
    setNoCount(0);
    setScene('bouquet');
  }, [bundle, enterFullscreen]);

  const trainMemoryPhotoUrls = useMemo(() => {
    if (!bundle) return [];
    const chosen = expansion?.settings.train_memory_photo_ids || [];
    if (chosen.length > 0) {
      const set = new Set(chosen);
      return bundle.photos.filter((p) => set.has(p.id)).map((p) => p.image_url).slice(0, 5);
    }
    return bundle.photos.slice(0, 4).map((p) => p.image_url);
  }, [bundle, expansion]);

  const handleAdvanceScene = useCallback(() => {
    audioEngine.playSfx('button_click');
    setScene((prev) => {
      if (prev === 'opening') return 'bouquet';
      if (prev === 'bouquet') return 'gallery';
      if (prev === 'gallery') return 'pink_carpet';
      if (prev === 'pink_carpet') return 'yes';
      if (prev === 'yes') {
        return specialJourney?.config.enabled !== false ? 'special_journey' : 'letter';
      }
      if (prev === 'special_journey') return 'letter';
      if (prev === 'letter') {
        if (!bundle?.settings.final_scene_enabled) return 'letter';
        // Admin-controlled Train toggle: if disabled, jump straight to sunset finale!
        if (expansion?.settings.train_enabled !== false) {
          trainStartMsRef.current = Date.now();
          if (trainBlackElRef.current) trainBlackElRef.current.style.opacity = '0';
          analyticsTracker.updateTrainMetrics({ entered: true });
          analyticsTracker.logExpansionEvent('final_room_entered', 'train_station');
          return 'train_station';
        }
        analyticsTracker.logExpansionEvent('finale_reached', 'final', { train_skipped: true });
        return 'final';
      }
      if (prev === 'train_station') return 'final';
      return prev;
    });
  }, [bundle, expansion]);

  const handlePressYes = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playSfx('yes_celebration');
    setScene('yes');
  }, []);

  const handlePressNo = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playSfx('button_click');
    analyticsTracker.trackNoClick();
    setNoCount((c) => c + 1);
  }, []);

  const handleReplayExperience = useCallback(() => {
    audioEngine.playSfx('button_click');
    analyticsTracker.trackFullReplay();
    clearTimers();
    setNoCount(0);
    setActivePhoto(null);
    setActivePhotoIndex(-1);
    setFocusedFrameIndex(null);
    setFocusedFrame(null);
    setGalleryProgress(0);
    setSecretUnlocked(false);
    setShowPinVault(false);
    setTrainPhase('');
    if (trainBlackElRef.current) trainBlackElRef.current.style.opacity = '0';
    setFinaleTime(0);
    finaleAudioPeakFiredRef.current = false;
    finaleAudioFadeFiredRef.current = false;
    walkInputRef.current.x = 0;
    walkInputRef.current.y = 0;
    setReplayNonce((n) => n + 1);
    loadExperienceBundle(draftPreview).then((data) => {
      setBundle(data);
      audioEngine.configureFromBundle(data);
    });
    setScene('opening');
  }, [draftPreview]);

  // Allow Escape key to exit photo focus mode cleanly
  useEffect(() => {
    if (focusedFrameIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFocusedFrameIndex(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [focusedFrameIndex]);

  const callbacks = useMemo(
    () => ({
      onBouquetStep: (step: 'approach' | 'kneel' | 'receive' | 'stand' | 'done') => setBouquetStep(step),
      onActivePhotoChange: (idx: number, photo: GalleryPhoto | null) => {
        setActivePhotoIndex(idx);
        setActivePhoto(photo);
      },
      onFocusFrameChange: (slot: GalleryFrameSlot | null, total: number) => {
        setFocusedFrame(slot);
        setTotalFrameSlots(total);
      },
      onGalleryIntro: (visible: boolean) => setGalleryIntroVisible(visible),
      onGalleryProgress: (pct: number) => setGalleryProgress(pct),
      onGalleryComplete: () => {
        timersRef.current.push(window.setTimeout(() => setScene('pink_carpet'), 350));
      },
      onFinaleTimeUpdate: (t: number) => {
        setFinaleTime(t);
        if (t >= 18.8 && !finaleAudioPeakFiredRef.current) {
          finaleAudioPeakFiredRef.current = true;
          audioEngine.swellToPeak(1.22, 3200);
        }
        if (t >= 33.0 && !finaleAudioFadeFiredRef.current) {
          finaleAudioFadeFiredRef.current = true;
          audioEngine.fadeOutAll(5200);
        }
      },
      onModelProgress: (who: 'mark' | 'milly', pct: number) =>
        setModelProgress((prev) => ({ ...prev, [who]: Math.max(prev[who], pct) })),
      onModelLoaded: (who: 'mark' | 'milly') => {
        setModelProgress((prev) => ({ ...prev, [who]: 1 }));
        setModelsLoaded((prev) => ({ ...prev, [who]: true }));
      },
      onModelError: () => {
        setLoadFailed(true);
      },
      onTrainPhase: (phase: string) => {
        setTrainPhase(phase);
        if (phase === 'doors_opened') analyticsTracker.logExpansionEvent('train_doors_opened', 'train_station');
        if (phase === 'boarded') {
          analyticsTracker.updateTrainMetrics({ boarded: true });
          analyticsTracker.logExpansionEvent('train_boarded', 'train_station');
          analyticsTracker.logExpansionEvent('train_seated', 'train_station');
        }
        if (phase === 'departed') {
          analyticsTracker.updateTrainMetrics({ departed: true });
          analyticsTracker.logExpansionEvent('train_departed', 'train_station');
        }
        if (phase === 'arrived') {
          analyticsTracker.updateTrainMetrics({ arrived: true });
          analyticsTracker.logExpansionEvent('train_arrived', 'train_station');
          analyticsTracker.logExpansionEvent('train_sunset_transition_started', 'train_station');
        }
      },
      onTrainComplete: () => {
        const dur = Math.max(1, Math.round((Date.now() - trainStartMsRef.current) / 1000));
        analyticsTracker.updateTrainMetrics({ completed: true, secInc: dur });
        analyticsTracker.logExpansionEvent('train_exited', 'train_station', {}, dur);
        analyticsTracker.logExpansionEvent('finale_reached', 'final');
        setScene('final');
        // Smoothly fade IN from pure black into the sunset scene!
        window.setTimeout(() => {
          if (trainBlackElRef.current) trainBlackElRef.current.style.opacity = '0';
        }, 120);
      },
    }),
    []
  );

  const loadingMessages = bundle
    ? [bundle.texts['ui.loading_1'], bundle.texts['ui.loading_2'], bundle.texts['ui.loading_3']]
    : ['Preparing our gallery...', 'Bringing Mark & Milly to life...', 'Lighting the candles for 2027...'];

  const isStillLoading = !bundle || (!loadFailed && !(modelsLoaded.mark && modelsLoaded.milly));

  return (
    <div className="experience-lock bg-burgundy-950">
      {/* Draft preview indicator banner */}
      {draftPreview && (
        <div className="fixed left-1/2 top-2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full border border-gold-300/60 bg-gold-400/95 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-burgundy-950 shadow-lg">
          <Lock className="h-3 w-3" />
          <span>Draft Preview Mode</span>
          <Link to="/admin" className="ml-1 underline">
            Back to Admin
          </Link>
        </div>
      )}

      {/* Portrait mode rotate prompt (mobile landscape-first!) */}
      {orientation.isPortrait && (
        <RotateOverlay
          title={bundle?.texts['ui.rotate_title'] || 'Turn your phone sideways'}
          subtitle={
            bundle?.texts['ui.rotate_subtitle'] ||
            'This experience was crafted in cinema landscape just for you.'
          }
        />
      )}

      {/* Progress-tracked loading screen */}
      <LoadingScreen progress={loadProgress} messages={loadingMessages} visible={isStillLoading} />

      {/* Main continuous 3D world */}
      {bundle && (
        <CanvasErrorBoundary fallbackMessage={bundle.texts['ui.error_asset']}>
          <ExperienceCanvas
            scene={scene}
            photos={bundle.photos}
            yearText={bundle.settings.new_year_number}
            fallbackGalleryTitle={bundle.texts['gallery.empty_title']}
            isMobile={orientation.isMobile}
            callbacks={callbacks}
            walkInputRef={walkInputRef}
            focusedFrameIndex={focusedFrameIndex}
            onSetFocusedFrameIndex={setFocusedFrameIndex}
            replayNonce={replayNonce}
            secretUnlocked={secretUnlocked}
            onRequestUnlockSecret={() => {
              audioEngine.playSfx('button_click');
              analyticsTracker.trackPinPromptOpened(getSecretFrameIndex(bundle.photos.length) + 1);
              setShowPinVault(true);
            }}
            trainMemoryPhotoUrls={trainMemoryPhotoUrls}
            trainBlackElRef={trainBlackElRef}
          />
        </CanvasErrorBoundary>
      )}

      {/* Subtle corner controls (hidden in opening & final cinema ending!) */}
      {bundle && scene !== 'opening' && scene !== 'final' && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between safe-area-pad">
          <div className="flex items-center gap-2">
            <AudioControl
              onLabel={bundle.texts['ui.music_on']}
              offLabel={bundle.texts['ui.music_off']}
              enabled={bundle.settings.music_enabled}
            />
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className="pointer-events-auto flex h-8 w-8 items-center justify-center rounded-full border border-gold-400/40 bg-burgundy-950/70 text-gold-200 shadow-lg backdrop-blur-md transition hover:border-gold-300/70 active:scale-95 sm:h-9 sm:w-9"
            >
              {isFullscreen ? <Minimize className="h-3.5 w-3.5" /> : <Maximize className="h-3.5 w-3.5" />}
            </button>
          </div>

          {bundle.settings.skip_enabled &&
            scene !== 'pink_carpet' &&
            scene !== 'yes' &&
            scene !== 'special_journey' &&
            scene !== 'letter' &&
            scene !== 'train_station' && (
              <button
                type="button"
                onClick={handleAdvanceScene}
                className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-gold-400/35 bg-burgundy-950/60 px-3 py-1.5 text-[11px] font-medium text-cream-200/90 backdrop-blur-md transition hover:border-gold-300/70 hover:text-gold-100 active:scale-95 sm:px-3.5 sm:text-xs"
              >
                <span>{bundle.texts['ui.skip_button']}</span>
                <ArrowRight className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              </button>
            )}
        </div>
      )}

      {/* Clear retry card ONLY if a model truly failed to download */}
      {loadFailed && bundle && (
        <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-burgundy-950/95 p-6 text-center backdrop-blur-md">
          <div className="max-w-sm rounded-2xl border border-gold-400/45 bg-burgundy-900 p-6 shadow-luxury">
            <p className="font-display text-2xl text-gold-200">Connection hiccup</p>
            <p className="mt-2 text-xs leading-relaxed text-cream-200/80">
              {bundle.texts['ui.error_asset']}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-gold-400 px-5 py-2 text-xs font-semibold text-burgundy-950"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Retry loading</span>
            </button>
          </div>
        </div>
      )}

      {/* Free-walk controls in the Memory Gallery */}
      {bundle && (
        <WalkControls
          active={scene === 'gallery' && focusedFrameIndex === null && !showPinVault}
          progressPct={galleryProgress}
          inputRef={walkInputRef}
        />
      )}

      {/* Subtle Train Journey status caption + 0.5s black fade curtain into Sunset */}
      {scene === 'train_station' && trainPhase === 'departed' && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex justify-center pb-5 safe-area-pad">
          <p className="rounded-full border border-gold-400/30 bg-burgundy-950/75 px-5 py-1.5 font-display text-sm italic text-gold-200 backdrop-blur-md">
            The Last Train of 2026
          </p>
        </div>
      )}
      <div
        ref={trainBlackElRef}
        className="pointer-events-none fixed inset-0 z-40 bg-black transition-opacity duration-500"
        style={{ opacity: 0 }}
      />

      {/* Secret Final Memory 4-Digit PIN Vault (Hint: "when it all began", PIN: 7924) */}
      <PinVaultModal
        open={showPinVault}
        frameNumber={getSecretFrameIndex(bundle?.photos.length ?? 0) + 1}
        hint={SECRET_FRAME_HINT}
        correctPin={SECRET_FRAME_PIN}
        onAttempt={(isCorrect) => {
          analyticsTracker.trackPinAttempt(
            getSecretFrameIndex(bundle?.photos.length ?? 0) + 1,
            isCorrect
          );
        }}
        onUnlock={() => {
          audioEngine.playSfx('yes_celebration');
          setSecretUnlocked(true);
          setShowPinVault(false);
          setFocusedFrameIndex(getSecretFrameIndex(bundle?.photos.length ?? 0));
        }}
        onClose={() => setShowPinVault(false)}
      />

      {/* Special Post-YES Interactive Journey (Keypad -> Counter -> Heart Stars -> Timeline -> Messages -> Gift -> Letter) */}
      {scene === 'special_journey' && specialJourney && (
        <SpecialJourneyExperience
          config={specialJourney.config}
          initialMessages={specialJourney.messages}
          onMessageAdded={(msg) =>
            setSpecialJourney((prev) =>
              prev ? { ...prev, messages: [...prev.messages, msg] } : prev
            )
          }
          onComplete={() => setScene('letter')}
        />
      )}

      {/* Scene Overlays & Interactive Storytelling */}
      {bundle && (
        <SceneHUD
          scene={scene}
          bundle={bundle}
          bouquetStep={bouquetStep}
          galleryIntroVisible={galleryIntroVisible}
          activePhoto={activePhoto}
          activePhotoIndex={activePhotoIndex}
          focusedFrame={focusedFrame}
          totalFrameSlots={totalFrameSlots}
          secretUnlocked={secretUnlocked}
          finaleTime={finaleTime}
          noCount={noCount}
          onStartExperience={handleStartExperience}
          onAdvanceScene={handleAdvanceScene}
          onPrevPhoto={() => {
            if (focusedFrameIndex !== null) {
              const target = (focusedFrameIndex - 1 + totalFrameSlots) % totalFrameSlots;
              const secretIdx = getSecretFrameIndex(bundle.photos.length);
              if (target === secretIdx && !secretUnlocked) {
                analyticsTracker.trackPinPromptOpened(secretIdx + 1);
                setShowPinVault(true);
              } else {
                setFocusedFrameIndex(target);
              }
            }
          }}
          onNextPhoto={() => {
            if (focusedFrameIndex !== null) {
              const target = (focusedFrameIndex + 1) % totalFrameSlots;
              const secretIdx = getSecretFrameIndex(bundle.photos.length);
              if (target === secretIdx && !secretUnlocked) {
                analyticsTracker.trackPinPromptOpened(secretIdx + 1);
                setShowPinVault(true);
              } else {
                setFocusedFrameIndex(target);
              }
            }
          }}
          onExitFocus={() => setFocusedFrameIndex(null)}
          onPressYes={handlePressYes}
          onPressNo={handlePressNo}
          onReplayExperience={handleReplayExperience}
        />
      )}
    </div>
  );
};
