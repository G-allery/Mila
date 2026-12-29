import React, { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment } from '@react-three/drei';
import * as THREE from 'three';
import { MARK_MODEL_URL, MILLY_MODEL_URL } from '../lib/supabase';
import type { GalleryPhoto, SceneId } from '../types/cms';
import type { WalkInput } from '../components/WalkControls';
import { CharacterActor } from './CharacterActor';
import type { CharacterAnimState } from './characterRig';
import { Bouquet3D } from './Bouquet3D';
import {
  buildFrameSlots,
  GalleryEnvironment,
  GALLERY_START_Z,
  getGalleryMetrics,
  HALL_WIDTH,
  MIN_PICTURE_FRAMES,
  PHOTO_SPACING,
  type GalleryFrameSlot,
} from './GalleryEnvironment';
import { PinkCarpetStage } from './PinkCarpetStage';
import {
  FallingPetals,
  FloatingHearts3D,
  GoldenParticles,
} from './CelebrationEffects';
import { FINALE_TIMELINE, SunsetFinaleScene } from './SunsetFinaleScene';
import { AtriumHubScene } from './AtriumHubScene';
import { VintageCinemaScene } from './VintageCinemaScene';
import { ConversationRoomScene } from './ConversationRoomScene';
import { TrainStationScene } from './TrainStationScene';
import type { CinemaConfig, ConversationMessage } from '../types/expansion';

export interface SceneChoreographyCallbacks {
  onBouquetStep?: (step: 'approach' | 'kneel' | 'receive' | 'stand' | 'done') => void;
  onActivePhotoChange?: (index: number, photo: GalleryPhoto | null) => void;
  onFocusFrameChange?: (slot: GalleryFrameSlot | null, totalSlots: number) => void;
  onGalleryIntro?: (visible: boolean) => void;
  onGalleryProgress?: (pct: number) => void;
  onGalleryComplete?: () => void;
  onFinaleTimeUpdate?: (elapsedSeconds: number) => void;
  onModelProgress?: (who: 'mark' | 'milly', pct: number) => void;
  onModelLoaded?: (who: 'mark' | 'milly') => void;
  onModelError?: (who: 'mark' | 'milly', err: Error) => void;
  onSelectHubDoor?: (door: 'cinema' | 'conversation' | 'train') => void;
  onCinemaPhase?: (phase: string) => void;
  onOpenArchive?: () => void;
  onTrainPhase?: (phase: string) => void;
  onTrainComplete?: () => void;
}

interface DirectorProps {
  scene: SceneId;
  photos: GalleryPhoto[];
  yearText: string;
  fallbackGalleryTitle: string;
  isMobile: boolean;
  callbacks: SceneChoreographyCallbacks;
  walkInputRef: React.MutableRefObject<WalkInput>;
  focusedFrameIndex: number | null;
  onSetFocusedFrameIndex: (idx: number | null) => void;
  replayNonce: number;
  secretUnlocked: boolean;
  onRequestUnlockSecret: () => void;
  cinemaConfig?: CinemaConfig | null;
  cinemaCompleted?: boolean;
  conversationCompleted?: boolean;
  trainUnlocked?: boolean;
  cinemaMovieEndedNonce?: number;
  cinemaReplayNonce?: number;
  trainMemoryPhotoUrls?: string[];
  conversationMessages?: ConversationMessage[];
  trainBlackElRef?: React.MutableRefObject<HTMLDivElement | null>;
  returnToGalleryEndNonce?: number;
  cinemaSkipToPovNonce?: number;
}

