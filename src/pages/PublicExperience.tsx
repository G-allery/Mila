import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { Link } from 'react-router-dom';
import { audioEngine } from '../lib/audioEngine';
import { loadExperienceBundle } from '../lib/repository';
import { useOrientation } from '../lib/useOrientation';
import type { ExperienceBundle, GalleryPhoto, SceneId } from '../types/cms';
import { ExperienceCanvas } from '../three/ExperienceCanvas';
import { RotateOverlay } from '../components/RotateOverlay';
import { LoadingScreen } from '../components/LoadingScreen';
import { AudioControl } from '../components/AudioControl';
import { SceneHUD } from '../components/SceneHUD';
import { WalkControls, type WalkInput } from '../components/WalkControls';
import { MIN_PICTURE_FRAMES, type GalleryFrameSlot } from '../three/GalleryEnvironment';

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
  const [scene, setScene] = useState<SceneId>('opening');
  const [loadProgress, setLoadProgress] = useState(14);
  const [modelsLoaded, setModelsLoaded] = useState<{ mark: boolean; milly: boolean }>({
    mark: false,
    milly: false,
  });
  const [assetWarning, setAssetWarning] = useState(false);

  // Choreography HUD state
  const [bouquetStep, setBouquetStep] = useState<'approach' | 'kneel' | 'receive' | 'done'>('approach');
  const [galleryIntroVisible, setGalleryIntroVisible] = useState(false);
  const [activePhoto, setActivePhoto] = useState<GalleryPhoto | null>(null);
  const [activePhotoIndex, setActivePhotoIndex] = useState(-1);
  const [focusedFrameIndex, setFocusedFrameIndex] = useState<number | null>(null);
  const [focusedFrame, setFocusedFrame] = useState<GalleryFrameSlot | null>(null);
  const [totalFrameSlots, setTotalFrameSlots] = useState(MIN_PICTURE_FRAMES);
  const [galleryProgress, setGalleryProgress] = useState(0);
  const [noCount, setNoCount] = useState(0);
  const walkInputRef = useRef<WalkInput>({ x: 0, y: 0 });

  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    let active = true;
    loadExperienceBundle(draftPreview).then((data) => {
      if (!active) return;
      setBundle(data);
      document.title = data.settings.experience_title;
      audioEngine.configureFromBundle(data);
      setLoadProgress((p) => Math.max(p, 48));
    });

    // Reload published updates live if Mark publishes in another tab
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === 'mark_milly_last_update') {
        loadExperienceBundle(draftPreview).then((data) => {
          if (active) {
            setBundle(data);
            audioEngine.configureFromBundle(data);
          }
        });
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      active = false;
      clearTimers();
      window.removeEventListener('storage', onStorage);
    };
  }, [draftPreview]);

  // Safety timeout so loading screen never gets stuck even on slow mobile networks
  useEffect(() => {
    const id = window.setTimeout(() => {
      setLoadProgress(100);
    }, 6500);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const count = (modelsLoaded.mark ? 1 : 0) + (modelsLoaded.milly ? 1 : 0);
    if (bundle) {
      setLoadProgress(48 + count * 26);
    }
  }, [modelsLoaded, bundle]);

  // Sync audio when scene transitions
  useEffect(() => {
    if (!bundle) return;
    if (scene !== 'opening') {
      void audioEngine.syncSceneAudio(bundle, scene);
    }
  }, [scene, bundle]);

  // Auto-advance timers for Bouquet -> Gallery and YES -> Letter
  useEffect(() => {
    clearTimers();
    if (scene === 'bouquet') {
      timersRef.current.push(
        window.setTimeout(() => audioEngine.playSfx('bouquet'), 2200)
      );
      timersRef.current.push(
        window.setTimeout(() => setScene('gallery'), 11500)
      );
    } else if (scene === 'yes') {
      timersRef.current.push(
        window.setTimeout(() => audioEngine.playSfx('hearts'), 650)
      );
      timersRef.current.push(
        window.setTimeout(() => setScene('letter'), 4800)
      );
    }
    return clearTimers;
  }, [scene]);

  const handleStartExperience = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playSfx('button_click');
    if (bundle) {
      void audioEngine.syncSceneAudio(bundle, 'bouquet');
    }
    setNoCount(0);
    setScene('bouquet');
  }, [bundle]);

  const handleAdvanceScene = useCallback(() => {
    audioEngine.playSfx('button_click');
    setScene((prev) => {
      if (prev === 'opening') return 'bouquet';
      if (prev === 'bouquet') return 'gallery';
      if (prev === 'gallery') return 'pink_carpet';
      if (prev === 'pink_carpet') return 'yes';
      if (prev === 'yes') return 'letter';
      if (prev === 'letter') return bundle?.settings.final_scene_enabled ? 'final' : 'letter';
      return prev;
    });
  }, [bundle]);

  const handlePressYes = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playSfx('yes_celebration');
    setScene('yes');
  }, []);

  const handlePressNo = useCallback(() => {
    audioEngine.unlock();
    audioEngine.playSfx('button_click');
    setNoCount((c) => c + 1);
  }, []);

  const handleReplayExperience = useCallback(() => {
    audioEngine.playSfx('button_click');
    clearTimers();
    setNoCount(0);
    setActivePhoto(null);
    setActivePhotoIndex(-1);
    setScene('opening');
  }, []);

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
      onBouquetStep: (step: 'approach' | 'kneel' | 'receive' | 'done') => setBouquetStep(step),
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
        window.setTimeout(() => setScene('pink_carpet'), 450);
      },
      onFireworkBurst: () => audioEngine.playSfx('fireworks'),
      onModelLoaded: (who: 'mark' | 'milly') =>
        setModelsLoaded((prev) => ({ ...prev, [who]: true })),
      onModelError: () => {
        setAssetWarning(true);
        setLoadProgress(100);
      },
    }),
    []
  );

  const loadingMessages = bundle
    ? [bundle.texts['ui.loading_1'], bundle.texts['ui.loading_2'], bundle.texts['ui.loading_3']]
    : ['Preparing our gallery...', 'Bringing Mark & Milly to life...', 'Lighting the candles for 2027...'];

  const isStillLoading = !bundle || (loadProgress < 100 && !(modelsLoaded.mark && modelsLoaded.milly));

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
          />
        </CanvasErrorBoundary>
      )}

      {/* Subtle corner controls positioned away from important 3D focal points */}
      {bundle && scene !== 'opening' && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between safe-area-pad">
          <AudioControl
            onLabel={bundle.texts['ui.music_on']}
            offLabel={bundle.texts['ui.music_off']}
            enabled={bundle.settings.music_enabled}
          />

          {bundle.settings.skip_enabled &&
            scene !== 'pink_carpet' &&
            scene !== 'yes' &&
            scene !== 'letter' &&
            scene !== 'final' && (
              <button
                type="button"
                onClick={handleAdvanceScene}
                className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-gold-400/35 bg-burgundy-950/60 px-3.5 py-1.5 text-xs font-medium text-cream-200/90 backdrop-blur-md transition hover:border-gold-300/70 hover:text-gold-100 active:scale-95"
              >
                <span>{bundle.texts['ui.skip_button']}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
        </div>
      )}

      {/* Non-blocking graceful asset notice if a model failed to load */}
      {assetWarning && bundle && (
        <div className="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-full border border-gold-400/40 bg-burgundy-950/90 px-4 py-2 text-xs text-cream-200 shadow-lg">
          {bundle.texts['ui.error_asset']}
        </div>
      )}

      {/* Free-walk controls (joystick on the RIGHT!) — hidden while focusing on a photo */}
      {bundle && (
        <WalkControls
          active={scene === 'gallery' && focusedFrameIndex === null}
          progressPct={galleryProgress}
          inputRef={walkInputRef}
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
          noCount={noCount}
          onStartExperience={handleStartExperience}
          onAdvanceScene={handleAdvanceScene}
          onPrevPhoto={() => {
            if (focusedFrameIndex !== null) {
              setFocusedFrameIndex((focusedFrameIndex - 1 + totalFrameSlots) % totalFrameSlots);
            }
          }}
          onNextPhoto={() => {
            if (focusedFrameIndex !== null) {
              setFocusedFrameIndex((focusedFrameIndex + 1) % totalFrameSlots);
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
