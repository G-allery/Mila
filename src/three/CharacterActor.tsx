import React, { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { loadNormalizedCharacter } from './modelLoader';
import { CharacterRigController, type CharacterAnimState, type CharacterRole } from './characterRig';

interface CharacterActorProps {
  url: string;
  role: CharacterRole;
  targetHeight: number;
  animState: CharacterAnimState;
  position: [number, number, number];
  rotationY?: number;
  onProgress?: (pct: number) => void;
  onLoaded?: () => void;
  onError?: (err: Error) => void;
  onHandAnchor?: (worldPos: THREE.Vector3) => void;
  groupRef?: React.MutableRefObject<THREE.Group | null>;
  headYawTarget?: number;
}

const GLB_CACHE = new Map<
  string,
  Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[]; morphMeshes: THREE.Mesh[] }>
>();

function loadAnimatedGlb(url: string, onProgress?: (pct: number) => void) {
  const cached = GLB_CACHE.get(url);
  if (cached) {
    onProgress?.(1);
    return cached;
  }
  const loader = new GLTFLoader();
  const promise = new Promise<{
    scene: THREE.Group;
    animations: THREE.AnimationClip[];
    morphMeshes: THREE.Mesh[];
  }>((resolve, reject) => {
    loader.load(
      url,
      (gltf) => {
        const morphMeshes: THREE.Mesh[] = [];
        gltf.scene.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mesh = obj as THREE.Mesh;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            mesh.frustumCulled = false;
            if (mesh.morphTargetDictionary && mesh.morphTargetInfluences) {
              morphMeshes.push(mesh);
            }
          }
        });
        onProgress?.(1);
        resolve({ scene: gltf.scene, animations: gltf.animations || [], morphMeshes });
      },
      (ev) => {
        if (ev.total > 0 && onProgress) {
          onProgress(Math.min(0.99, ev.loaded / ev.total));
        }
      },
      (err) => {
        GLB_CACHE.delete(url);
        reject(err);
      }
    );
  });
  GLB_CACHE.set(url, promise);
  return promise;
}

function mapStateToClipName(
  state: CharacterAnimState,
  role: CharacterRole,
  clips: THREE.AnimationClip[]
): string | null {
  const has = (name: string) => clips.some((c) => c.name === name);
  switch (state) {
    case 'walk':
      // STRICTLY use the seamless looping 'Walk' clip (never fall back to StartWalking!)
      return has('Walk') ? 'Walk' : has('Idle') ? 'Idle' : null;
    case 'kneel':
    case 'offerBouquet':
      return has('KneelOfferBouquet') ? 'KneelOfferBouquet' : has('Idle') ? 'Idle' : null;
    case 'standUp':
      return has('StandUp') ? 'StandUp' : has('Idle') ? 'Idle' : null;
    case 'sit':
      // Always keep Idle playing during 'sit' so arms, shoulders, hands & breathing stay 100% natural (NEVER T-pose!)
      return has('Idle') ? 'Idle' : clips[0]?.name || null;
    case 'receiveBouquet':
      return has('ReceiveBouquet') ? 'ReceiveBouquet' : has('Happy') ? 'Happy' : null;
    case 'happy':
    case 'surprised':
      return has('Happy') ? 'Happy' : has('Idle') ? 'Idle' : null;
    case 'celebrate':
      return has('Celebrate') ? 'Celebrate' : has('Happy') ? 'Happy' : null;
    case 'sideHug':
      return has('SideHug') ? 'SideHug' : has('Idle') ? 'Idle' : null;
    case 'turnToward':
    case 'idle':
    default:
      if (role === 'mark' || role === 'milly') {
        return has('Idle') ? 'Idle' : clips[0]?.name || null;
      }
      return clips[0]?.name || null;
  }
}

// Verified target leg quaternions extracted directly from mark-animated.glb / milly-animated.glb
// (Thighs angled cleanly forward, shins straight down — ZERO T-pose because arms come untouched from Idle!)
const SIT_LEFT_UP_LEG = new THREE.Quaternion(0.058, 0.607, 0.79, -0.061).normalize();
const SIT_RIGHT_UP_LEG = new THREE.Quaternion(0.058, -0.607, 0.79, 0.061).normalize();
const SIT_KNEE_BEND = new THREE.Quaternion(-0.69, 0, 0, 0.72).normalize();

