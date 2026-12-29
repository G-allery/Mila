// Procedural Skeletal Animation & Facial Expression Engine
// Works directly on the exact supplied Mixamo/Avaturn humanoid bones of Mark & Milly.
// Uses rest-pose world-space delta conversion so character-space rotations (+X pitch,
// +Y yaw, +Z roll) ALWAYS move arms, knees, spine, and head cleanly regardless of
// the FBX/GLB exporter's local bone axes!

import * as THREE from 'three';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'kneel'
  | 'standUp'
  | 'sit'
  | 'offerBouquet'
  | 'receiveBouquet'
  | 'happy'
  | 'surprised'
  | 'turnToward'
  | 'celebrate'
  | 'sideHug';

export type CharacterRole = 'mark' | 'milly';

interface BoneRest {
  bone: THREE.Object3D;
  restLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
  restCharWorldQuat: THREE.Quaternion;
  restCharWorldQuatInv: THREE.Quaternion;
}

export class CharacterRigController {
  public readonly root: THREE.Object3D;
  public readonly role: CharacterRole;
  public readonly bones = new Map<string, BoneRest>();
  public readonly morphMeshes: THREE.Mesh[];

  // Reusable scratch objects (zero per-frame GC allocation for mobile 60 FPS!)
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpDelta = new THREE.Quaternion();
  private readonly tmpTarget = new THREE.Quaternion();
  private readonly tmpWorldDelta = new THREE.Quaternion();
  private blinkTimer = 0;
  private nextBlinkAt = 2.6;
  private smileCurrent = 0;
  private surpriseCurrent = 0;
  private hipRestWorldY = 0;
  private rootScale = 1;
  private readonly baseHipsPos = new THREE.Vector3();
  private readonly currentTargets = new Map<string, THREE.Quaternion>();

  // Optional hand anchor world position tracking for bouquet attachment
  public readonly handAnchor = new THREE.Vector3();
  private readonly scratchVec = new THREE.Vector3();

  constructor(root: THREE.Object3D, role: CharacterRole, morphMeshes: THREE.Mesh[]) {
    this.root = root;
    this.role = role;
    this.morphMeshes = morphMeshes;
    this.captureRestPose();
  }

  private normalizeName(raw: string): string {
    return raw
      .replace(/^.*:/, '') // strip mixamorig: prefix
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase();
  }

  private captureRestPose() {
    this.root.updateMatrixWorld(true);
    const rootWorldQuat = new THREE.Quaternion();
    this.root.getWorldQuaternion(rootWorldQuat);
    const rootWorldQuatInv = rootWorldQuat.clone().invert();

    const want = [
      'hips',
      'spine',
      'spine1',
      'spine2',
      'neck',
      'neck1',
      'head',
      'leftshoulder',
      'leftarm',
      'leftforearm',
      'lefthand',
      'rightshoulder',
      'rightarm',
      'rightforearm',
      'righthand',
      'leftupleg',
      'leftleg',
      'leftfoot',
      'lefttoebase',
      'rightupleg',
      'rightleg',
      'rightfoot',
      'righttoebase',
    ];

    this.root.traverse((obj) => {
      const norm = this.normalizeName(obj.name);
      if (want.includes(norm) && !this.bones.has(norm)) {
        const wq = new THREE.Quaternion();
        obj.getWorldQuaternion(wq);
        // Orientation of this bone relative to character root at rest
        const charQuat = rootWorldQuatInv.clone().multiply(wq);
        const charQuatInv = charQuat.clone().invert();

        this.bones.set(norm, {
          bone: obj,
          restLocalQuat: obj.quaternion.clone(),
          restLocalPos: obj.position.clone(),
          restCharWorldQuat: charQuat,
          restCharWorldQuatInv: charQuatInv,
        });
        this.currentTargets.set(norm, obj.quaternion.clone());

        if (norm === 'hips') {
          const wp = new THREE.Vector3();
          obj.getWorldPosition(wp);
          this.hipRestWorldY = wp.y;
          this.baseHipsPos.copy(obj.position);
          const s = new THREE.Vector3();
          obj.getWorldScale(s);
          this.rootScale = s.y || 1;
        }
      }
    });
  }