const SceneDirector: React.FC<DirectorProps> = ({
  scene,
  photos,
  yearText,
  fallbackGalleryTitle,
  isMobile,
  callbacks,
  walkInputRef,
  focusedFrameIndex,
  onSetFocusedFrameIndex,
  replayNonce,
  secretUnlocked,
  onRequestUnlockSecret,
  cinemaConfig = null,
  cinemaCompleted = false,
  conversationCompleted = false,
  trainUnlocked = false,
  cinemaMovieEndedNonce = 0,
  cinemaReplayNonce = 0,
  trainMemoryPhotoUrls = [],
  conversationMessages = [],
  trainBlackElRef,
  returnToGalleryEndNonce = 0,
  cinemaSkipToPovNonce = 0,
}) => {
  const { camera, scene: threeScene, gl } = useThree();
  const metrics = useMemo(() => getGalleryMetrics(photos.length), [photos.length]);
  const frameSlots = useMemo(
    () => buildFrameSlots(photos, fallbackGalleryTitle),
    [photos, fallbackGalleryTitle]
  );

  const markGroupRef = useRef<THREE.Group | null>(null);
  const millyGroupRef = useRef<THREE.Group | null>(null);
  const bouquetRef = useRef<THREE.Group | null>(null);

  const [markAnim, setMarkAnim] = useState<CharacterAnimState>('idle');
  const [millyAnim, setMillyAnim] = useState<CharacterAnimState>('idle');
  const [markHeadYaw, setMarkHeadYaw] = useState(0);
  const [millyHeadYaw, setMillyHeadYaw] = useState(0);
  const [bouquetVisible, setBouquetVisible] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(-1);
  const [cinemaDoorsClosed, setCinemaDoorsClosed] = useState(false);
  const [cinemaMoviePlaying, setCinemaMoviePlaying] = useState(false);
  const cinemaFadeMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const cinemaLightsRef = useRef(1.0);
  const cinemaPhaseRef = useRef<string>('');
  const cinemaPostEndTimerRef = useRef<number>(-1);
  const lastHandledMovieEndRef = useRef(0);
  const lastHandledReplayRef = useRef(0);
  const lastHandledSkipPovRef = useRef(0);
  const lastHandledReturnGalleryRef = useRef(0);
  const trainJourneyRef = useRef(0);
  const trainPhaseRef = useRef<string>('');
  const [trainDoorsOpen, setTrainDoorsOpen] = useState(false);

  const camPosTarget = useRef(new THREE.Vector3(0, 2.35, -3.4));
  const camLookTarget = useRef(new THREE.Vector3(0, 1.5, 2.2));
  const currentLook = useRef(new THREE.Vector3(0, 1.5, 2.2));

  const markPosTarget = useRef(new THREE.Vector3(-0.7, 0, 1.9));
  const millyPosTarget = useRef(new THREE.Vector3(0.7, 0, 1.9));
  const markRotTarget = useRef(Math.PI / 2);
  const millyRotTarget = useRef(-Math.PI / 2);

  // Free-walk state for Milly & independent doorway-stroll state for Mark
  const millyWalkPos = useRef(new THREE.Vector3(0.45, 0, 3.6));
  const millyWalkYaw = useRef(0);
  const markStrollPos = useRef(new THREE.Vector3(-0.85, 0, 4.4));
  const markStrollYaw = useRef(0);
  const markWaitingAtDoorRef = useRef(false);

  // Mouse & multi-touch free-look camera yaw/pitch + pinch/wheel zoom!
  const lookYawRef = useRef(0);
  const lookPitchRef = useRef(0);
  const zoomDistRef = useRef(4.1);
  const focusZoomRef = useRef(2.85);
  const touchMapRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const dragLastRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const lastActivePhotoRef = useRef(-1);
  const lastProgressEmitRef = useRef(0);
  const enteredRoomRef = useRef(false);

  const camFwd = useRef(new THREE.Vector3());
  const camRight = useRef(new THREE.Vector3());
  const moveVec = useRef(new THREE.Vector3());
  const upVec = useMemo(() => new THREE.Vector3(0, 1, 0), []);

  const bouquetPos = useRef(new THREE.Vector3(0, 0.9, 1.9));
  const bouquetRot = useRef(new THREE.Euler(0.15, 0, 0));
  const sceneTimerRef = useRef(0);
  const lastBouquetStepRef = useRef<string>('');
  const finaleElapsedRef = useRef(0);
  const finalePhaseRef = useRef<'walk' | 'pause' | 'hug'>('walk');
  const lastFinaleEmitRef = useRef(-1);

  // Silky canvas-only mouse look, 1-finger touch look, 2-finger pinch zoom & scroll-wheel zoom
  useEffect(() => {
    const dom = gl.domElement;
    const isWalkable = scene === 'gallery' || scene === 'hub' || scene === 'conversation_room';
    if (!isWalkable) {
      draggingRef.current = false;
      touchMapRef.current.clear();
      pinchDistRef.current = null;
      return;
    }

    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touchMapRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (touchMapRef.current.size === 2) {
          const pts = Array.from(touchMapRef.current.values());
          pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        }
      } else if (e.button === 0 && focusedFrameIndex === null) {
        draggingRef.current = true;
        dragLastRef.current = { x: e.clientX, y: e.clientY };
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        const prev = touchMapRef.current.get(e.pointerId);
        if (!prev) return;
        touchMapRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

        if (touchMapRef.current.size === 2) {
          // Smooth 2-finger pinch zoom (works while walking AND while inspecting a focused photo!)
          const pts = Array.from(touchMapRef.current.values());
          const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
          if (pinchDistRef.current !== null && d > 10) {
            const delta = (pinchDistRef.current - d) * 0.014;
            if (focusedFrameIndex !== null) {
              focusZoomRef.current = THREE.MathUtils.clamp(focusZoomRef.current + delta, 1.35, 4.4);
            } else {
              zoomDistRef.current = THREE.MathUtils.clamp(zoomDistRef.current + delta, 2.0, 7.2);
            }
          }
          pinchDistRef.current = d;
        } else if (touchMapRef.current.size === 1 && focusedFrameIndex === null) {
          // Smooth 1-finger touch drag camera rotation (only on canvas, never steals joystick!)
          const dx = e.clientX - prev.x;
          const dy = e.clientY - prev.y;
          lookYawRef.current -= dx * 0.0072;
          lookPitchRef.current = THREE.MathUtils.clamp(
            lookPitchRef.current - dy * 0.0046,
            -0.38,
            0.48
          );
        }
        return;
      }

      if (focusedFrameIndex !== null) return;

      if (draggingRef.current) {
        const dx = e.clientX - dragLastRef.current.x;
        const dy = e.clientY - dragLastRef.current.y;
        dragLastRef.current = { x: e.clientX, y: e.clientY };
        lookYawRef.current -= dx * 0.0048;
        lookPitchRef.current = THREE.MathUtils.clamp(
          lookPitchRef.current - dy * 0.0036,
          -0.42,
          0.52
        );
      } else if (e.pointerType === 'mouse' && !isMobile) {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        lookYawRef.current = THREE.MathUtils.lerp(lookYawRef.current, -nx * 1.15, 0.14);
        lookPitchRef.current = THREE.MathUtils.lerp(lookPitchRef.current, -ny * 0.34, 0.14);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        touchMapRef.current.delete(e.pointerId);
        if (touchMapRef.current.size < 2) pinchDistRef.current = null;
      } else {
        draggingRef.current = false;
      }
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY * 0.0032;
      if (focusedFrameIndex !== null) {
        focusZoomRef.current = THREE.MathUtils.clamp(focusZoomRef.current + delta, 1.35, 4.4);
      } else {
        zoomDistRef.current = THREE.MathUtils.clamp(zoomDistRef.current + delta, 2.0, 7.2);
      }
    };

    dom.addEventListener('pointerdown', onPointerDown);
    dom.addEventListener('pointermove', onPointerMove);
    dom.addEventListener('pointerup', onPointerUp);
    dom.addEventListener('pointercancel', onPointerUp);
    dom.addEventListener('pointerleave', onPointerUp);
    dom.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      dom.removeEventListener('pointerdown', onPointerDown);
      dom.removeEventListener('pointermove', onPointerMove);
      dom.removeEventListener('pointerup', onPointerUp);
      dom.removeEventListener('pointercancel', onPointerUp);
      dom.removeEventListener('pointerleave', onPointerUp);
      dom.removeEventListener('wheel', onWheel);
    };
  }, [gl.domElement, scene, focusedFrameIndex, isMobile]);

  // Explicitly clear every free-walk & nonce-tracking ref on Replay!
  useEffect(() => {
    millyWalkPos.current.set(0.42, 0, 3.8);
    millyWalkYaw.current = 0;
    markStrollPos.current.set(-0.75, 0, 5.2);
    markStrollYaw.current = 0;
    markWaitingAtDoorRef.current = false;
    enteredRoomRef.current = false;
    lastActivePhotoRef.current = -1;
    lookYawRef.current = 0;
    lookPitchRef.current = 0;
    zoomDistRef.current = 4.1;
    focusZoomRef.current = 2.85;
    touchMapRef.current.clear();
    pinchDistRef.current = null;
    draggingRef.current = false;
    walkInputRef.current.x = 0;
    walkInputRef.current.y = 0;
    lastHandledMovieEndRef.current = cinemaMovieEndedNonce;
    lastHandledReplayRef.current = cinemaReplayNonce;
    lastHandledSkipPovRef.current = cinemaSkipToPovNonce;
    lastHandledReturnGalleryRef.current = returnToGalleryEndNonce;
    cinemaPostEndTimerRef.current = -1;
    cinemaPhaseRef.current = '';
    if (markGroupRef.current) markGroupRef.current.visible = true;
    if (millyGroupRef.current) millyGroupRef.current.visible = true;
  }, [replayNonce, walkInputRef]);

  useEffect(() => {
    sceneTimerRef.current = 0;
    lastBouquetStepRef.current = '';
    finaleElapsedRef.current = 0;
    finalePhaseRef.current = 'walk';
    lastFinaleEmitRef.current = -1;
    enteredRoomRef.current = false;
    markWaitingAtDoorRef.current = false;
    setMarkHeadYaw(0);
    setMillyHeadYaw(0);
    cinemaPhaseRef.current = '';
    cinemaPostEndTimerRef.current = -1;
    setCinemaDoorsClosed(false);
    setCinemaMoviePlaying(false);
    if (cinemaFadeMatRef.current) cinemaFadeMatRef.current.opacity = 0;
    cinemaLightsRef.current = 1.0;
    trainPhaseRef.current = '';
    trainJourneyRef.current = 0;
    setTrainDoorsOpen(false);
    onSetFocusedFrameIndex(null);
    callbacks.onFocusFrameChange?.(null, Math.max(MIN_PICTURE_FRAMES, photos.length));

    if (scene === 'hub') {
      setBouquetVisible(false);
      setMarkAnim('idle');
      setMillyAnim('idle');
      millyWalkPos.current.set(0.0, 0, -2.6);
      millyWalkYaw.current = 0;
      lookYawRef.current = 0;
      lookPitchRef.current = 0;
      zoomDistRef.current = 4.2;
      markPosTarget.current.set(-1.35, 0, 1.8);
      millyPosTarget.current.set(0.0, 0, -2.6);
      markRotTarget.current = Math.PI;
      millyRotTarget.current = 0;
      if (markGroupRef.current) markGroupRef.current.position.set(-1.35, 0, 1.8);
      if (millyGroupRef.current) millyGroupRef.current.position.set(0.0, 0, -2.6);
    } else if (scene === 'cinema') {
      setBouquetVisible(false);
      setMarkAnim('walk');
      setMillyAnim('walk');
      // Always snapshot current nonces on entry so stale values can NEVER auto-skip to the end!
      lastHandledMovieEndRef.current = cinemaMovieEndedNonce;
      lastHandledReplayRef.current = cinemaReplayNonce;
      lastHandledSkipPovRef.current = cinemaSkipToPovNonce;
      cinemaPostEndTimerRef.current = -1;
      cinemaPhaseRef.current = '';
      markPosTarget.current.set(-0.58, 0, -5.8);
      millyPosTarget.current.set(0.58, 0, -5.8);
      markRotTarget.current = 0;
      millyRotTarget.current = 0;
      if (markGroupRef.current) {
        markGroupRef.current.visible = true;
        markGroupRef.current.position.set(-0.58, 0, -5.8);
      }
      if (millyGroupRef.current) {
        millyGroupRef.current.visible = true;
        millyGroupRef.current.position.set(0.58, 0, -5.8);
      }
    } else if (scene === 'conversation_room') {
      setBouquetVisible(false);
      setMarkAnim('idle');
      setMillyAnim('idle');
      millyWalkPos.current.set(0.45, 0, -1.6);
      millyWalkYaw.current = 0;
      lookYawRef.current = 0;
      lookPitchRef.current = 0;
      zoomDistRef.current = 4.0;
      markPosTarget.current.set(-1.6, 0, 1.2);
      millyPosTarget.current.set(0.45, 0, -1.6);
      markRotTarget.current = 0.5;
      millyRotTarget.current = 0;
      if (markGroupRef.current) markGroupRef.current.position.set(-1.6, 0, 1.2);
      if (millyGroupRef.current) millyGroupRef.current.position.set(0.45, 0, -1.6);
    } else if (scene === 'train_station') {
      setBouquetVisible(false);
      setMarkAnim('walk');
      setMillyAnim('walk');
      markPosTarget.current.set(-0.72, 0, -2.2);
      millyPosTarget.current.set(0.72, 0, -2.2);
      markRotTarget.current = 0;
      millyRotTarget.current = 0;
      if (markGroupRef.current) markGroupRef.current.position.set(-0.72, 0, -2.2);
      if (millyGroupRef.current) millyGroupRef.current.position.set(0.72, 0, -2.2);
    } else if (scene === 'opening') {
      setActivePhotoIndex(-1);
      setBouquetVisible(false);
      setMarkAnim('idle');
      setMillyAnim('idle');
      markPosTarget.current.set(-0.68, 0, 1.9);
      millyPosTarget.current.set(0.68, 0, 1.9);
      markRotTarget.current = Math.PI * 0.18;
      millyRotTarget.current = -Math.PI * 0.18;
    } else if (scene === 'bouquet') {
      setActivePhotoIndex(-1);
      setBouquetVisible(true);
      markPosTarget.current.set(-1.65, 0, 1.2);
      millyPosTarget.current.set(0.68, 0, 2.05);
      markRotTarget.current = Math.PI * 0.44;
      millyRotTarget.current = -Math.PI * 0.48;
      setMarkAnim('walk');
      setMillyAnim('idle');
      if (markGroupRef.current) markGroupRef.current.position.set(-1.65, 0, 1.2);
      if (millyGroupRef.current) millyGroupRef.current.position.set(0.68, 0, 2.05);
    } else if (scene === 'gallery') {
      setBouquetVisible(false);
      lookYawRef.current = 0;
      lookPitchRef.current = 0;
      lastActivePhotoRef.current = -1;
      setActivePhotoIndex(-1);
      callbacks.onActivePhotoChange?.(-1, null);
      callbacks.onGalleryIntro?.(true);
      callbacks.onGalleryProgress?.(0);

      // Milly starts freely near the entrance; Mark walks ahead independently to wait by the lit doorway!
      millyWalkPos.current.set(0.42, 0, 3.8);
      millyWalkYaw.current = 0;
      markStrollPos.current.set(-0.75, 0, 5.2);
      markStrollYaw.current = 0;
      if (millyGroupRef.current) millyGroupRef.current.position.copy(millyWalkPos.current);
      if (markGroupRef.current) markGroupRef.current.position.copy(markStrollPos.current);

      setMarkAnim('walk');
      setMillyAnim('idle');
    } else if (scene === 'pink_carpet') {
      setActivePhotoIndex(-1);
      callbacks.onActivePhotoChange?.(-1, null);
      callbacks.onGalleryIntro?.(false);
      setBouquetVisible(false);
      const standZ = metrics.stageScreenZ - 4.0;
      markPosTarget.current.set(-0.48, 0, standZ);
      millyPosTarget.current.set(0.48, 0, standZ);
      markRotTarget.current = 0.08;
      millyRotTarget.current = -0.08;
      setMarkAnim('idle');
      setMillyAnim('idle');
    } else if (scene === 'yes') {
      setMarkAnim('celebrate');
      setMillyAnim('happy');
    } else if (scene === 'letter') {
      setMarkAnim('idle');
      setMillyAnim('happy');
    } else if (scene === 'final') {
      setActivePhotoIndex(-1);
      setBouquetVisible(false);
      // Start the final walk together toward the cliffside sunset overlook
      if (markGroupRef.current) markGroupRef.current.position.set(-0.56, 0, -3.2);
      if (millyGroupRef.current) millyGroupRef.current.position.set(0.56, 0, -3.2);
      markPosTarget.current.set(-0.46, 0, 2.35);
      millyPosTarget.current.set(0.46, 0, 2.35);
      markRotTarget.current = 0;
      millyRotTarget.current = 0;
      setMarkAnim('walk');
      setMillyAnim('walk');
    }
  }, [scene, metrics.stageScreenZ]);

  // Notify HUD whenever focused frame changes
  useEffect(() => {
    if (focusedFrameIndex === null) {
      callbacks.onFocusFrameChange?.(null, frameSlots.length);
      return;
    }
    const slot = frameSlots[focusedFrameIndex];
    if (slot) {
      callbacks.onFocusFrameChange?.(slot, frameSlots.length);
      callbacks.onGalleryIntro?.(false);
    }
  }, [focusedFrameIndex, frameSlots]);

  // Trigger Cinema ending POV sequence ONLY on a genuinely NEW movie-ended or skip event!
  useEffect(() => {
    if (
      scene === 'cinema' &&
      cinemaMovieEndedNonce > 0 &&
      cinemaMovieEndedNonce !== lastHandledMovieEndRef.current
    ) {
      lastHandledMovieEndRef.current = cinemaMovieEndedNonce;
      setCinemaMoviePlaying(false);
      cinemaPostEndTimerRef.current = 0;
      cinemaPhaseRef.current = 'movie_ended';
      callbacks.onCinemaPhase?.('movie_ended');
    }
  }, [cinemaMovieEndedNonce, scene, callbacks]);

  useEffect(() => {
    if (
      scene === 'cinema' &&
      cinemaSkipToPovNonce > 0 &&
      cinemaSkipToPovNonce !== lastHandledSkipPovRef.current
    ) {
      lastHandledSkipPovRef.current = cinemaSkipToPovNonce;
      setCinemaMoviePlaying(false);
      setMarkAnim('sit');
      setMillyAnim('sit');
      markPosTarget.current.set(-0.58, 0, 0.22);
      millyPosTarget.current.set(0.58, 0, 0.22);
      if (markGroupRef.current) markGroupRef.current.position.set(-0.58, 0, 0.22);
      if (millyGroupRef.current) millyGroupRef.current.position.set(0.58, 0, 0.22);
      cinemaPostEndTimerRef.current = 1.45; // jump straight to Mark POV looking at Milly!
      cinemaPhaseRef.current = 'movie_ended';
      callbacks.onCinemaPhase?.('movie_ended');
    }
  }, [cinemaSkipToPovNonce, scene, callbacks]);

  // Allow discreet movie replay without repeating the entrance walk!
  useEffect(() => {
    if (
      scene === 'cinema' &&
      cinemaReplayNonce > 0 &&
      cinemaReplayNonce !== lastHandledReplayRef.current
    ) {
      lastHandledReplayRef.current = cinemaReplayNonce;
      cinemaPostEndTimerRef.current = -1;
      if (cinemaFadeMatRef.current) cinemaFadeMatRef.current.opacity = 0;
      cinemaLightsRef.current = 0.14;
      setMarkHeadYaw(0);
      setMillyHeadYaw(0);
      setMarkAnim('sit');
      setMillyAnim('sit');
      cinemaPhaseRef.current = 'playing';
      setCinemaMoviePlaying(true);
      callbacks.onCinemaPhase?.('movie_replayed');
    }
  }, [cinemaReplayNonce, scene, callbacks]);

  // When returning from Cinema or Messages Room back to the gallery, spawn Milly right beside the 2 side doors!
  useEffect(() => {
    if (
      scene === 'gallery' &&
      returnToGalleryEndNonce > 0 &&
      returnToGalleryEndNonce !== lastHandledReturnGalleryRef.current
    ) {
      lastHandledReturnGalleryRef.current = returnToGalleryEndNonce;
      const endZ = metrics.archwayZ - 4.2;
      millyWalkPos.current.set(0.0, 0, endZ);
      millyWalkYaw.current = 0;
      markStrollPos.current.set(-1.05, 0, metrics.archwayZ - 1.55);
      markWaitingAtDoorRef.current = true;
      if (millyGroupRef.current) millyGroupRef.current.position.set(0.0, 0, endZ);
      if (markGroupRef.current) markGroupRef.current.position.copy(markStrollPos.current);
      setMarkAnim('idle');
      setMillyAnim('idle');
    }
  }, [returnToGalleryEndNonce, scene, metrics.archwayZ]);

  // Pre-allocated color objects (zero GC per frame)
  const bgGalleryColor = useMemo(() => new THREE.Color('#21060f'), []);
  const bgFinaleColor = useMemo(() => new THREE.Color('#090c1a'), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    sceneTimerRef.current += dt;

    const targetBg = scene === 'final' ? bgFinaleColor : bgGalleryColor;
    if (threeScene.background instanceof THREE.Color) {
      threeScene.background.lerp(targetBg, dt * 2.5);
    } else {
      threeScene.background = targetBg.clone();
    }

    // ================= NEW EXPANSION SCENES =================
    // Free-walk helper inside Atrium Hub & Messages Room (NOT inside Cinema!)
    if (scene === 'hub' || scene === 'conversation_room') {
      const inp = walkInputRef.current;
      const inputMag = Math.min(1, Math.hypot(inp.x, inp.y));
      const isMoving = inputMag > 0.08;

      camera.getWorldDirection(camFwd.current);
      camFwd.current.y = 0;
      if (camFwd.current.lengthSq() < 0.0001) camFwd.current.set(0, 0, 1);
      camFwd.current.normalize();
      camRight.current.crossVectors(camFwd.current, upVec).normalize();

      moveVec.current
        .set(0, 0, 0)
        .addScaledVector(camFwd.current, inp.y)
        .addScaledVector(camRight.current, inp.x);

      if (isMoving && moveVec.current.lengthSq() > 0.001) {
        moveVec.current.normalize();
        const spd = 3.55 * inputMag;
        const nx = millyWalkPos.current.x + moveVec.current.x * spd * dt;
        const nz = millyWalkPos.current.z + moveVec.current.z * spd * dt;
        if (scene === 'hub') {
          millyWalkPos.current.x = THREE.MathUtils.clamp(nx, -7.2, 7.2);
          millyWalkPos.current.z = THREE.MathUtils.clamp(nz, -4.5, 4.6);
        } else {
          // Keep outside central archive table collision cylinder (0, 3.2, r=1.9)
          const cx = THREE.MathUtils.clamp(nx, -5.2, 5.2);
          const cz = THREE.MathUtils.clamp(nz, -3.2, 6.2);
          if (Math.hypot(cx, cz - 3.2) > 2.05) {
            millyWalkPos.current.x = cx;
            millyWalkPos.current.z = cz;
          }
        }
        const yaw = Math.atan2(moveVec.current.x, moveVec.current.z);
        const diff = Math.atan2(
          Math.sin(yaw - millyWalkYaw.current),
          Math.cos(yaw - millyWalkYaw.current)
        );
        millyWalkYaw.current += diff * (1 - Math.exp(-dt * 10));
        setMillyAnim((prev) => (prev === 'walk' ? prev : 'walk'));
      } else {
        setMillyAnim((prev) => (prev === 'idle' ? prev : 'idle'));
      }

      millyPosTarget.current.copy(millyWalkPos.current);
      millyRotTarget.current = millyWalkYaw.current;

      const dist = zoomDistRef.current;
      const yaw = lookYawRef.current;
      const pitch = lookPitchRef.current;
      camPosTarget.current.set(
        millyWalkPos.current.x - Math.sin(yaw) * Math.cos(pitch) * dist,
        THREE.MathUtils.clamp(1.78 + Math.sin(pitch) * dist * 0.65, 0.9, 4.6),
        millyWalkPos.current.z - Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camLookTarget.current.set(
        millyWalkPos.current.x + Math.sin(yaw) * 2.2,
        1.48 - Math.sin(pitch) * 1.4,
        millyWalkPos.current.z + Math.cos(yaw) * 2.2
      );

      // Walk-up door triggers inside the Atrium Hub (after short entry grace period)
      if (scene === 'hub' && sceneTimerRef.current > 0.75) {
        const px = millyWalkPos.current.x;
        const pz = millyWalkPos.current.z;
        if (pz > 3.9 && px < -3.8) {
          callbacks.onSelectHubDoor?.('cinema');
        } else if (pz > 3.9 && px > 3.8) {
          callbacks.onSelectHubDoor?.('conversation');
        } else if (pz > 4.2 && Math.abs(px) < 1.5 && trainUnlocked) {
          callbacks.onSelectHubDoor?.('train');
        }
      }
    }

    if (scene === 'cinema') {
      const s = sceneTimerRef.current;
      if (cinemaPostEndTimerRef.current >= 0) {
        cinemaPostEndTimerRef.current += dt;
        const p = cinemaPostEndTimerRef.current;
        if (p < 1.4) {
          // Zero-setState direct material update (eliminates 60fps React lag!)
          if (cinemaFadeMatRef.current) {
            cinemaFadeMatRef.current.opacity = THREE.MathUtils.clamp(p / 1.2, 0, 1);
          }
          cinemaLightsRef.current = THREE.MathUtils.lerp(cinemaLightsRef.current, 0.08, dt * 1.5);
          setMarkHeadYaw(0);
          setMillyHeadYaw(0);
        } else if (p < 4.8) {
          // Shot 1 — Mark's POV: Milly turns RIGHT (-0.82) to look DIRECTLY into Mark's eyes!
          if (cinemaPhaseRef.current !== 'mark_pov') {
            cinemaPhaseRef.current = 'mark_pov';
            setMarkHeadYaw(0.82);
            setMillyHeadYaw(-0.82);
            callbacks.onCinemaPhase?.('mark_pov_started');
          }
          camPosTarget.current.set(-0.56, 1.18, 0.34);
          camLookTarget.current.set(0.58, 1.14, 0.36);
        } else if (p < 8.2) {
          // Shot 2 — Milly's POV: Mark turns LEFT (+0.82) to look DIRECTLY into Milly's eyes!
          if (cinemaPhaseRef.current !== 'milly_pov') {
            cinemaPhaseRef.current = 'milly_pov';
            setMarkHeadYaw(0.82);
            setMillyHeadYaw(-0.82);
            callbacks.onCinemaPhase?.('milly_pov_started');
          }
          camPosTarget.current.set(0.56, 1.14, 0.34);
          camLookTarget.current.set(-0.58, 1.16, 0.36);
        } else if (p < 10.6) {
          // Fade smoothly to black AFTER they look at each other — NO awkward standing up!
          if (cinemaPhaseRef.current !== 'fade_exit') {
            cinemaPhaseRef.current = 'fade_exit';
            setMarkHeadYaw(0.58);
            setMillyHeadYaw(-0.58);
          }
          const b = THREE.MathUtils.clamp((p - 8.2) / 1.4, 0, 1);
          if (trainBlackElRef?.current) {
            trainBlackElRef.current.style.opacity = String(b);
          }
        } else if (cinemaPhaseRef.current !== 'completed') {
          cinemaPhaseRef.current = 'completed';
          callbacks.onCinemaPhase?.('completed');
        }
      } else {
        if (s < 3.6) {
          if (cinemaPhaseRef.current !== 'entering') {
            cinemaPhaseRef.current = 'entering';
            setCinemaDoorsClosed(true);
            callbacks.onCinemaPhase?.('walking');
          }
          const k = Math.min(1, s / 3.4);
          markPosTarget.current.set(-0.58, 0, THREE.MathUtils.lerp(-5.8, 0.22, k));
          millyPosTarget.current.set(0.58, 0, THREE.MathUtils.lerp(-5.8, 0.22, k));
          markRotTarget.current = 0;
          millyRotTarget.current = 0;
          cinemaLightsRef.current = THREE.MathUtils.lerp(1.0, 0.22, k);
          camPosTarget.current.set(0, 2.4, THREE.MathUtils.lerp(-6.8, -2.8, k));
          camLookTarget.current.set(0, 1.9, 6.2);
        } else if (s < 5.2) {
          if (cinemaPhaseRef.current !== 'sitting') {
            cinemaPhaseRef.current = 'sitting';
            setMarkAnim('sit');
            setMillyAnim('sit');
            callbacks.onCinemaPhase?.('seated');
          }
          markPosTarget.current.set(-0.58, 0, 0.22);
          millyPosTarget.current.set(0.58, 0, 0.22);
          cinemaLightsRef.current = THREE.MathUtils.lerp(cinemaLightsRef.current, 0.12, dt * 2);
          camPosTarget.current.set(0, 2.02, -2.55);
          camLookTarget.current.set(0, 3.35, 10.0);
        } else if (cinemaPhaseRef.current !== 'playing') {
          cinemaPhaseRef.current = 'playing';
          cinemaLightsRef.current = 0.1;
          setCinemaMoviePlaying(true);
          callbacks.onCinemaPhase?.('projector_started');
        }
      }
    }

    if (scene === 'train_station') {
      const s = sceneTimerRef.current;
      // Snappy cinematic ride: 0->2.2s board, 2.2->4.2s (EXACTLY 2.0s moving ride!), 4.2->4.7s (0.5s fade to black!) -> open on sunset scene!
      const blackEl = trainBlackElRef?.current;
      if (s < 1.2) {
        if (trainPhaseRef.current !== 'approach') {
          trainPhaseRef.current = 'approach';
          setTrainDoorsOpen(true);
          if (blackEl) blackEl.style.opacity = '0';
          callbacks.onTrainPhase?.('doors_opened');
        }
        const k = Math.min(1, s / 1.1);
        markPosTarget.current.set(-0.68, 0, THREE.MathUtils.lerp(-2.2, 2.5, k));
        millyPosTarget.current.set(0.68, 0, THREE.MathUtils.lerp(-2.2, 2.5, k));
        markRotTarget.current = 0;
        millyRotTarget.current = 0;
        camPosTarget.current.set(-2.8 + k * 1.6, 2.25, -4.6);
        camLookTarget.current.set(0, 1.8, 3.6);
      } else if (s < 2.2) {
        if (trainPhaseRef.current !== 'boarding') {
          trainPhaseRef.current = 'boarding';
          setMarkAnim('sit');
          setMillyAnim('sit');
          setTrainDoorsOpen(false);
          callbacks.onTrainPhase?.('boarded');
        }
        markPosTarget.current.set(-0.48, 0.35, 4.1);
        millyPosTarget.current.set(0.48, 0.35, 4.1);
        camPosTarget.current.set(0, 2.1, 0.9);
        camLookTarget.current.set(0, 1.85, 6.2);
      } else if (s < 4.2) {
        // EXACTLY 2 seconds moving ride!
        if (trainPhaseRef.current !== 'riding') {
          trainPhaseRef.current = 'riding';
          callbacks.onTrainPhase?.('departed');
        }
        trainJourneyRef.current = THREE.MathUtils.clamp((s - 2.2) / 2.0, 0, 1);
        camPosTarget.current.set(Math.sin(t * 0.6) * 0.2, 2.0, 1.2);
        camLookTarget.current.set(1.4, 2.2, 12.0);
        if (blackEl) blackEl.style.opacity = '0';
      } else if (s < 4.7) {
        // EXACTLY 0.5 seconds smooth fade into black (ZERO React setState — pure DOM opacity!)
        trainJourneyRef.current = 1;
        if (blackEl) blackEl.style.opacity = String(THREE.MathUtils.clamp((s - 4.2) / 0.5, 0, 1));
      } else if (trainPhaseRef.current !== 'done') {
        trainPhaseRef.current = 'done';
        if (blackEl) blackEl.style.opacity = '1';
        callbacks.onTrainPhase?.('arrived');
        callbacks.onTrainComplete?.();
      }
    }

    if (scene === 'opening') {
      camPosTarget.current.set(Math.sin(t * 0.25) * 0.85, 2.15 + Math.sin(t * 0.35) * 0.12, -2.9);
      camLookTarget.current.set(0, 1.38, 2.2);
    }

    // CINEMATIC 4-BEAT BOUQUET GIVING SCENE WITH SUPPLIED /models/bouquet.glb
    if (scene === 'bouquet') {
      const s = sceneTimerRef.current;
      if (s < 2.4) {
        if (lastBouquetStepRef.current !== 'approach') {
          lastBouquetStepRef.current = 'approach';
          callbacks.onBouquetStep?.('approach');
          setMarkAnim('walk');
          setMillyAnim('idle');
        }
        markPosTarget.current.set(-0.34, 0, 1.92);
        markRotTarget.current = Math.PI * 0.46;
        // Bouquet rides gracefully with Mark as he strides toward Milly
        const progress = Math.min(1, s / 2.2);
        const bx = THREE.MathUtils.lerp(-1.25, -0.05, progress);
        const bz = THREE.MathUtils.lerp(1.25, 1.92, progress);
        bouquetPos.current.set(bx, 1.08 + Math.sin(t * 5.2) * 0.03, bz);
        bouquetRot.current.set(0.18, -Math.PI * 0.15, Math.sin(t * 2.5) * 0.05);
        // Low-angle cinematic side tracking shot
        camPosTarget.current.set(-0.6 + progress * 0.4, 1.38, -0.75);
        camLookTarget.current.set(0.15, 1.18, 1.95);
      } else if (s < 6.2) {
        if (lastBouquetStepRef.current !== 'kneel') {
          lastBouquetStepRef.current = 'kneel';
          callbacks.onBouquetStep?.('kneel');
          setMarkAnim('offerBouquet');
          setMillyAnim('surprised');
        }
        // Arcing 3/4 romantic hero shot with slow push-in while Mark kneels & lifts the bouquet
        const k = Math.min(1, (s - 2.4) / 3.8);
        const orbitAngle = THREE.MathUtils.lerp(-0.35, 0.35, k);
        const dist = THREE.MathUtils.lerp(2.7, 2.25, k);
        camPosTarget.current.set(
          Math.sin(orbitAngle) * dist,
          THREE.MathUtils.lerp(1.28, 1.36, k),
          1.95 - Math.cos(orbitAngle) * dist
        );
        camLookTarget.current.set(0.18, 1.02, 2.0);
        // Lift the supplied bouquet gently upward toward Milly
        bouquetPos.current.set(0.16, 0.96 + Math.sin(Math.min(1, k * 2) * Math.PI * 0.5) * 0.12, 1.96);
        bouquetRot.current.set(0.28, t * 0.35, 0.04);
      } else if (s < 9.6) {
        if (lastBouquetStepRef.current !== 'receive') {
          lastBouquetStepRef.current = 'receive';
          callbacks.onBouquetStep?.('receive');
          setMarkAnim('idle');
          setMillyAnim('receiveBouquet');
        }
        // Smooth arc transferring the glowing bouquet into Milly's cradled hands
        markPosTarget.current.set(-0.48, 0, 1.98);
        bouquetPos.current.set(0.46, 1.18 + Math.sin(t * 2.2) * 0.02, 1.98);
        bouquetRot.current.set(0.12, -Math.PI * 0.45 + Math.sin(t * 1.4) * 0.08, -0.05);
        // Sweeping reveal framing Milly's warm reaction
        camPosTarget.current.set(-0.38, 1.56, 0.12);
        camLookTarget.current.set(0.48, 1.28, 2.02);
      } else {
        if (lastBouquetStepRef.current !== 'done') {
          lastBouquetStepRef.current = 'done';
          callbacks.onBouquetStep?.('done');
          setMarkAnim('happy');
          setMillyAnim('happy');
        }
        // Classic wide romantic pull-back before strolling down the long gallery aisle
        camPosTarget.current.set(0.0, 1.85, -1.35);
        camLookTarget.current.set(0.1, 1.28, 2.0);
        bouquetPos.current.set(0.46, 1.16, 1.98);
      }
    }

    // SCENE 2 — FREE PLAYER CONTROL + MOUSE LOOK + CLICK-TO-FOCUS + MARK WAITING AT DOORWAY
    if (scene === 'gallery') {
      // Mark ALWAYS strolls independently forward toward the lit Message Room door & waits for Milly!
      const doorWaitX = -1.05;
      const doorWaitZ = metrics.archwayZ - 1.55;
      if (!markWaitingAtDoorRef.current) {
        const dx = doorWaitX - markStrollPos.current.x;
        const dz = doorWaitZ - markStrollPos.current.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.25) {
          const markSpeed = 3.15;
          const step = Math.min(dist, markSpeed * dt);
          markStrollPos.current.x += (dx / dist) * step;
          markStrollPos.current.z += (dz / dist) * step;
          const yaw = Math.atan2(dx, dz);
          const diff = Math.atan2(
            Math.sin(yaw - markStrollYaw.current),
            Math.cos(yaw - markStrollYaw.current)
          );
          markStrollYaw.current += diff * (1 - Math.exp(-dt * 6));
          setMarkAnim((prev) => (prev === 'walk' ? prev : 'walk'));
        } else {
          markWaitingAtDoorRef.current = true;
          setMarkAnim('idle');
        }
      } else {
        // Turn gently to face back down the aisle toward Milly while waiting patiently at the doorway!
        const toMillyYaw = Math.atan2(
          millyWalkPos.current.x - markStrollPos.current.x,
          millyWalkPos.current.z - markStrollPos.current.z
        );
        const diff = Math.atan2(
          Math.sin(toMillyYaw - markStrollYaw.current),
          Math.cos(toMillyYaw - markStrollYaw.current)
        );
        markStrollYaw.current += diff * (1 - Math.exp(-dt * 3.5));
        setMarkAnim((prev) => (prev === 'idle' ? prev : 'idle'));
      }
      markPosTarget.current.copy(markStrollPos.current);
      markRotTarget.current = markStrollYaw.current;

      // IF A PICTURE FRAME IS CLICKED/FOCUSED: lock camera directly onto that frame with pinch/scroll zoom!
      if (focusedFrameIndex !== null && frameSlots[focusedFrameIndex]) {
        const slot = frameSlots[focusedFrameIndex];
        const isLeftWall = slot.x < 0;
        const camX = isLeftWall ? slot.x + focusZoomRef.current : slot.x - focusZoomRef.current;
        camPosTarget.current.set(camX, 2.15, slot.z);
        camLookTarget.current.set(slot.x, 2.15, slot.z);
        setMillyAnim((prev) => (prev === 'idle' ? prev : 'idle'));
      } else {
        // Free player movement for Milly (right-side mobile joystick OR WASD/Arrow keys)
        const inp = walkInputRef.current;
        const inputMag = Math.min(1, Math.hypot(inp.x, inp.y));
        const isMoving = inputMag > 0.08;

        if (isMoving && sceneTimerRef.current > 0.4) {
          callbacks.onGalleryIntro?.(false);
        }

        // Camera-relative movement on XZ plane so controls always match where you're looking!
        camera.getWorldDirection(camFwd.current);
        camFwd.current.y = 0;
        if (camFwd.current.lengthSq() < 0.0001) camFwd.current.set(0, 0, 1);
        camFwd.current.normalize();
        camRight.current.crossVectors(camFwd.current, upVec).normalize();

        moveVec.current
          .set(0, 0, 0)
          .addScaledVector(camFwd.current, inp.y)
          .addScaledVector(camRight.current, inp.x);

        const walkSpeed = 3.65;
        if (isMoving && moveVec.current.lengthSq() > 0.001) {
          moveVec.current.normalize().multiplyScalar(walkSpeed * inputMag * dt);
          millyWalkPos.current.add(moveVec.current);

          const maxWallX = HALL_WIDTH / 2 - 0.72;
          millyWalkPos.current.x = THREE.MathUtils.clamp(millyWalkPos.current.x, -maxWallX, maxWallX);
          const maxZ = trainUnlocked ? metrics.roomTriggerZ + 0.6 : metrics.archwayZ - 0.88;
          millyWalkPos.current.z = THREE.MathUtils.clamp(millyWalkPos.current.z, 1.2, maxZ);

          const targetYaw = Math.atan2(moveVec.current.x, moveVec.current.z);
          const diff = Math.atan2(
            Math.sin(targetYaw - millyWalkYaw.current),
            Math.cos(targetYaw - millyWalkYaw.current)
          );
          millyWalkYaw.current += diff * (1 - Math.exp(-dt * 10));
        }

        setMillyAnim((prev) => {
          const want: CharacterAnimState = isMoving ? 'walk' : 'idle';
          return prev === want ? prev : want;
        });

        millyPosTarget.current.copy(millyWalkPos.current);
        millyRotTarget.current = millyWalkYaw.current;

        // Free-look chase camera orbiting around Milly with pinch/scroll zoom!
        const camDist = zoomDistRef.current;
        const yaw = lookYawRef.current;
        const pitch = lookPitchRef.current;
        const desiredCamX = millyWalkPos.current.x - Math.sin(yaw) * camDist;
        const desiredCamZ = millyWalkPos.current.z - Math.cos(yaw) * camDist;
        const clampX = THREE.MathUtils.clamp(desiredCamX, -HALL_WIDTH / 2 + 0.6, HALL_WIDTH / 2 - 0.6);

        camPosTarget.current.set(clampX, 1.98 + Math.max(-0.35, -pitch * 1.1), desiredCamZ);
        camLookTarget.current.set(
          millyWalkPos.current.x + Math.sin(yaw) * 6.5,
          1.72 + Math.sin(pitch) * 3.8,
          millyWalkPos.current.z + Math.cos(yaw) * 6.5
        );

        // Soft proximity highlight on closest frame
        let closestIdx = -1;
        let closestDist = 3.2;
        for (let i = 0; i < frameSlots.length; i++) {
          const d = Math.abs(millyWalkPos.current.z - frameSlots[i].z);
          if (d < closestDist) {
            closestDist = d;
            closestIdx = i;
          }
        }
        if (closestIdx !== lastActivePhotoRef.current) {
          lastActivePhotoRef.current = closestIdx;
          setActivePhotoIndex(closestIdx);
          const photo = photos[closestIdx] || null;
          callbacks.onActivePhotoChange?.(closestIdx, photo);
        }

        if (t - lastProgressEmitRef.current > 0.16) {
          lastProgressEmitRef.current = t;
          const pct = THREE.MathUtils.clamp(
            (millyWalkPos.current.z - 3.8) / Math.max(1, metrics.roomTriggerZ - 3.8),
            0,
            1
          );
          callbacks.onGalleryProgress?.(pct);
        }

        // Guard against stale position firing doorway transition on the very first frame after replay!
        if (
          sceneTimerRef.current > 0.35 &&
          millyWalkPos.current.z >= metrics.roomTriggerZ &&
          trainUnlocked &&
          !enteredRoomRef.current
        ) {
          enteredRoomRef.current = true;
          callbacks.onGalleryProgress?.(1);
          callbacks.onGalleryComplete?.();
        }
      }
    }

    if (scene === 'pink_carpet') {
      const standZ = metrics.stageScreenZ - 4.0;
      camPosTarget.current.set(Math.sin(t * 0.28) * 0.32, 2.08, standZ - 5.15);
      camLookTarget.current.set(0, 2.02, metrics.stageScreenZ);
    }

    if (scene === 'yes') {
      const standZ = metrics.stageScreenZ - 4.0;
      camPosTarget.current.set(0, 2.1, standZ - 2.6);
      camLookTarget.current.set(0, 2.25, metrics.stageScreenZ);
    }

    if (scene === 'letter') {
      camPosTarget.current.set(0, 2.2, metrics.stageScreenZ - 3.0);
      camLookTarget.current.set(0, 2.3, metrics.stageScreenZ);
    }

    // FINAL SCENE — Continuous Cinematic Sunset-to-Starry-Night Movie Ending (NO fireworks)
    if (scene === 'final') {
      const s = sceneTimerRef.current;
      finaleElapsedRef.current = s;

      // Throttle timeline updates to React HUD (~10Hz) for ultra-smooth fade-to-black & quote
      if (s - lastFinaleEmitRef.current > 0.1) {
        lastFinaleEmitRef.current = s;
        callbacks.onFinaleTimeUpdate?.(s);
      }

      if (s < FINALE_TIMELINE.WALK_END) {
        // 1. Final walk gradually decelerating to the scenic sunset overlook
        const p = Math.min(1, s / FINALE_TIMELINE.WALK_END);
        // Smooth ease-out deceleration so they slow naturally to a stop
        const eased = 1 - Math.pow(1 - p, 2.2);
        const z = THREE.MathUtils.lerp(-3.2, 2.35, eased);
        markPosTarget.current.set(-0.46, 0, z);
        millyPosTarget.current.set(0.46, 0, z);
        markRotTarget.current = 0;
        millyRotTarget.current = 0;
        if (p > 0.9 && finalePhaseRef.current === 'walk') {
          finalePhaseRef.current = 'pause';
          setMarkAnim('idle');
          setMillyAnim('idle');
        }
        // Intimate low rear-side tracking camera following their final walk
        camPosTarget.current.set(
          THREE.MathUtils.lerp(1.35, 0.92, eased),
          THREE.MathUtils.lerp(1.42, 1.48, eased),
          z - 3.6
        );
        camLookTarget.current.set(0, 1.48, z + 5.5);
      } else if (s < FINALE_TIMELINE.HUG_START) {
        // Quiet beat facing the golden sunset horizon together before the hug
        if (finalePhaseRef.current !== 'pause') {
          finalePhaseRef.current = 'pause';
          setMarkAnim('idle');
          setMillyAnim('idle');
        }
        markPosTarget.current.set(-0.42, 0, 2.35);
        millyPosTarget.current.set(0.42, 0, 2.35);
        camPosTarget.current.set(0.86, 1.5, -1.15);
        camLookTarget.current.set(0, 1.46, 7.5);
      } else {
        // 2. Gentle natural side hug held through sunset -> starry night -> shooting star -> crane pullback
        if (finalePhaseRef.current !== 'hug') {
          finalePhaseRef.current = 'hug';
          setMarkAnim('sideHug');
          setMillyAnim('sideHug');
        }
        markPosTarget.current.set(-0.24, 0, 2.35);
        millyPosTarget.current.set(0.22, 0, 2.35);
        markRotTarget.current = 0.03;
        millyRotTarget.current = -0.03;

        if (s < FINALE_TIMELINE.PULLBACK_START) {
          // Subtle intimate 3/4 framing during the side hug & sunset -> starry night shift
          const drift = Math.sin((s - FINALE_TIMELINE.HUG_START) * 0.22) * 0.35;
          camPosTarget.current.set(0.55 + drift, 1.48, -1.05);
          camLookTarget.current.set(0, 1.58, 9.0);
        } else {
          // 5. Sweeping cinematic crane pullback backward & upward revealing the vast starry landscape
          const p = THREE.MathUtils.clamp(
            (s - FINALE_TIMELINE.PULLBACK_START) /
              (FINALE_TIMELINE.PULLBACK_END - FINALE_TIMELINE.PULLBACK_START),
            0,
            1
          );
          const eased = p * p * (3 - 2 * p);
          camPosTarget.current.set(
            THREE.MathUtils.lerp(0.65, 0.0, eased),
            THREE.MathUtils.lerp(1.48, 5.2, eased),
            THREE.MathUtils.lerp(-1.05, -9.8, eased)
          );
          camLookTarget.current.set(0, THREE.MathUtils.lerp(1.58, 2.15, eased), 14.0);
        }
      }
    }

    const moveLerp =
      scene === 'gallery' || scene === 'hub' || scene === 'conversation_room'
        ? 1 - Math.exp(-dt * 12)
        : 1 - Math.exp(-dt * 2.8);
    if (markGroupRef.current) {
      markGroupRef.current.position.lerp(markPosTarget.current, moveLerp);
      const d = Math.atan2(
        Math.sin(markRotTarget.current - markGroupRef.current.rotation.y),
        Math.cos(markRotTarget.current - markGroupRef.current.rotation.y)
      );
      markGroupRef.current.rotation.y += d * Math.min(1, moveLerp * 1.4);
    }
    if (millyGroupRef.current) {
      millyGroupRef.current.position.lerp(millyPosTarget.current, moveLerp);
      const d = Math.atan2(
        Math.sin(millyRotTarget.current - millyGroupRef.current.rotation.y),
        Math.cos(millyRotTarget.current - millyGroupRef.current.rotation.y)
      );
      millyGroupRef.current.rotation.y += d * Math.min(1, moveLerp * 1.4);
    }
    if (bouquetRef.current) {
      bouquetRef.current.position.lerp(bouquetPos.current, 1 - Math.exp(-dt * 5));
      bouquetRef.current.rotation.set(
        THREE.MathUtils.lerp(bouquetRef.current.rotation.x, bouquetRot.current.x, 1 - Math.exp(-dt * 5)),
        THREE.MathUtils.lerp(bouquetRef.current.rotation.y, bouquetRot.current.y, 1 - Math.exp(-dt * 5)),
        THREE.MathUtils.lerp(bouquetRef.current.rotation.z, bouquetRot.current.z, 1 - Math.exp(-dt * 5))
      );
    }

    const camLerp =
      1 -
      Math.exp(
        -dt *
          (focusedFrameIndex !== null
            ? 5.2
            : scene === 'gallery' || scene === 'hub' || scene === 'conversation_room'
            ? 5.5
            : 2.6)
      );
    camera.position.lerp(camPosTarget.current, camLerp);
    currentLook.current.lerp(camLookTarget.current, camLerp * 1.15);
    camera.lookAt(currentLook.current);
  });

  const isFinale = scene === 'final';
  const isExpansionRoom =
    scene === 'hub' ||
    scene === 'cinema' ||
    scene === 'conversation_room' ||
    scene === 'train_station';

  return (
    <>
      <color attach="background" args={[isFinale ? '#090c1a' : scene === 'cinema' ? '#0d0307' : '#21060f']} />
      <fog
        attach="fog"
        args={[isFinale ? '#7a434a' : scene === 'train_station' ? '#140c18' : '#260812', isFinale ? 18 : 22, isFinale ? 88 : 96]}
      />

      {!isFinale && !isExpansionRoom && (
        <>
          <ambientLight intensity={0.56} color="#ffe9cc" />
          <hemisphereLight args={['#ffecd2', '#3a0b1a', 0.62]} />
          <directionalLight
            position={[3, 6.5, -2]}
            intensity={1.1}
            color="#ffe6bd"
          />
          <Environment preset="lobby" environmentIntensity={0.42} />
        </>
      )}
      {isExpansionRoom && (
        <>
          <ambientLight intensity={scene === 'cinema' ? 0.22 : 0.48} color="#ffe8cb" />
          <hemisphereLight args={['#ffecd2', '#260711', scene === 'cinema' ? 0.18 : 0.45]} />
        </>
      )}
      {isFinale && <ambientLight intensity={0.28} color="#d9c6be" />}

      {!isExpansionRoom && (
        <>
          <GalleryEnvironment
            photos={photos}
            activePhotoIndex={activePhotoIndex}
            focusedPhotoIndex={focusedFrameIndex ?? -1}
            secretUnlocked={secretUnlocked}
            fallbackTitle={fallbackGalleryTitle}
            isFinale={isFinale}
            isMobile={isMobile}
            showWingDoors={scene === 'gallery' || scene === 'bouquet' || scene === 'opening'}
            cinemaCompleted={cinemaCompleted}
            conversationCompleted={conversationCompleted}
            messageRoomUnlocked={trainUnlocked}
            onSelectWingDoor={(door) => {
              if (door === 'cinema') callbacks.onSelectHubDoor?.('cinema');
              else if (door === 'conversation') callbacks.onSelectHubDoor?.('conversation');
              else callbacks.onSelectHubDoor?.('train');
            }}
            onSelectFrame={
              scene === 'gallery'
                ? (slot) => {
                    if (slot.isSecret && !secretUnlocked) {
                      onRequestUnlockSecret();
                    } else {
                      onSetFocusedFrameIndex(slot.index);
                    }
                  }
                : undefined
            }
          />

          <PinkCarpetStage
            roomStartZ={metrics.roomStartZ}
            carpetStartZ={metrics.carpetStartZ}
            carpetLength={metrics.carpetLength}
            stageScreenZ={metrics.stageScreenZ}
            visible={!isFinale}
          />

          {!isFinale && (
            <GoldenParticles
              count={isMobile ? 110 : 200}
              spreadX={HALL_WIDTH - 0.8}
              spreadY={5}
              spreadZ={metrics.totalGalleryLength}
              centerZ={metrics.totalGalleryLength / 2 - 2}
              intensity={0.55}
            />
          )}

          <FallingPetals active={scene === 'bouquet'} centerZ={1.95} />
          <FloatingHearts3D active={scene === 'yes'} centerZ={metrics.stageScreenZ - 3.6} />
        </>
      )}

      <AtriumHubScene
        active={scene === 'hub'}
        cinemaCompleted={cinemaCompleted}
        conversationCompleted={conversationCompleted}
        trainUnlocked={trainUnlocked}
        onSelectDoor={(door) => callbacks.onSelectHubDoor?.(door)}
      />

      <VintageCinemaScene
        active={scene === 'cinema'}
        aspectRatio={cinemaConfig?.aspect_ratio || 1.778}
        onLightsFactorRef={cinemaLightsRef}
        fadeMeshMatRef={cinemaFadeMatRef}
        doorsClosed={cinemaDoorsClosed}
        moviePlaying={cinemaMoviePlaying}
      />

      <ConversationRoomScene
        active={scene === 'conversation_room'}
        messages={conversationMessages}
        onOpenArchive={() => callbacks.onOpenArchive?.()}
      />

      <TrainStationScene
        active={scene === 'train_station'}
        journeyProgressRef={trainJourneyRef}
        doorsOpen={trainDoorsOpen}
        memoryPhotoUrls={trainMemoryPhotoUrls}
      />

      <SunsetFinaleScene active={isFinale} elapsedRef={finaleElapsedRef} />

      <CharacterActor
        url={MARK_MODEL_URL}
        role="mark"
        targetHeight={1.78}
        animState={markAnim}
        headYawTarget={markHeadYaw}
        position={[-0.68, 0, 1.9]}
        rotationY={Math.PI * 0.2}
        groupRef={markGroupRef}
        onProgress={(p) => callbacks.onModelProgress?.('mark', p)}
        onLoaded={() => callbacks.onModelLoaded?.('mark')}
        onError={(err) => callbacks.onModelError?.('mark', err)}
      />

      <CharacterActor
        url={MILLY_MODEL_URL}
        role="milly"
        targetHeight={1.65}
        animState={millyAnim}
        headYawTarget={millyHeadYaw}
        position={[0.68, 0, 1.9]}
        rotationY={-Math.PI * 0.2}
        groupRef={millyGroupRef}
        onProgress={(p) => callbacks.onModelProgress?.('milly', p)}
        onLoaded={() => callbacks.onModelLoaded?.('milly')}
        onError={(err) => callbacks.onModelError?.('milly', err)}
      />

      <Bouquet3D
        visible={bouquetVisible && !isExpansionRoom}
        position={[0, 1.05, 1.95]}
        scale={1.08}
        bouquetRef={bouquetRef}
      />
    </>
  );
};

