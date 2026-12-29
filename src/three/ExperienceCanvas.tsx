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
  const [bouquetVisible, setBouquetVisible] = useState(false);
  const [activePhotoIndex, setActivePhotoIndex] = useState(-1);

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
    if (scene !== 'gallery') {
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

  // Explicitly clear every free-walk ref on Replay AND whenever entering gallery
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
  }, [replayNonce, walkInputRef]);

  useEffect(() => {
    sceneTimerRef.current = 0;
    lastBouquetStepRef.current = '';
    finaleElapsedRef.current = 0;
    finalePhaseRef.current = 'walk';
    lastFinaleEmitRef.current = -1;
    enteredRoomRef.current = false;
    markWaitingAtDoorRef.current = false;
    onSetFocusedFrameIndex(null);
    callbacks.onFocusFrameChange?.(null, Math.max(MIN_PICTURE_FRAMES, photos.length));

    if (scene === 'opening') {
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

    if (scene === 'opening') {
      camPosTarget.current.set(Math.sin(t * 0.25) * 0.85, 2.15 + Math.sin(t * 0.35) * 0.12, -2.9);
      camLookTarget.current.set(0, 1.38, 2.2);
    }

    // CINEMATIC 4-BEAT BOUQUET GIVING SCENE WITH SUPPLIED /models/bouquet.glb
    if (scene === 'bouquet') {
      const s = sceneTimerRef.current;
      // 0.0 -> 2.4s: approach | 2.4 -> 5.6s: KneelDown (2.77s) | 5.6 -> 8.8s: Milly receives | 8.8 -> 12.1s: StandUp (3.33s) | 12.1 -> 13.8s: Happy wide
      if (s < 2.4) {
        if (lastBouquetStepRef.current !== 'approach') {
          lastBouquetStepRef.current = 'approach';
          callbacks.onBouquetStep?.('approach');
          setMarkAnim('walk');
          setMillyAnim('idle');
        }
        markPosTarget.current.set(-0.34, 0, 1.92);
        markRotTarget.current = Math.PI * 0.46;
        const progress = Math.min(1, s / 2.2);
        const bx = THREE.MathUtils.lerp(-1.25, -0.05, progress);
        const bz = THREE.MathUtils.lerp(1.25, 1.92, progress);
        bouquetPos.current.set(bx, 1.08 + Math.sin(t * 5.2) * 0.03, bz);
        bouquetRot.current.set(0.18, -Math.PI * 0.15, Math.sin(t * 2.5) * 0.05);
        camPosTarget.current.set(-0.6 + progress * 0.4, 1.38, -0.75);
        camLookTarget.current.set(0.15, 1.18, 1.95);
      } else if (s < 5.6) {
        if (lastBouquetStepRef.current !== 'kneel') {
          lastBouquetStepRef.current = 'kneel';
          callbacks.onBouquetStep?.('kneel');
          setMarkAnim('kneel');
          setMillyAnim('surprised');
        }
        const k = Math.min(1, (s - 2.4) / 3.2);
        const orbitAngle = THREE.MathUtils.lerp(-0.35, 0.35, k);
        const dist = THREE.MathUtils.lerp(2.7, 2.25, k);
        camPosTarget.current.set(
          Math.sin(orbitAngle) * dist,
          THREE.MathUtils.lerp(1.28, 1.32, k),
          1.95 - Math.cos(orbitAngle) * dist
        );
        camLookTarget.current.set(0.18, 0.98, 2.0);
        bouquetPos.current.set(0.16, 0.92 + Math.sin(Math.min(1, k * 2) * Math.PI * 0.5) * 0.12, 1.96);
        bouquetRot.current.set(0.28, t * 0.35, 0.04);
      } else if (s < 8.8) {
        if (lastBouquetStepRef.current !== 'receive') {
          lastBouquetStepRef.current = 'receive';
          callbacks.onBouquetStep?.('receive');
          // Mark stays gracefully kneeling (KneelDown clamped at last frame) while Milly receives!
          setMillyAnim('receiveBouquet');
        }
        markPosTarget.current.set(-0.42, 0, 1.98);
        bouquetPos.current.set(0.46, 1.18 + Math.sin(t * 2.2) * 0.02, 1.98);
        bouquetRot.current.set(0.12, -Math.PI * 0.45 + Math.sin(t * 1.4) * 0.08, -0.05);
        camPosTarget.current.set(-0.38, 1.48, 0.12);
        camLookTarget.current.set(0.42, 1.22, 2.02);
      } else if (s < 12.1) {
        if (lastBouquetStepRef.current !== 'stand') {
          lastBouquetStepRef.current = 'stand';
          callbacks.onBouquetStep?.('stand');
          // Real Mixamo Crouch To Stand animation!
          setMarkAnim('standUp');
        }
        markPosTarget.current.set(-0.48, 0, 1.98);
        bouquetPos.current.set(0.46, 1.16 + Math.sin(t * 2.0) * 0.02, 1.98);
        bouquetRot.current.set(0.12, -Math.PI * 0.45 + Math.sin(t * 1.4) * 0.06, -0.04);
        camPosTarget.current.set(-0.12, 1.65, -0.85);
        camLookTarget.current.set(0.14, 1.24, 2.0);
      } else {
        if (lastBouquetStepRef.current !== 'done') {
          lastBouquetStepRef.current = 'done';
          callbacks.onBouquetStep?.('done');
          setMarkAnim('happy');
          setMillyAnim('happy');
        }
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
          millyWalkPos.current.z = THREE.MathUtils.clamp(
            millyWalkPos.current.z,
            1.2,
            metrics.roomTriggerZ + 0.6
          );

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

        if (t - lastProgressEmitRef.current > 0.1) {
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

    const moveLerp = scene === 'gallery' ? 1 - Math.exp(-dt * 12) : 1 - Math.exp(-dt * 2.8);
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

    const camLerp = 1 - Math.exp(-dt * (focusedFrameIndex !== null ? 5.2 : scene === 'gallery' ? 5.5 : 2.6));
    camera.position.lerp(camPosTarget.current, camLerp);
    currentLook.current.lerp(camLookTarget.current, camLerp * 1.15);
    camera.lookAt(currentLook.current);
  });

  const isFinale = scene === 'final';

  return (
    <>
      <color attach="background" args={[isFinale ? '#090c1a' : '#21060f']} />
      <fog
        attach="fog"
        args={[isFinale ? '#7a434a' : '#260812', isFinale ? 18 : 22, isFinale ? 88 : 96]}
      />

      {!isFinale && (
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
      {isFinale && <ambientLight intensity={0.28} color="#d9c6be" />}

      <GalleryEnvironment
        photos={photos}
        activePhotoIndex={activePhotoIndex}
        focusedPhotoIndex={focusedFrameIndex ?? -1}
        secretUnlocked={secretUnlocked}
        fallbackTitle={fallbackGalleryTitle}
        isFinale={isFinale}
        isMobile={isMobile}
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

      <SunsetFinaleScene active={isFinale} elapsedRef={finaleElapsedRef} />

      <CharacterActor
        url={MARK_MODEL_URL}
        role="mark"
        targetHeight={1.78}
        animState={markAnim}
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
        position={[0.68, 0, 1.9]}
        rotationY={-Math.PI * 0.2}
        groupRef={millyGroupRef}
        onProgress={(p) => callbacks.onModelProgress?.('milly', p)}
        onLoaded={() => callbacks.onModelLoaded?.('milly')}
        onError={(err) => callbacks.onModelError?.('milly', err)}
      />

      <Bouquet3D
        visible={bouquetVisible}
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