  // Rotate bone in character-space axes (+X pitch fwd, +Y yaw left, +Z roll)
  private setBoneCharRot(name: string, rx: number, ry: number, rz: number) {
    const info = this.bones.get(name);
    const target = this.currentTargets.get(name);
    if (!info || !target) return;

    this.tmpEuler.set(rx, ry, rz, 'YXZ');
    this.tmpWorldDelta.setFromEuler(this.tmpEuler);
    // q_delta_local = q_rest_char^-1 * q_world_delta * q_rest_char
    this.tmpDelta
      .copy(info.restCharWorldQuatInv)
      .multiply(this.tmpWorldDelta)
      .multiply(info.restCharWorldQuat);

    target.copy(info.restLocalQuat).multiply(this.tmpDelta);
  }

  private setHipsOffset(offsetX: number, offsetY: number, offsetZ: number) {
    const info = this.bones.get('hips');
    if (!info) return;
    // Convert meters offset into bone-parent local units safely
    const parent = info.bone.parent;
    const parentScale = parent ? parent.getWorldScale(this.scratchVec).y : this.rootScale;
    const invScale = parentScale > 0.0001 ? 1 / parentScale : 1;
    info.bone.position.lerp(
      this.scratchVec.set(
        info.restLocalPos.x + offsetX * invScale,
        info.restLocalPos.y + offsetY * invScale,
        info.restLocalPos.z + offsetZ * invScale
      ),
      0.16
    );
  }

  // Smoothly update facial morph targets (smile, blink, surprise)
  private updateMorphs(dt: number, state: CharacterAnimState, elapsed: number) {
    if (this.morphMeshes.length === 0) return;

    // Natural blink timer
    this.blinkTimer += dt;
    let blinkAmt = 0;
    if (this.blinkTimer > this.nextBlinkAt) {
      const p = (this.blinkTimer - this.nextBlinkAt) / 0.16;
      if (p < 1) {
        blinkAmt = Math.sin(p * Math.PI);
      } else {
        this.blinkTimer = 0;
        this.nextBlinkAt = 2.6 + Math.random() * 2.8;
      }
    }

    const wantSmile =
      state === 'happy' || state === 'celebrate' || state === 'sideHug' || state === 'receiveBouquet'
        ? 0.85
        : state === 'offerBouquet' || state === 'walk' || state === 'idle'
        ? 0.35 + Math.sin(elapsed * 0.7) * 0.08
        : 0.25;

    const wantSurprise = state === 'surprised' ? 0.8 : 0;

    this.smileCurrent = THREE.MathUtils.lerp(this.smileCurrent, wantSmile, Math.min(1, dt * 5));
    this.surpriseCurrent = THREE.MathUtils.lerp(this.surpriseCurrent, wantSurprise, Math.min(1, dt * 6));

    for (const mesh of this.morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (!dict || !inf) continue;

      for (const [key, idx] of Object.entries(dict)) {
        const k = key.toLowerCase();
        if (k.includes('blink')) {
          inf[idx] = blinkAmt;
        } else if (k.includes('smile') || k.includes('happy')) {
          inf[idx] = this.smileCurrent;
        } else if (
          k.includes('surprise') ||
          k.includes('browouterup') ||
          k.includes('eyewide') ||
          k.includes('jawopen')
        ) {
          inf[idx] = this.surpriseCurrent * (k.includes('jaw') ? 0.34 : 0.72);
        }
      }
    }
  }