interface ExperienceCanvasProps {
  scene: SceneId;
  photos: GalleryPhoto[];
  yearText: string;
  fallbackGalleryTitle: string;
  isMobile: boolean;
  callbacks: SceneChoreographyCallbacks;
  walkInputRef: React.MutableRefObject<WalkInput>;
  focusedFrameIndex: number | null;
  onSetFocusedFrameIndex: (idx: number | null) => void;
  replayNonce: number;
  secretUnlocked: boolean;
  onRequestUnlockSecret: () => void;
  cinemaConfig?: CinemaConfig | null;
  cinemaCompleted?: boolean;
  conversationCompleted?: boolean;
  trainUnlocked?: boolean;
  cinemaMovieEndedNonce?: number;
  cinemaReplayNonce?: number;
  trainMemoryPhotoUrls?: string[];
  conversationMessages?: ConversationMessage[];
  trainBlackElRef?: React.MutableRefObject<HTMLDivElement | null>;
  returnToGalleryEndNonce?: number;
  cinemaSkipToPovNonce?: number;
}

export const ExperienceCanvas: React.FC<ExperienceCanvasProps> = (props) => {
  return (
    <div className="fixed inset-0 h-full w-full touch-none">
      <Canvas
        dpr={[1, 1.5]}
        camera={{ fov: props.isMobile ? 56 : 50, near: 0.1, far: 180, position: [0, 2.2, -3.2] }}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.05,
        }}
      >
        <Suspense fallback={null}>
          <SceneDirector {...props} />
        </Suspense>
      </Canvas>
    </div>
  );
};
