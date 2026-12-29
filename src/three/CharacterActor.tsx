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
            mesh.castShadow = true;
            mesh.receiveShadow = true;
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
      return has('Walk') ? 'Walk' : has('StartWalking') ? 'StartWalking' : null;
    case 'kneel':
    case 'offerBouquet':
      return has('KneelOfferBouquet') ? 'KneelOfferBouquet' : has('Idle') ? 'Idle' : null;
    case 'standUp':
      return has('StandUp') ? 'StandUp' : has('Idle') ? 'Idle' : null;
    case 'sit':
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
  const morphMeshesRef = useRef<THREE.Mesh[]>([]);
  const fallbackRigRef = useRef<CharacterRigController | null>(null);
  const headYawRef = useRef(0);
  const sitBlendRef = useRef(0);
  const restPoseRef = useRef<
    Map<
      string,
      {
        bone: THREE.Object3D;
        localQuat: THREE.Quaternion;
        localPos: THREE.Vector3;
        charQ: THREE.Quaternion;
        charQInv: THREE.Quaternion;
        parentScaleY: number;
      }
    >
  >(new Map());
  const tmpEuler = useRef(new THREE.Euler(0, 0, 0, 'YXZ'));
  const tmpQ = useRef(new THREE.Quaternion());
  const tmpQ2 = useRef(new THREE.Quaternion());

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
          morphMeshesRef.current = morphMeshes;
          clipsRef.current = animations;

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

          // Capture bone rest pose once so we can layer smooth seated posture & POV head turns
          scene.updateMatrixWorld(true);
          const rootWQ = new THREE.Quaternion();
          scene.getWorldQuaternion(rootWQ);
          const rootWQInv = rootWQ.clone().invert();
          const restMap = new Map<
            string,
            {
              bone: THREE.Object3D;
              localQuat: THREE.Quaternion;
              localPos: THREE.Vector3;
              charQ: THREE.Quaternion;
              charQInv: THREE.Quaternion;
              parentScaleY: number;
            }
          >();
          scene.traverse((obj) => {
            if ((obj as THREE.Bone).isBone || obj.type === 'Bone') {
              const norm = obj.name.replace(/^.*:/, '').replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
              if (!restMap.has(norm)) {
                const wq = new THREE.Quaternion();
                obj.getWorldQuaternion(wq);
                const charQ = rootWQInv.clone().multiply(wq);
                const pScale = new THREE.Vector3(1, 1, 1);
                obj.parent?.getWorldScale(pScale);
                restMap.set(norm, {
                  bone: obj,
                  localQuat: obj.quaternion.clone(),
                  localPos: obj.position.clone(),
                  charQ,
                  charQInv: charQ.clone().invert(),
                  parentScaleY: pScale.y || 1,
                });
              }
            }
          });
          restPoseRef.current = restMap;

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

    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.setEffectiveTimeScale(targetName === 'Walk' ? 1.05 : 1.0);
    nextAction.play();

    if (prevAction) {
      prevAction.crossFadeTo(nextAction, targetName === 'SideHug' ? 0.65 : 0.42, true);
    }
    currentActionRef.current = nextAction;
  }, [animState, role]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);

    if (mixerRef.current) {
      mixerRef.current.update(dt);

      // Smoothly layer seated posture & intimate POV head-turn on top of AnimationMixer
      const curState = animStateRef.current;
      const targetSit = curState === 'sit' ? 1 : 0;
      sitBlendRef.current = THREE.MathUtils.lerp(sitBlendRef.current, targetSit, 1 - Math.exp(-dt * 3.8));
      headYawRef.current = THREE.MathUtils.lerp(headYawRef.current, headYawTarget, 1 - Math.exp(-dt * 3.2));

      const restMap = restPoseRef.current;
      const applyBoneDelta = (key: string, rx: number, ry: number, rz: number, weight: number) => {
        const info = restMap.get(key);
        if (!info || weight <= 0.002) return;
        tmpEuler.current.set(rx * weight, ry * weight, rz * weight, 'YXZ');
        tmpQ.current.setFromEuler(tmpEuler.current);
        tmpQ2.current.copy(info.charQInv).multiply(tmpQ.current).multiply(info.charQ);
        tmpQ.current.copy(info.localQuat).multiply(tmpQ2.current);
        info.bone.quaternion.slerp(tmpQ.current, weight);
      };

      const sb = sitBlendRef.current;
      if (sb > 0.004 && restMap.size > 0) {
        const hips = restMap.get('hips');
        if (hips) {
          hips.bone.position.set(
            hips.localPos.x,
            hips.localPos.y - (0.42 * sb) / hips.parentScaleY,
            hips.localPos.z
          );
        }
        applyBoneDelta('spine', 0.06, 0, 0, sb);
        applyBoneDelta('spine1', 0.03, 0, 0, sb);
        applyBoneDelta('leftupleg', -1.42, 0.05, 0.04, sb);
        applyBoneDelta('leftleg', 1.46, 0, 0, sb);
        applyBoneDelta('leftfoot', -0.06, 0, 0, sb);
        applyBoneDelta('rightupleg', -1.42, -0.05, -0.04, sb);
        applyBoneDelta('rightleg', 1.46, 0, 0, sb);
        applyBoneDelta('rightfoot', -0.06, 0, 0, sb);
        applyBoneDelta('leftarm', -0.26, -0.35, -1.24, sb);
        applyBoneDelta('leftforearm', -0.36, -0.5, 0.14, sb);
        applyBoneDelta('rightarm', -0.26, 0.35, 1.24, sb);
        applyBoneDelta('rightforearm', -0.36, 0.5, -0.14, sb);
      }

      if (Math.abs(headYawRef.current) > 0.005 && restMap.size > 0) {
        applyBoneDelta('neck', 0, headYawRef.current * 0.28, 0, 1);
        applyBoneDelta('head', 0, headYawRef.current * 0.72, 0, 1);
      }

      // Live facial morph animation (blinking, warm smile, surprise)
      const morphs = morphMeshesRef.current;
      if (morphs.length > 0) {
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
        const curState = animStateRef.current;
        const targetSmile =
          curState === 'happy' ||
          curState === 'celebrate' ||
          curState === 'sideHug' ||
          curState === 'receiveBouquet'
            ? 0.78
            : curState === 'offerBouquet' || curState === 'walk' || curState === 'idle'
            ? 0.34 + Math.sin(state.clock.elapsedTime * 0.7) * 0.06
            : 0.25;
        const targetSurprise = curState === 'surprised' ? 0.72 : 0;

        smileRef.current = THREE.MathUtils.lerp(smileRef.current, targetSmile, dt * 4.5);
        surpriseRef.current = THREE.MathUtils.lerp(surpriseRef.current, targetSurprise, dt * 6);

        for (const mesh of morphs) {
          const dict = mesh.morphTargetDictionary;
          const inf = mesh.morphTargetInfluences;
          if (!dict || !inf) continue;
          for (const [k, idx] of Object.entries(dict)) {
            const lower = k.toLowerCase();
            if (lower.includes('blink')) inf[idx] = blink;
            else if (lower.includes('smile') || lower.includes('cheeksquint'))
              inf[idx] = smileRef.current * (lower.includes('squint') ? 0.35 : 1);
            else if (
              lower.includes('eyewide') ||
              lower.includes('browouterup') ||
              lower.includes('jawopen')
            )
              inf[idx] = surpriseRef.current * (lower.includes('jaw') ? 0.28 : 0.7);
          }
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