  public update(state: CharacterAnimState, dt: number, elapsed: number) {
    const safeDt = Math.min(dt, 0.05);
    const blend = 1 - Math.exp(-safeDt * 7.5);

    // Reset all targets to rest pose first
    for (const [name, info] of this.bones) {
      const tgt = this.currentTargets.get(name);
      if (tgt) tgt.copy(info.restLocalQuat);
    }

    // Character faces +Z in local coordinates!
    // For T-pose avatars, dropping arms DOWN toward body:
    // LeftArm (+X side) rotates around -Z? Wait: in right-handed coords (+X left, +Y up, +Z fwd):
    // Right-hand rule around +Z: rotating +X toward +Y is +Z. So lowering LeftArm (+X) toward -Y is -Z!
    // Lowering RightArm (-X) toward -Y is +Z!
    const breath = Math.sin(elapsed * 2.1 + (this.role === 'milly' ? 0.9 : 0));
    const sway = Math.sin(elapsed * 0.95 + (this.role === 'milly' ? 1.4 : 0));
    const armDownL = -1.26;
    const armDownR = 1.26;

    // Default relaxed standing baseline (so arms never stay stuck in T-pose!)
    let targetHipX = 0;
    let targetHipY = 0;
    let targetHipZ = 0;

    this.setBoneCharRot('spine', 0.02 + breath * 0.015, sway * 0.02, 0);
    this.setBoneCharRot('spine1', 0.015 + breath * 0.012, 0, sway * 0.012);
    this.setBoneCharRot('spine2', breath * 0.01, 0, 0);
    this.setBoneCharRot('head', -0.02 + breath * 0.018, sway * 0.04, sway * 0.02);

    this.setBoneCharRot('leftarm', 0.04, 0.06, armDownL);
    this.setBoneCharRot('leftforearm', -0.18, 0.05, 0.06);
    this.setBoneCharRot('rightarm', 0.04, -0.06, armDownR);
    this.setBoneCharRot('rightforearm', -0.18, -0.05, -0.06);

    switch (state) {
      case 'idle': {
        this.setBoneCharRot('leftshoulder', 0, 0, -breath * 0.02);
        this.setBoneCharRot('rightshoulder', 0, 0, breath * 0.02);
        targetHipY = breath * 0.008;
        this.setBoneCharRot('head', -0.01 + Math.sin(elapsed * 0.8) * 0.03, Math.sin(elapsed * 0.5) * 0.08, sway * 0.025);
        break;
      }

      case 'walk': {
        const freq = 5.4;
        const phase = elapsed * freq + (this.role === 'milly' ? 0.55 : 0);
        const s = Math.sin(phase);
        const c = Math.cos(phase);

        // Pelvis bob and subtle romantic sway
        targetHipY = Math.abs(c) * 0.028 - 0.012;
        targetHipX = s * 0.016;
        this.setBoneCharRot('hips', 0.04, s * 0.06, -s * 0.035);
        this.setBoneCharRot('spine', 0.03, -s * 0.06, s * 0.025);
        this.setBoneCharRot('spine1', 0.02, -s * 0.04, 0);
        this.setBoneCharRot('head', -0.03, s * 0.03, 0);

        // Legs: forward swing bends thigh forward (-X) and knee backward (+X)
        const leftThigh = -s * 0.42;
        const rightThigh = s * 0.42;
        const leftKnee = Math.max(0, c * 0.52);
        const rightKnee = Math.max(0, -c * 0.52);

        this.setBoneCharRot('leftupleg', leftThigh, 0, 0.02);
        this.setBoneCharRot('leftleg', leftKnee, 0, 0);
        this.setBoneCharRot('leftfoot', -leftKnee * 0.45 - leftThigh * 0.25, 0, 0);

        this.setBoneCharRot('rightupleg', rightThigh, 0, -0.02);
        this.setBoneCharRot('rightleg', rightKnee, 0, 0);
        this.setBoneCharRot('rightfoot', -rightKnee * 0.45 - rightThigh * 0.25, 0, 0);

        // Opposite arm swing
        this.setBoneCharRot('leftarm', s * 0.34, 0.05, armDownL + 0.06);
        this.setBoneCharRot('leftforearm', -0.22 - Math.max(0, -s) * 0.28, 0.05, 0);
        this.setBoneCharRot('rightarm', -s * 0.34, -0.05, armDownR - 0.06);
        this.setBoneCharRot('rightforearm', -0.22 - Math.max(0, s) * 0.28, -0.05, 0);
        break;
      }

      case 'kneel':
      case 'offerBouquet': {
        const reach = state === 'offerBouquet' ? 1 : 0.35;
        // Graceful one-knee romantic kneel
        targetHipY = -0.44;
        targetHipZ = -0.04;
        this.setBoneCharRot('hips', 0.08, 0, 0);
        this.setBoneCharRot('spine', 0.14, 0, 0);
        this.setBoneCharRot('spine1', 0.12, 0, 0);
        this.setBoneCharRot('head', -0.24, 0, 0);

        // Left leg forward, foot planted flat
        this.setBoneCharRot('leftupleg', -1.25, 0.08, 0.06);
        this.setBoneCharRot('leftleg', 1.32, 0, 0);
        this.setBoneCharRot('leftfoot', -0.15, 0, 0);

        // Right leg back, knee touching floor
        this.setBoneCharRot('rightupleg', 0.24, -0.08, -0.06);
        this.setBoneCharRot('rightleg', 1.52, 0, 0);
        this.setBoneCharRot('rightfoot', 0.55, 0, 0);

        // Arms extended gracefully forward holding the bouquet (+Z)
        // Note: For LeftArm (+X), -ry sweeps +Z forward; for RightArm (-X), +ry sweeps +Z forward!
        this.setBoneCharRot('leftshoulder', 0, -0.08 * reach, 0);
        this.setBoneCharRot('leftarm', -0.18 * reach, -0.92 * reach, -0.68);
        this.setBoneCharRot('leftforearm', -0.28 * reach, -0.25 * reach, -0.12);

        this.setBoneCharRot('rightshoulder', 0, 0.08 * reach, 0);
        this.setBoneCharRot('rightarm', -0.18 * reach, 0.92 * reach, 0.68);
        this.setBoneCharRot('rightforearm', -0.28 * reach, 0.25 * reach, 0.12);
        break;
      }

      case 'receiveBouquet': {
        const pulse = Math.sin(elapsed * 2.4) * 0.03;
        this.setBoneCharRot('spine', 0.08 + pulse, 0, 0.03);
        this.setBoneCharRot('spine1', 0.06, 0, 0);
        this.setBoneCharRot('head', 0.14, 0.04, 0.08);
        // Both arms gently cradled in front of heart (+Z)
        this.setBoneCharRot('leftarm', -0.22, -0.78, -0.82);
        this.setBoneCharRot('leftforearm', -0.35, -0.58, -0.15);
        this.setBoneCharRot('rightarm', -0.22, 0.78, 0.82);
        this.setBoneCharRot('rightforearm', -0.35, 0.58, 0.15);
        break;
      }

      case 'happy': {
        const bounce = Math.abs(Math.sin(elapsed * 4.2));
        targetHipY = bounce * 0.025;
        this.setBoneCharRot('spine', -0.04, Math.sin(elapsed * 2.2) * 0.08, Math.sin(elapsed * 2.2) * 0.05);
        this.setBoneCharRot('head', -0.05, Math.sin(elapsed * 1.8) * 0.1, 0.09);
        this.setBoneCharRot('leftarm', -0.18, -0.58, -0.96);
        this.setBoneCharRot('leftforearm', -0.25, -0.42, -0.15);
        this.setBoneCharRot('rightarm', -0.18, 0.58, 0.96);
        this.setBoneCharRot('rightforearm', -0.25, 0.42, 0.15);
        break;
      }

      case 'surprised': {
        this.setBoneCharRot('spine', -0.08, 0, 0);
        this.setBoneCharRot('head', -0.08, 0.05, 0.07);
        // Hands raised gently toward heart/mouth in warm surprise
        this.setBoneCharRot('leftarm', -0.24, -0.78, -0.82);
        this.setBoneCharRot('leftforearm', -0.35, -0.72, -0.18);
        this.setBoneCharRot('rightarm', -0.24, 0.78, 0.82);
        this.setBoneCharRot('rightforearm', -0.35, 0.72, 0.18);
        break;
      }

      case 'turnToward': {
        const turnDir = this.role === 'mark' ? -0.35 : 0.35;
        this.setBoneCharRot('spine', 0.02, turnDir * 0.5, 0);
        this.setBoneCharRot('head', 0, turnDir * 0.7, 0.04);
        break;
      }

      case 'celebrate': {
        const cheer = Math.sin(elapsed * 5.2);
        targetHipY = Math.abs(cheer) * 0.04;
        this.setBoneCharRot('spine', -0.06, cheer * 0.08, cheer * 0.04);
        this.setBoneCharRot('head', -0.12, cheer * 0.06, 0);
        this.setBoneCharRot('leftarm', -0.35, 0, 0.32 + Math.abs(cheer) * 0.18);
        this.setBoneCharRot('leftforearm', -0.35, 0, 0.2);
        this.setBoneCharRot('rightarm', -0.35, 0, -0.32 - Math.abs(cheer) * 0.18);
        this.setBoneCharRot('rightforearm', -0.35, 0, -0.2);
        break;
      }

      case 'sideHug': {
        const gentleBreath = Math.sin(elapsed * 1.45);
        if (this.role === 'mark') {
          // Mark stands on Milly's left (-X relative to viewer facing +Z away toward fireworks).
          // Character faces +Z (towards fireworks). Character's RIGHT is -X, LEFT is +X!
          // So if Mark is at x = -0.32 and Milly is at x = +0.28, Milly is to Mark's LEFT (+X side).
          // Mark wraps his LEFT arm horizontally around Milly's shoulders/upper back!
          this.setBoneCharRot('hips', 0.02, 0.08, -0.04);
          this.setBoneCharRot('spine', 0.03 + gentleBreath * 0.012, 0.1, -0.06);
          this.setBoneCharRot('spine1', 0.02, 0.08, -0.04);
          // Mark tilts head gently toward Milly on his left (+X)
          this.setBoneCharRot('head', -0.1 + gentleBreath * 0.015, 0.28, -0.12);

          // Mark's LEFT arm reaches naturally across & BEHIND Milly's shoulders (-Z side)
          // Note: +ry rotates +X toward -Z (behind Milly), -rz lowers from shoulder height (1.45m) to Milly's shoulder (1.35m)
          this.setBoneCharRot('leftshoulder', 0, 0.14, 0.04);
          this.setBoneCharRot('leftarm', 0.06, 0.24, -0.22);
          this.setBoneCharRot('leftforearm', 0.12, -0.34, -0.18);

          // Mark's RIGHT arm relaxed gently at his side
          this.setBoneCharRot('rightarm', 0.08, -0.06, armDownR - 0.05);
          this.setBoneCharRot('rightforearm', -0.24, 0, -0.08);
        } else {
          // Milly stands closely to Mark's left (+X), leaning affectionately toward him (-X)
          this.setBoneCharRot('hips', 0.02, -0.06, 0.04);
          this.setBoneCharRot('spine', 0.04 + gentleBreath * 0.012, -0.12, 0.1);
          this.setBoneCharRot('spine1', 0.03, -0.1, 0.07);
          // Head rests fondly toward Mark's shoulder while gazing up at the fireworks
          this.setBoneCharRot('head', -0.12 + gentleBreath * 0.015, -0.24, 0.16);

          // Milly's RIGHT arm gently curves forward (+Z) toward Mark's waist/chest
          this.setBoneCharRot('rightshoulder', 0, 0.08, 0);
          this.setBoneCharRot('rightarm', -0.18, 0.34, 1.06);
          this.setBoneCharRot('rightforearm', -0.26, 0.58, 0.12);

          // Milly's LEFT arm relaxed gracefully at her side
          this.setBoneCharRot('leftarm', 0.05, 0.06, armDownL + 0.06);
          this.setBoneCharRot('leftforearm', -0.24, 0.04, 0.06);
        }
        break;
      }
    }

    // Apply smooth quaternion slerp blending to every bone
    for (const [name, info] of this.bones) {
      const target = this.currentTargets.get(name);
      if (target) {
        info.bone.quaternion.slerp(target, blend);
      }
    }

    this.setHipsOffset(targetHipX, targetHipY, targetHipZ);
    this.updateMorphs(safeDt, state, elapsed);

    // Update hand anchor for bouquet placement
    const rightHand = this.bones.get('righthand')?.bone;
    const leftHand = this.bones.get('lefthand')?.bone;
    if (rightHand && leftHand) {
      const wpR = new THREE.Vector3();
      const wpL = new THREE.Vector3();
      rightHand.getWorldPosition(wpR);
      leftHand.getWorldPosition(wpL);
      this.handAnchor.addVectors(wpR, wpL).multiplyScalar(0.5);
    }
  }
}
