import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { GalleryPhoto } from '../types/cms';
import { isVideoMediaUrl } from '../lib/imageOptimize';
import { PhotoFrame3D } from './PhotoFrame3D';
import { TogetherClock3D } from './TogetherClock3D';

export const HALL_WIDTH = 8.4;
export const HALL_HEIGHT = 5.8;
export const PHOTO_SPACING = 4.9;
export const GALLERY_START_Z = 6.5;
export const MIN_PICTURE_FRAMES = 16;
export const SECRET_FRAME_PIN = '7924';
export const SECRET_FRAME_HINT = 'when it all began';

export function getSecretFrameIndex(photoCount: number): number {
  return Math.max(MIN_PICTURE_FRAMES, photoCount) - 1;
}

export const ROOM_WIDTH = 9.4;
export const ROOM_DEPTH = 10.6;
export const ROOM_HEIGHT = 5.5;

export function getGalleryMetrics(photoCount: number) {
  // Always at least 15 grand picture frames down the aisle, expanding automatically if more are published
  const effectiveSlots = Math.max(MIN_PICTURE_FRAMES, photoCount);
  const corridorEndZ = GALLERY_START_Z + (effectiveSlots - 1) * PHOTO_SPACING + 5.8;
  const archwayZ = corridorEndZ;
  const roomStartZ = archwayZ;
  const roomCenterZ = roomStartZ + ROOM_DEPTH / 2;
  const roomTriggerZ = roomStartZ + 1.35;
  const carpetStartZ = roomStartZ + 0.6;
  const carpetLength = ROOM_DEPTH - 2.6;
  const stageScreenZ = roomStartZ + ROOM_DEPTH - 1.05;
  const totalGalleryLength = stageScreenZ + 3.5;

  return {
    effectiveSlots,
    corridorEndZ,
    archwayZ,
    roomStartZ,
    roomCenterZ,
    roomTriggerZ,
    carpetStartZ,
    carpetLength,
    stageScreenZ,
    totalGalleryLength,
  };
}

export interface GalleryFrameSlot {
  key: string;
  url?: string;
  mediaType?: 'image' | 'video';
  title: string;
  caption: string;
  x: number;
  rotY: number;
  z: number;
  index: number;
  slotNumber: number;
  isSecret?: boolean;
}

export function buildFrameSlots(photos: GalleryPhoto[], fallbackTitle: string): GalleryFrameSlot[] {
  const total = Math.max(MIN_PICTURE_FRAMES, photos.length);
  const secretIdx = total - 1; // Always the LAST frame in the aisle!
  return Array.from({ length: total }, (_, idx) => {
    const p = photos[idx];
    const isSecret = idx === secretIdx;
    const isVid = p ? isVideoMediaUrl(p.image_url, p.media_type, p.image_path) : false;
    return {
      key: p ? p.id : `slot-${idx + 1}`,
      url: p?.image_url,
      mediaType: isVid ? 'video' : 'image',
      title: p?.title || (isSecret ? `Secret Memory #${idx + 1}` : `${fallbackTitle} #${idx + 1}`),
      caption:
        p?.caption ||
        (isSecret
          ? 'Unlocked — the moment it all began ❤️'
          : p
          ? ''
          : 'Upload a favorite photo or video in the admin dashboard to display it here.'),
      x: idx % 2 === 0 ? -HALL_WIDTH / 2 + 0.14 : HALL_WIDTH / 2 - 0.14,
      rotY: idx % 2 === 0 ? Math.PI / 2 : -Math.PI / 2,
      z: GALLERY_START_Z + idx * PHOTO_SPACING,
      index: idx,
      slotNumber: idx + 1,
      isSecret,
    };
  });
}

interface GalleryEnvironmentProps {
  photos: GalleryPhoto[];
  activePhotoIndex: number;
  focusedPhotoIndex: number;
  secretUnlocked: boolean;
  fallbackTitle: string;
  isFinale: boolean;
  isMobile: boolean;
  onSelectFrame?: (slot: GalleryFrameSlot) => void;
  showWingDoors?: boolean;
  cinemaCompleted?: boolean;
  conversationCompleted?: boolean;
  messageRoomUnlocked?: boolean;
  onSelectWingDoor?: (door: 'cinema' | 'conversation' | 'letter') => void;
}