export const CharacterActor: React.FC<CharacterActorProps> = ({
  url,
  role,
  targetHeight,
  animState,
  position,
  rotationY = 0,
  onProgress,
  onLoaded,
  onError,
  onHandAnchor,
  groupRef,
  headYawTarget = 0,
}) => {
  const localRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const actionsRef = useRef<Map<string, THREE.AnimationAction>>(new Map());
  const currentActionRef = useRef<THREE.AnimationAction | null>(null);
  const clipsRef = useRef<THREE.AnimationClip[]>([]);
  const morphTargetsRef = useRef<
    {
      influences: number[];
      blink: number[];
      smile: number[];
      squint: number[];
      surprise: number[];
      jaw: number[];
    }[]
  >([]);
  const fallbackRigRef = useRef<CharacterRigController | null>(null);

  // Direct references to the REAL SkinnedMesh skeleton bones (never duplicate empty nodes!)
  const realBonesRef = useRef<{
    hips: THREE.Bone | null;
    hipsRestY: number;
    hipsParentScaleY: number;
    leftUpLeg: THREE.Bone | null;
    rightUpLeg: THREE.Bone | null;
    leftLeg: THREE.Bone | null;
    rightLeg: THREE.Bone | null;
    neck: THREE.Bone | null;
    head: THREE.Bone | null;
  }>({
    hips: null,
    hipsRestY: 0.95,
    hipsParentScaleY: 1,
    leftUpLeg: null,
    rightUpLeg: null,
    leftLeg: null,
    rightLeg: null,
    neck: null,
    head: null,
  });

  const headYawRef = useRef(0);
  const sitBlendRef = useRef(0);
  const yawQ = useRef(new THREE.Quaternion());
  const yAxis = useRef(new THREE.Vector3(0, 1, 0));

  // Subtle facial expression state (blink, smile, surprise)
  const blinkTimerRef = useRef(0);
  const nextBlinkRef = useRef(2.4 + Math.random() * 2.5);
  const smileRef = useRef(0.3);
  const surpriseRef = useRef(0);

  const [modelRoot, setModelRoot] = useState<THREE.Group | null>(null);
  const animStateRef = useRef<CharacterAnimState>(animState);
  animStateRef.current = animState;

  useEffect(() => {
    if (groupRef) groupRef.current = localRef.current;
  });

  // Load prepared animated GLB (with AnimationMixer clips) OR fall back to FBX procedural rig
  useEffect(() => {
    let active = true;
    const isGlb = /\.gl(b|tf)(\?|$)/i.test(url);

    if (isGlb) {
      loadAnimatedGlb(url, onProgress)
        .then(({ scene, animations, morphMeshes }) => {
          if (!active) return;
          // Pre-index morph targets ONCE on load (zero Object.entries GC allocations per frame!)
          morphTargetsRef.current = morphMeshes
            .filter((m) => m.morphTargetDictionary && m.morphTargetInfluences)
            .map((m) => {
              const dict = m.morphTargetDictionary!;
              const blink: number[] = [];
              const smile: number[] = [];
              const squint: number[] = [];
              const surprise: number[] = [];
              const jaw: number[] = [];
              for (const [k, idx] of Object.entries(dict)) {
                const lower = k.toLowerCase();
                if (lower.includes('blink')) blink.push(idx);
                else if (lower.includes('cheeksquint')) squint.push(idx);
                else if (lower.includes('smile')) smile.push(idx);
                else if (lower.includes('jawopen')) jaw.push(idx);
                else if (lower.includes('eyewide') || lower.includes('browouterup')) surprise.push(idx);
              }
              return { influences: m.morphTargetInfluences!, blink, smile, squint, surprise, jaw };
            });
          clipsRef.current = animations;

          // Collect REAL skinned bones straight from SkinnedMesh.skeleton.bones!
          const boneMap = new Map<string, THREE.Bone>();
          scene.traverse((obj) => {
            if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
              const sk = (obj as THREE.SkinnedMesh).skeleton;
              if (sk?.bones) {
                for (const b of sk.bones) {
                  const norm = b.name.replace(/^.*:/, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
                  if (!boneMap.has(norm)) boneMap.set(norm, b);
                }
              }
            }
          });
          const hips = boneMap.get('hips') || null;
          const pScale = new THREE.Vector3(1, 1, 1);
          hips?.parent?.getWorldScale(pScale);
          realBonesRef.current = {
            hips,
            hipsRestY: hips ? hips.position.y : 0.95,
            hipsParentScaleY: pScale.y || 1,
            leftUpLeg: boneMap.get('leftupleg') || null,
            rightUpLeg: boneMap.get('rightupleg') || null,
            leftLeg: boneMap.get('leftleg') || null,
            rightLeg: boneMap.get('rightleg') || null,
            neck: boneMap.get('neck') || null,
            head: boneMap.get('head') || null,
          };

          const mixer = new THREE.AnimationMixer(scene);
          const actions = new Map<string, THREE.AnimationAction>();
          for (const clip of animations) {
            const action = mixer.clipAction(clip);
            const isOneShot =
              clip.name === 'SideHug' ||
              clip.name === 'KneelDown' ||
              clip.name === 'StandUp' ||
              clip.name === 'KneelOfferBouquet' ||
              clip.name === 'ReceiveBouquet';
            if (isOneShot) {
              action.setLoop(THREE.LoopOnce, 1);
              action.clampWhenFinished = true;
            } else {
              action.setLoop(THREE.LoopRepeat, Infinity);
            }
            actions.set(clip.name, action);
          }

          mixerRef.current = mixer;
          actionsRef.current = actions;
          fallbackRigRef.current = null;

          // Start initial animation cleanly
          const initialName = mapStateToClipName(animStateRef.current, role, animations);
          if (initialName && actions.has(initialName)) {
            const act = actions.get(initialName)!;
            act.reset().play();
            currentActionRef.current = act;
          }

          setModelRoot(scene);
          onLoaded?.();
        })
        .catch((err) => {
          if (!active) return;
          console.error(`[3D] Failed to load animated GLB (${url}):`, err);
          onError?.(err instanceof Error ? err : new Error(String(err)));
        });
    } else {
      loadNormalizedCharacter(url, targetHeight)
        .then((loaded) => {
          if (!active) return;
          fallbackRigRef.current = new CharacterRigController(loaded.root, role, loaded.morphMeshes);
          mixerRef.current = null;
          setModelRoot(loaded.root);
          onLoaded?.();
        })
        .catch((err) => {
          if (!active) return;
          console.error(`[3D] Failed to load ${role} model (${url}):`, err);
          onError?.(err instanceof Error ? err : new Error(String(err)));
        });
    }

    return () => {
      active = false;
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
      }
    };
  }, [url, role, targetHeight]);

  // Smoothly crossfade AnimationMixer clip whenever animState changes
  useEffect(() => {
    const mixer = mixerRef.current;
    const actions = actionsRef.current;
    if (!mixer || actions.size === 0) return;

    const targetName = mapStateToClipName(animState, role, clipsRef.current);
    if (!targetName) return;
    const nextAction = actions.get(targetName);
    if (!nextAction) return;

    const prevAction = currentActionRef.current;
    if (prevAction === nextAction) return;

    // Keep Walk smooth without jarring restarts from t=0 on brief thumbstick taps
    if (targetName !== 'Walk') {
      nextAction.reset();
    }
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.setEffectiveTimeScale(targetName === 'Walk' ? 1.05 : 1.0);
    nextAction.play();

    if (prevAction) {
      prevAction.crossFadeTo(nextAction, targetName === 'SideHug' ? 0.65 : 0.36, true);
    }
    currentActionRef.current = nextAction;
  }, [animState, role]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    if (mixerRef.current) {
      mixerRef.current.update(dt);

      const curState = animStateRef.current;
      const targetSit = curState === 'sit' ? 1 : 0;
      sitBlendRef.current = THREE.MathUtils.lerp(sitBlendRef.current, targetSit, 1 - Math.exp(-dt * 4.2));
      headYawRef.current = THREE.MathUtils.lerp(headYawRef.current, headYawTarget, 1 - Math.exp(-dt * 3.8));

      const rb = realBonesRef.current;
      const sb = sitBlendRef.current;
      // Smoothly seat legs & drop hips ONLY — ARMS STAY 100% ON IDLE (never T-pose!)
      if (sb > 0.005) {
        if (rb.hips) {
          rb.hips.position.y = rb.hipsRestY - (0.36 * sb) / rb.hipsParentScaleY;
        }
        if (rb.leftUpLeg) rb.leftUpLeg.quaternion.slerp(SIT_LEFT_UP_LEG, sb);
        if (rb.rightUpLeg) rb.rightUpLeg.quaternion.slerp(SIT_RIGHT_UP_LEG, sb);
        if (rb.leftLeg) rb.leftLeg.quaternion.slerp(SIT_KNEE_BEND, sb);
        if (rb.rightLeg) rb.rightLeg.quaternion.slerp(SIT_KNEE_BEND, sb);
      }

      // Clean additive yaw rotation around Y axis on top of Idle's neck/head pose!
      if (Math.abs(headYawRef.current) > 0.005) {
        if (rb.neck) {
          yawQ.current.setFromAxisAngle(yAxis.current, headYawRef.current * 0.28);
          rb.neck.quaternion.premultiply(yawQ.current);
        }
        if (rb.head) {
          yawQ.current.setFromAxisAngle(yAxis.current, headYawRef.current * 0.72);
          rb.head.quaternion.premultiply(yawQ.current);
        }
      }

      // Zero-allocation facial morph animation (blinking, warm smile, surprise)
      const morphTargets = morphTargetsRef.current;
      if (morphTargets.length > 0) {
        blinkTimerRef.current += dt;
        let blink = 0;
        if (blinkTimerRef.current > nextBlinkRef.current) {
          const p = (blinkTimerRef.current - nextBlinkRef.current) / 0.16;
          if (p < 1) blink = Math.sin(p * Math.PI);
          else {
            blinkTimerRef.current = 0;
            nextBlinkRef.current = 2.6 + Math.random() * 2.8;
          }
        }
        const targetSmile =
          curState === 'happy' ||
          curState === 'celebrate' ||
          curState === 'sideHug' ||
          curState === 'receiveBouquet'
            ? 0.78
            : curState === 'offerBouquet' || curState === 'walk' || curState === 'idle' || curState === 'sit'
            ? 0.34 + Math.sin(state.clock.elapsedTime * 0.7) * 0.06
            : 0.25;
        const targetSurprise = curState === 'surprised' ? 0.72 : 0;

        smileRef.current = THREE.MathUtils.lerp(smileRef.current, targetSmile, dt * 4.5);
        surpriseRef.current = THREE.MathUtils.lerp(surpriseRef.current, targetSurprise, dt * 6);

        for (let m = 0; m < morphTargets.length; m++) {
          const mt = morphTargets[m];
          const inf = mt.influences;
          for (let i = 0; i < mt.blink.length; i++) inf[mt.blink[i]] = blink;
          for (let i = 0; i < mt.smile.length; i++) inf[mt.smile[i]] = smileRef.current;
          for (let i = 0; i < mt.squint.length; i++) inf[mt.squint[i]] = smileRef.current * 0.35;
          for (let i = 0; i < mt.surprise.length; i++) inf[mt.surprise[i]] = surpriseRef.current * 0.7;
          for (let i = 0; i < mt.jaw.length; i++) inf[mt.jaw[i]] = surpriseRef.current * 0.28;
        }
      }
    } else if (fallbackRigRef.current) {
      fallbackRigRef.current.update(animStateRef.current, dt, state.clock.elapsedTime);
      if (onHandAnchor) onHandAnchor(fallbackRigRef.current.handAnchor);
    }
  });

  return (
    <group ref={localRef} position={position} rotation={[0, rotationY, 0]}>
      {modelRoot ? <primitive object={modelRoot} /> : null}
    </group>
  );
};
