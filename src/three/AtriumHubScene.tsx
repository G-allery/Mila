import React, { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface AtriumHubSceneProps {
  active: boolean;
  cinemaCompleted: boolean;
  conversationCompleted: boolean;
  trainUnlocked: boolean;
  onSelectDoor: (door: 'cinema' | 'conversation' | 'train') => void;
}

function createSignTexture(title: string, subtitle: string, lit: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 160;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = lit ? '#3d1020' : '#1d0710';
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = lit ? '#fae08f' : '#8a6d30';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = lit ? '#ffeab0' : '#c8ad6c';
  ctx.textAlign = 'center';
  ctx.font = '600 40px Georgia, serif';
  ctx.fillText(title, 256, 76);
  ctx.fillStyle = lit ? '#fff5dc' : 'rgba(251,246,236,0.58)';
  ctx.font = 'italic 22px Georgia, serif';
  ctx.fillText(subtitle, 256, 118);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Grand Symmetrical Burgundy & Gold Atrium Hub:
// LEFT: Vintage Cinema | RIGHT: Conversation Archive | CENTER: Locked Final Room (Train)
export const AtriumHubScene: React.FC<AtriumHubSceneProps> = ({
  active,
  cinemaCompleted,
  conversationCompleted,
  trainUnlocked,
  onSelectDoor,
}) => {
  const leftDoorRef = useRef<THREE.Mesh>(null);
  const rightDoorRef = useRef<THREE.Mesh>(null);
  const reelRef = useRef<THREE.Mesh>(null);
  const bubbleRef = useRef<THREE.Mesh>(null);
  const openAmtRef = useRef(0);

  const cinemaTex = useMemo(
    () =>
      createSignTexture(
        'VINTAGE CINEMA',
        cinemaCompleted ? 'Completed ✓ — Enter again' : 'Left Wing — Enter',
        cinemaCompleted
      ),
    [cinemaCompleted]
  );
  const convTex = useMemo(
    () =>
      createSignTexture(
        'CONVERSATION ARCHIVE',
        conversationCompleted ? 'Completed ✓ — Enter again' : 'Right Wing — Enter',
        conversationCompleted
      ),
    [conversationCompleted]
  );
  const trainTex = useMemo(
    () =>
      createSignTexture(
        'THE LAST TRAIN',
        trainUnlocked ? 'Unlocked — Step inside' : 'Locked — Complete both wings',
        trainUnlocked
      ),
    [trainUnlocked]
  );

  useFrame(({ clock }, delta) => {
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    const targetOpen = trainUnlocked ? 1 : 0;
    openAmtRef.current = THREE.MathUtils.lerp(openAmtRef.current, targetOpen, dt * 1.4);

    if (leftDoorRef.current) {
      leftDoorRef.current.position.x = -0.82 - openAmtRef.current * 1.05;
    }
    if (rightDoorRef.current) {
      rightDoorRef.current.position.x = 0.82 + openAmtRef.current * 1.05;
    }
    if (reelRef.current && cinemaCompleted) {
      reelRef.current.rotation.z = clock.elapsedTime * 0.7;
    }
    if (bubbleRef.current && conversationCompleted) {
      bubbleRef.current.scale.setScalar(1 + Math.sin(clock.elapsedTime * 2.4) * 0.05);
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Cream marble grand floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[18, 16]} />
        <meshStandardMaterial color="#f2e6cf" roughness={0.25} metalness={0.14} />
      </mesh>
      {/* Decorative gold floor inlay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 1.0]}>
        <ringGeometry args={[2.1, 2.26, 48]} />
        <meshStandardMaterial color="#d4af37" roughness={0.28} metalness={0.85} />
      </mesh>
      {/* Deep burgundy arched walls */}
      <mesh position={[0, 3.6, 5.8]}>
        <boxGeometry args={[18, 7.2, 0.4]} />
        <meshStandardMaterial color="#2b0813" roughness={0.82} />
      </mesh>
      <mesh position={[-8.6, 3.6, 0]}>
        <boxGeometry args={[0.4, 7.2, 16]} />
        <meshStandardMaterial color="#270711" roughness={0.82} />
      </mesh>
      <mesh position={[8.6, 3.6, 0]}>
        <boxGeometry args={[0.4, 7.2, 16]} />
        <meshStandardMaterial color="#270711" roughness={0.82} />
      </mesh>
      {/* Ceiling */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 7.2, 0]}>
        <planeGeometry args={[18, 16]} />
        <meshStandardMaterial color="#1b050c" roughness={0.9} />
      </mesh>

      {/* Ornate gold pilasters framing symmetry */}
      {[-5.2, -2.55, 2.55, 5.2].map((x) => (
        <group key={`pil-${x}`} position={[x, 3.6, 5.45]}>
          <mesh>
            <boxGeometry args={[0.38, 7.1, 0.38]} />
            <meshStandardMaterial color="#3c0c1b" roughness={0.7} />
          </mesh>
          <mesh position={[0, 0, -0.21]}>
            <boxGeometry args={[0.1, 6.8, 0.04]} />
            <meshStandardMaterial color="#d4af37" roughness={0.26} metalness={0.9} />
          </mesh>
        </group>
      ))}

      {/* ===== LEFT: VINTAGE CINEMA DOOR ===== */}
      <group
        position={[-5.35, 0, 5.48]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectDoor('cinema');
        }}
      >
        <mesh position={[0, 2.1, 0]}>
          <boxGeometry args={[2.55, 4.2, 0.16]} />
          <meshStandardMaterial color="#d4af37" roughness={0.24} metalness={0.88} />
        </mesh>
        <mesh position={[0, 2.02, -0.09]}>
          <boxGeometry args={[2.18, 3.92, 0.08]} />
          <meshStandardMaterial color="#420f1f" roughness={0.55} />
        </mesh>
        <mesh position={[0, 4.65, -0.05]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.6, 0.8]} />
          <meshBasicMaterial map={cinemaTex} />
        </mesh>
      </group>

      {/* ===== RIGHT: CONVERSATION ARCHIVE DOOR ===== */}
      <group
        position={[5.35, 0, 5.48]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectDoor('conversation');
        }}
      >
        <mesh position={[0, 2.1, 0]}>
          <boxGeometry args={[2.55, 4.2, 0.16]} />
          <meshStandardMaterial color="#d4af37" roughness={0.24} metalness={0.88} />
        </mesh>
        <mesh position={[0, 2.02, -0.09]}>
          <boxGeometry args={[2.18, 3.92, 0.08]} />
          <meshStandardMaterial color="#3c1b10" roughness={0.58} />
        </mesh>
        <mesh position={[0, 4.65, -0.05]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[2.6, 0.8]} />
          <meshBasicMaterial map={convTex} />
        </mesh>
      </group>

      {/* ===== CENTER: LOCKED FINAL ROOM (TRAIN) WITH MECHANICAL SLIDING DOORS ===== */}
      <group
        position={[0, 0, 5.48]}
        onClick={(e) => {
          e.stopPropagation();
          onSelectDoor('train');
        }}
      >
        {/* Grand outer gold arch frame */}
        <mesh position={[0, 2.45, 0.08]}>
          <boxGeometry args={[3.95, 4.9, 0.24]} />
          <meshStandardMaterial color="#c9a230" roughness={0.22} metalness={0.9} />
        </mesh>
        {/* Warm golden mist glow revealed inside when unlocked */}
        <mesh position={[0, 2.35, 0.06]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[3.4, 4.55]} />
          <meshBasicMaterial color={trainUnlocked ? '#ffda96' : '#0d0307'} />
        </mesh>
        {/* Sliding Left & Right ornate doors */}
        <mesh ref={leftDoorRef} position={[-0.82, 2.3, -0.06]}>
          <boxGeometry args={[1.64, 4.48, 0.14]} />
          <meshStandardMaterial color="#2a0712" roughness={0.48} metalness={0.25} />
        </mesh>
        <mesh ref={rightDoorRef} position={[0.82, 2.3, -0.06]}>
          <boxGeometry args={[1.64, 4.48, 0.14]} />
          <meshStandardMaterial color="#2a0712" roughness={0.48} metalness={0.25} />
        </mesh>
        {/* Sign plaque */}
        <mesh position={[0, 5.15, -0.06]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[3.2, 0.92]} />
          <meshBasicMaterial map={trainTex} />
        </mesh>

        {/* ===== TWO COMPLETION SYMBOLS ABOVE THE CENTRAL DOOR ===== */}
        {/* 1. Film Reel Symbol (Left) */}
        <mesh ref={reelRef} position={[-1.05, 6.08, -0.1]}>
          <torusGeometry args={[0.32, 0.08, 10, 20]} />
          <meshStandardMaterial
            color={cinemaCompleted ? '#ffe48f' : '#5e4c2a'}
            emissive={cinemaCompleted ? '#ffbe4d' : '#000000'}
            emissiveIntensity={cinemaCompleted ? 1.8 : 0}
            roughness={0.25}
            metalness={0.85}
          />
        </mesh>
        {/* 2. Conversation Bubble Symbol (Right) */}
        <mesh ref={bubbleRef} position={[1.05, 6.08, -0.1]}>
          <sphereGeometry args={[0.3, 14, 12]} />
          <meshStandardMaterial
            color={conversationCompleted ? '#ffe48f' : '#5e4c2a'}
            emissive={conversationCompleted ? '#ffbe4d' : '#000000'}
            emissiveIntensity={conversationCompleted ? 1.8 : 0}
            roughness={0.25}
            metalness={0.85}
          />
        </mesh>
      </group>

      {/* Sparse warm lighting for smooth mobile FPS */}
      <pointLight position={[0, 5.2, 1.5]} color="#ffdfa8" intensity={3.2} distance={22} decay={1.4} />
      <pointLight position={[-5.35, 3.8, 3.6]} color="#ffd299" intensity={2.0} distance={12} decay={1.6} />
      <pointLight position={[5.35, 3.8, 3.6]} color="#ffd299" intensity={2.0} distance={12} decay={1.6} />
    </group>
  );
};