function makeDoorPlaqueTexture(title: string, subtitle: string, lit: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 148;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = lit ? '#3d1020' : '#1b060d';
  ctx.fillRect(0, 0, 512, 148);
  ctx.strokeStyle = lit ? '#fae08f' : '#8a6d30';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 128);
  ctx.fillStyle = lit ? '#ffeab0' : '#c8ad6c';
  ctx.textAlign = 'center';
  ctx.font = '600 42px Georgia, serif';
  ctx.fillText(title, 256, 70);
  ctx.fillStyle = lit ? '#fff5dc' : 'rgba(251,246,236,0.6)';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText(subtitle, 256, 112);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const GalleryEnvironment: React.FC<GalleryEnvironmentProps> = ({
  photos,
  activePhotoIndex,
  focusedPhotoIndex,
  secretUnlocked,
  fallbackTitle,
  isFinale,
  isMobile,
  onSelectFrame,
  showWingDoors = true,
  cinemaCompleted = false,
  conversationCompleted = false,
  messageRoomUnlocked = true,
  onSelectWingDoor,
}) => {
  const barrierLeftRef = useRef<THREE.Mesh>(null);
  const barrierRightRef = useRef<THREE.Mesh>(null);
  const barrierOpenRef = useRef(messageRoomUnlocked ? 1 : 0);

  const cinemaSignTex = useMemo(
    () =>
      makeDoorPlaqueTexture(
        'VINTAGE CINEMA',
        cinemaCompleted ? 'Visited ✓ — Enter again' : 'Tap or walk in',
        cinemaCompleted
      ),
    [cinemaCompleted]
  );
  const messagesSignTex = useMemo(
    () =>
      makeDoorPlaqueTexture(
        'MESSAGES ROOM',
        conversationCompleted ? 'Visited ✓ — Enter again' : 'Tap or walk in',
        conversationCompleted
      ),
    [conversationCompleted]
  );

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const target = messageRoomUnlocked ? 1 : 0;
    barrierOpenRef.current = THREE.MathUtils.lerp(barrierOpenRef.current, target, dt * 2.2);
    if (barrierLeftRef.current) {
      barrierLeftRef.current.position.x = -0.78 - barrierOpenRef.current * 1.15;
    }
    if (barrierRightRef.current) {
      barrierRightRef.current.position.x = 0.78 + barrierOpenRef.current * 1.15;
    }
  });
  const metrics = useMemo(() => getGalleryMetrics(photos.length), [photos.length]);

  const marbleTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ece0cc';
    ctx.fillRect(0, 0, 512, 512);
    ctx.strokeStyle = 'rgba(184, 152, 92, 0.22)';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, 256, 256);
    ctx.strokeRect(256, 0, 256, 256);
    ctx.strokeRect(0, 256, 256, 256);
    ctx.strokeRect(256, 256, 256, 256);
    ctx.strokeStyle = 'rgba(195, 172, 138, 0.38)';
    for (let i = 0; i < 18; i++) {
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      let x = Math.random() * 512;
      let y = 0;
      ctx.moveTo(x, y);
      for (let s = 0; s < 8; s++) {
        x += (Math.random() - 0.5) * 90;
        y += 64;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, Math.ceil(metrics.corridorEndZ / 4.2));
    return tex;
  }, [metrics.corridorEndZ]);

  const wallTexture = useMemo(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#320a16');
    grad.addColorStop(0.5, '#471020');
    grad.addColorStop(1, '#2d0813');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.055)';
    ctx.lineWidth = 1;
    for (let x = 0; x < 256; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(Math.ceil(metrics.corridorEndZ / 5.5), 1);
    return tex;
  }, [metrics.corridorEndZ]);

  // Architectural pilasters placed EXACTLY centered BETWEEN consecutive photo bays
  // so NO column can ever collide with ANY picture frame (frames 1..15..N)!
  const pilasters = useMemo(() => {
    const arr: number[] = [-2.2, 1.4];
    // One column strictly before the first frame bay
    arr.push(GALLERY_START_Z - PHOTO_SPACING * 0.5);
    // One column strictly centered between each pair of consecutive frames
    for (let i = 0; i < metrics.effectiveSlots; i++) {
      const mid = GALLERY_START_Z + (i + 0.5) * PHOTO_SPACING;
      if (mid < metrics.archwayZ - 0.8) {
        arr.push(mid);
      }
    }
    return arr;
  }, [metrics.effectiveSlots, metrics.archwayZ]);

  const ceilingLights = useMemo(() => {
    const arr: number[] = [];
    for (let z = 1; z <= metrics.archwayZ - 2; z += 7.2) {
      arr.push(z);
    }
    return arr;
  }, [metrics.archwayZ]);

  // Subtle floor guiding diamonds leading down the aisle into the Message Room
  const floorDiamonds = useMemo(() => {
    const arr: number[] = [];
    for (let z = 4.2; z < metrics.archwayZ - 0.6; z += 2.6) {
      arr.push(z);
    }
    return arr;
  }, [metrics.archwayZ]);

  const frameSlots = useMemo(
    () => buildFrameSlots(photos, fallbackTitle),
    [photos, fallbackTitle]
  );

  const aisleLen = metrics.archwayZ + 5.0;
  const aisleMidZ = aisleLen / 2 - 4.5;

  if (isFinale) return null;

  return (
    <group>
      {/* Cream marble glossy floor (single-pass PBR — silky 60 FPS with ZERO double-render lag!) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, aisleMidZ]} receiveShadow>
        <planeGeometry args={[HALL_WIDTH + 0.4, aisleLen]} />
        <meshStandardMaterial
          map={marbleTexture}
          roughness={0.24}
          metalness={0.14}
          color="#f4ead7"
          envMapIntensity={0.95}
        />
      </mesh>

      {/* Center subtle blush-burgundy runner carpet guiding Milly forward */}
      <mesh position={[0, 0.008, aisleMidZ + 2.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[1.9, aisleLen - 4.4]} />
        <meshStandardMaterial color="#6e1932" roughness={0.92} />
      </mesh>
      <mesh position={[-0.93, 0.011, aisleMidZ + 2.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.06, aisleLen - 4.4]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>
      <mesh position={[0.93, 0.011, aisleMidZ + 2.2]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.06, aisleLen - 4.4]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>

      {/* Subtle golden aisle guide diamonds */}
      {floorDiamonds.map((z) => (
        <mesh key={`d-${z}`} position={[0, 0.014, z]} rotation={[-Math.PI / 2, 0, Math.PI / 4]}>
          <planeGeometry args={[0.16, 0.16]} />
          <meshStandardMaterial
            color="#f2dea0"
            emissive="#d4af37"
            emissiveIntensity={0.32}
            roughness={0.3}
            metalness={0.8}
          />
        </mesh>
      ))}

      {/* Left Deep Burgundy Wall */}
      <mesh position={[-HALL_WIDTH / 2, HALL_HEIGHT / 2, aisleMidZ]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[aisleLen, HALL_HEIGHT]} />
        <meshStandardMaterial map={wallTexture} roughness={0.78} metalness={0.05} />
      </mesh>

      {/* Right Deep Burgundy Wall */}
      <mesh position={[HALL_WIDTH / 2, HALL_HEIGHT / 2, aisleMidZ]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[aisleLen, HALL_HEIGHT]} />
        <meshStandardMaterial map={wallTexture} roughness={0.78} metalness={0.05} />
      </mesh>

      {/* Back entrance wall behind opening */}
      <mesh position={[0, HALL_HEIGHT / 2, -4.5]}>
        <planeGeometry args={[HALL_WIDTH + 0.4, HALL_HEIGHT]} />
        <meshStandardMaterial color="#2a0812" roughness={0.85} />
      </mesh>

      {/* Gold Baseboard, Wainscoting & Crown Molding along long aisle */}
      <mesh position={[-HALL_WIDTH / 2 + 0.04, 0.14, aisleMidZ]}>
        <boxGeometry args={[0.08, 0.28, aisleLen]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>
      <mesh position={[HALL_WIDTH / 2 - 0.04, 0.14, aisleMidZ]}>
        <boxGeometry args={[0.08, 0.28, aisleLen]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>
      <mesh position={[-HALL_WIDTH / 2 + 0.05, 0.92, aisleMidZ]}>
        <boxGeometry args={[0.06, 0.06, aisleLen]} />
        <meshStandardMaterial color="#caa23a" roughness={0.35} metalness={0.78} />
      </mesh>
      <mesh position={[HALL_WIDTH / 2 - 0.05, 0.92, aisleMidZ]}>
        <boxGeometry args={[0.06, 0.06, aisleLen]} />
        <meshStandardMaterial color="#caa23a" roughness={0.35} metalness={0.78} />
      </mesh>
      <mesh position={[-HALL_WIDTH / 2 + 0.1, HALL_HEIGHT - 0.14, aisleMidZ]}>
        <boxGeometry args={[0.2, 0.22, aisleLen]} />
        <meshStandardMaterial color="#d4af37" roughness={0.34} metalness={0.82} />
      </mesh>
      <mesh position={[HALL_WIDTH / 2 - 0.1, HALL_HEIGHT - 0.14, aisleMidZ]}>
        <boxGeometry args={[0.2, 0.22, aisleLen]} />
        <meshStandardMaterial color="#d4af37" roughness={0.34} metalness={0.82} />
      </mesh>

      {/* Ceiling & glowing cove strip */}
      <mesh position={[0, HALL_HEIGHT, aisleMidZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[HALL_WIDTH + 0.4, aisleLen]} />
        <meshStandardMaterial color="#21060e" roughness={0.9} />
      </mesh>
      <mesh position={[0, HALL_HEIGHT - 0.04, aisleMidZ]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.2, aisleLen - 1.2]} />
        <meshStandardMaterial
          color="#f5e7cb"
          emissive="#ffdca2"
          emissiveIntensity={0.38}
          roughness={0.7}
        />
      </mesh>

      {/* Fluted pilasters & ceiling ribs */}
      {pilasters.map((z) => (
        <group key={z} position={[0, 0, z]}>
          <mesh position={[-HALL_WIDTH / 2 + 0.12, HALL_HEIGHT / 2, 0]} receiveShadow>
            <boxGeometry args={[0.22, HALL_HEIGHT, 0.34]} />
            <meshStandardMaterial color="#3c0e1c" roughness={0.62} />
          </mesh>
          <mesh position={[-HALL_WIDTH / 2 + 0.23, HALL_HEIGHT / 2, 0]}>
            <boxGeometry args={[0.04, HALL_HEIGHT - 0.6, 0.06]} />
            <meshStandardMaterial color="#d4af37" roughness={0.3} metalness={0.86} />
          </mesh>
          <mesh position={[HALL_WIDTH / 2 - 0.12, HALL_HEIGHT / 2, 0]} receiveShadow>
            <boxGeometry args={[0.22, HALL_HEIGHT, 0.34]} />
            <meshStandardMaterial color="#3c0e1c" roughness={0.62} />
          </mesh>
          <mesh position={[HALL_WIDTH / 2 - 0.23, HALL_HEIGHT / 2, 0]}>
            <boxGeometry args={[0.04, HALL_HEIGHT - 0.6, 0.06]} />
            <meshStandardMaterial color="#d4af37" roughness={0.3} metalness={0.86} />
          </mesh>
          <mesh position={[0, HALL_HEIGHT - 0.18, 0]}>
            <boxGeometry args={[HALL_WIDTH, 0.24, 0.22]} />
            <meshStandardMaterial color="#cfa83c" roughness={0.36} metalness={0.78} />
          </mesh>
        </group>
      ))}

      {/* Warm Ceiling Chandelier Fixtures along the aisle (keep real pointLights sparse for rock-solid FPS!) */}
      {ceilingLights.map((z, idx) => (
        <group key={`light-${z}`} position={[0, HALL_HEIGHT - 0.72, z]}>
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
            <meshStandardMaterial color="#d4af37" roughness={0.25} metalness={0.9} />
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.52, 0.032, 8, 22]} />
            <meshStandardMaterial color="#e0be5a" roughness={0.25} metalness={0.9} />
          </mesh>
          <mesh position={[0, -0.04, 0]}>
            <sphereGeometry args={[0.14, 10, 8]} />
            <meshStandardMaterial
              color="#fff4da"
              emissive="#ffdca0"
              emissiveIntensity={1.5}
              toneMapped={false}
            />
          </mesh>
          {/* Only every 4th chandelier casts a real-time pointLight (cuts shader cost ~75%!) */}
          {idx % 4 === 0 && (
            <pointLight color="#ffdca6" intensity={2.2} distance={26} decay={1.6} />
          )}
        </group>
      ))}

      {/* Grand Arched Doorway leading into the lit Message Room! */}
      <group position={[0, 0, metrics.archwayZ]}>
        {/* Left wall panel flanking doorway */}
        <mesh position={[-(HALL_WIDTH / 2 + 1.55) / 2, HALL_HEIGHT / 2, 0]}>
          <boxGeometry args={[(HALL_WIDTH - 3.1) / 2, HALL_HEIGHT, 0.42]} />
          <meshStandardMaterial color="#340a17" roughness={0.78} />
        </mesh>
        {/* Right wall panel flanking doorway */}
        <mesh position={[(HALL_WIDTH / 2 + 1.55) / 2, HALL_HEIGHT / 2, 0]}>
          <boxGeometry args={[(HALL_WIDTH - 3.1) / 2, HALL_HEIGHT, 0.42]} />
          <meshStandardMaterial color="#340a17" roughness={0.78} />
        </mesh>
        {/* Top lintel wall above doorway */}
        <mesh position={[0, HALL_HEIGHT - 0.9, 0]}>
          <boxGeometry args={[3.3, 1.8, 0.42]} />
          <meshStandardMaterial color="#340a17" roughness={0.78} />
        </mesh>
        {/* Ornate antique gold doorway pillars */}
        <mesh position={[-1.62, 2.0, 0]}>
          <boxGeometry args={[0.22, 4.0, 0.56]} />
          <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.88} />
        </mesh>
        <mesh position={[1.62, 2.0, 0]}>
          <boxGeometry args={[0.22, 4.0, 0.56]} />
          <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.88} />
        </mesh>
        <mesh position={[0, 4.02, 0]}>
          <boxGeometry args={[3.55, 0.24, 0.58]} />
          <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.88} />
        </mesh>
        {/* Live ticking Together Clock plaque mounted right above the Message Room archway! */}
        <TogetherClock3D position={[0, 4.86, -0.3]} rotationY={Math.PI} />

        {/* Two completion symbols flanking the archway (Film Reel = Cinema, Chat Bubble = Messages) */}
        {showWingDoors && (
          <>
            <mesh position={[-2.15, 4.25, -0.28]}>
              <torusGeometry args={[0.24, 0.06, 8, 18]} />
              <meshStandardMaterial
                color={cinemaCompleted ? '#ffe48f' : '#5e4c2a'}
                emissive={cinemaCompleted ? '#ffbe4d' : '#000000'}
                emissiveIntensity={cinemaCompleted ? 1.8 : 0}
                roughness={0.25}
                metalness={0.85}
              />
            </mesh>
            <mesh position={[2.15, 4.25, -0.28]}>
              <sphereGeometry args={[0.22, 12, 10]} />
              <meshStandardMaterial
                color={conversationCompleted ? '#ffe48f' : '#5e4c2a'}
                emissive={conversationCompleted ? '#ffbe4d' : '#000000'}
                emissiveIntensity={conversationCompleted ? 1.8 : 0}
                roughness={0.25}
                metalness={0.85}
              />
            </mesh>
            {/* Locked sliding barrier doors inside the archway until BOTH rooms are visited */}
            <mesh
              ref={barrierLeftRef}
              position={[-0.78, 1.96, -0.05]}
              onClick={(e) => {
                if (!messageRoomUnlocked) {
                  e.stopPropagation();
                  onSelectWingDoor?.('letter');
                }
              }}
            >
              <boxGeometry args={[1.56, 3.92, 0.14]} />
              <meshStandardMaterial color="#2a0712" roughness={0.5} metalness={0.28} />
            </mesh>
            <mesh
              ref={barrierRightRef}
              position={[0.78, 1.96, -0.05]}
              onClick={(e) => {
                if (!messageRoomUnlocked) {
                  e.stopPropagation();
                  onSelectWingDoor?.('letter');
                }
              }}
            >
              <boxGeometry args={[1.56, 3.92, 0.14]} />
              <meshStandardMaterial color="#2a0712" roughness={0.5} metalness={0.28} />
            </mesh>
          </>
        )}

        {/* Soft warm doorway glow spilling out into the aisle as a beckoning beacon */}
        <pointLight position={[0, 2.8, 1.2]} color="#ffc872" intensity={2.6} distance={11} decay={1.8} />
      </group>

      {/* PHYSICAL SIDE DOORS RIGHT AT THE END OF THE GALLERY AISLE (BESIDE MEMORY #16!) */}
      {showWingDoors && (
        <>
          {/* LEFT WALL: Vintage Cinema Door */}
          <group
            position={[-HALL_WIDTH / 2 + 0.12, 0, metrics.archwayZ - 2.35]}
            rotation={[0, Math.PI / 2, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectWingDoor?.('cinema');
            }}
          >
            <mesh position={[0, 1.85, 0]}>
              <boxGeometry args={[2.25, 3.7, 0.16]} />
              <meshStandardMaterial color={cinemaCompleted ? '#f2d37a' : '#c9a230'} roughness={0.24} metalness={0.88} />
            </mesh>
            <mesh position={[0, 1.78, 0.08]}>
              <boxGeometry args={[1.88, 3.44, 0.08]} />
              <meshStandardMaterial color="#3c0c1b" roughness={0.56} />
            </mesh>
            <mesh position={[0, 4.18, 0.05]}>
              <planeGeometry args={[2.35, 0.68]} />
              <meshBasicMaterial map={cinemaSignTex} />
            </mesh>
          </group>

          {/* RIGHT WALL: Messages / Conversation Archive Door */}
          <group
            position={[HALL_WIDTH / 2 - 0.12, 0, metrics.archwayZ - 2.35]}
            rotation={[0, -Math.PI / 2, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectWingDoor?.('conversation');
            }}
          >
            <mesh position={[0, 1.85, 0]}>
              <boxGeometry args={[2.25, 3.7, 0.16]} />
              <meshStandardMaterial color={conversationCompleted ? '#f2d37a' : '#c9a230'} roughness={0.24} metalness={0.88} />
            </mesh>
            <mesh position={[0, 1.78, 0.08]}>
              <boxGeometry args={[1.88, 3.44, 0.08]} />
              <meshStandardMaterial color="#3c1b10" roughness={0.58} />
            </mesh>
            <mesh position={[0, 4.18, 0.05]}>
              <planeGeometry args={[2.35, 0.68]} />
              <meshBasicMaterial map={messagesSignTex} />
            </mesh>
          </group>
        </>
      )}

      {/* Center Bouquet Hall inlaid gold ring */}
      <mesh position={[0, 0.006, 2.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.55, 1.68, 48]} />
        <meshStandardMaterial color="#d4af37" roughness={0.32} metalness={0.82} />
      </mesh>
      <mesh position={[0, 0.005, 2.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[1.85, 1.89, 48]} />
        <meshStandardMaterial color="#c99f32" roughness={0.38} metalness={0.78} />
      </mesh>

      {/* Dynamic Gold-Framed Photographs along the long aisle (Memory #16 is a special locked golden frame!) */}
      {frameSlots.map((slot) => (
        <PhotoFrame3D
          key={slot.key}
          imageUrl={slot.isSecret && !secretUnlocked ? undefined : slot.url}
          mediaType={slot.mediaType}
          position={[slot.x, 2.15, slot.z]}
          rotationY={slot.rotY}
          active={activePhotoIndex === slot.index}
          focused={focusedPhotoIndex === slot.index}
          fallbackLabel={slot.title}
          slotNumber={slot.url && !(slot.isSecret && !secretUnlocked) ? undefined : slot.slotNumber}
          isSecret={slot.isSecret}
          isLocked={Boolean(slot.isSecret && !secretUnlocked)}
          onSelect={onSelectFrame ? () => onSelectFrame(slot) : undefined}
        />
      ))}
    </group>
  );
};
