import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface PhotoFrame3DProps {
  imageUrl?: string;
  mediaType?: 'image' | 'video';
  position: [number, number, number];
  rotationY: number;
  active?: boolean;
  focused?: boolean;
  fallbackLabel?: string;
  slotNumber?: number;
  isSecret?: boolean;
  isLocked?: boolean;
  onSelect?: () => void;
}

function createPlaceholderTexture(label: string, slotNumber?: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 512, 640);
  grad.addColorStop(0, '#3a0b1a');
  grad.addColorStop(0.5, '#521124');
  grad.addColorStop(1, '#240710');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 640);

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.6)';
  ctx.lineWidth = 4;
  ctx.strokeRect(28, 28, 456, 584);
  ctx.lineWidth = 1.5;
  ctx.strokeRect(42, 42, 428, 556);

  if (slotNumber !== undefined) {
    ctx.fillStyle = 'rgba(242, 222, 160, 0.55)';
    ctx.textAlign = 'center';
    ctx.font = '600 22px Georgia, serif';
    ctx.fillText(`MEMORY ${slotNumber}`, 256, 220);
  }

  ctx.fillStyle = '#f2dea0';
  ctx.textAlign = 'center';
  ctx.font = 'italic 36px Georgia, serif';
  ctx.fillText('Mark & Milly', 256, 305);

  ctx.fillStyle = 'rgba(251, 246, 236, 0.72)';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(label.slice(0, 34), 256, 355);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Radiant royal-gold veiled canvas for the locked final secret frame in the aisle
function createSecretLockedTexture(slotNumber?: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(256, 300, 30, 256, 320, 380);
  grad.addColorStop(0, '#5a3f10');
  grad.addColorStop(0.5, '#2b1a06');
  grad.addColorStop(1, '#180c04');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 640);

  ctx.strokeStyle = '#f2d37a';
  ctx.lineWidth = 6;
  ctx.strokeRect(24, 24, 464, 592);
  ctx.lineWidth = 2;
  ctx.strokeRect(42, 42, 428, 556);

  // Draw crisp golden padlock icon in center
  ctx.strokeStyle = '#fae59e';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(256, 258, 48, Math.PI, 0, false);
  ctx.stroke();

  ctx.fillStyle = '#d4af37';
  ctx.beginPath();
  ctx.roundRect(184, 260, 144, 118, 22);
  ctx.fill();
  ctx.strokeStyle = '#fff0b8';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Keyhole
  ctx.fillStyle = '#261404';
  ctx.beginPath();
  ctx.arc(256, 308, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(246, 314);
  ctx.lineTo(266, 314);
  ctx.lineTo(272, 348);
  ctx.lineTo(240, 348);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fae59e';
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.fillText(`MEMORY #${slotNumber ?? 24}`, 256, 150);

  ctx.fillStyle = '#fff1c9';
  ctx.font = 'italic 28px Georgia, serif';
  ctx.fillText('Locked Secret', 256, 448);

  ctx.fillStyle = 'rgba(250, 229, 158, 0.85)';
  ctx.font = '20px Georgia, serif';
  ctx.fillText('Tap to enter 4-digit PIN', 256, 492);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const PhotoFrame3D: React.FC<PhotoFrame3DProps> = React.memo(({
  imageUrl,
  mediaType = 'image',
  position,
  rotationY,
  active = false,
  focused = false,
  fallbackLabel = 'Our Memory',
  slotNumber,
  isSecret = false,
  isLocked = false,
  onSelect,
}) => {
  const glowMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [hovered, setHovered] = useState(false);
  const [aspect, setAspect] = useState(0.82);

  const placeholder = useMemo(
    () =>
      isLocked
        ? createSecretLockedTexture(slotNumber)
        : createPlaceholderTexture(fallbackLabel, slotNumber),
    [isLocked, fallbackLabel, slotNumber]
  );

  useEffect(() => {
    if (!imageUrl || isLocked) {
      setTexture(null);
      return;
    }

    // Live muted looping VideoTexture when a gallery slot contains a video!
    // Only decodes/plays while near, focused, or hovered so distant videos never stall the GPU.
    if (mediaType === 'video') {
      const video = document.createElement('video');
      video.src = imageUrl;
      video.crossOrigin = 'anonymous';
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.preload = 'metadata';
      video.onloadedmetadata = () => {
        if (video.videoWidth > 0 && video.videoHeight > 0) {
          setAspect(THREE.MathUtils.clamp(video.videoWidth / video.videoHeight, 0.72, 1.52));
        }
      };
      videoElRef.current = video;
      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.generateMipmaps = false;
      vTex.minFilter = THREE.LinearFilter;
      setTexture(vTex);
      return () => {
        videoElRef.current = null;
        video.pause();
        video.src = '';
        vTex.dispose();
      };
    }

    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      imageUrl,
      (loaded) => {
        if (cancelled) {
          loaded.dispose();
          return;
        }
        loaded.colorSpace = THREE.SRGBColorSpace;
        loaded.anisotropy = 2;
        const img = loaded.image as HTMLImageElement | undefined;
        if (img && img.width > 0 && img.height > 0) {
          setAspect(THREE.MathUtils.clamp(img.width / img.height, 0.68, 1.52));
        }
        setTexture(loaded);
      },
      undefined,
      () => {
        if (!cancelled) setTexture(null);
      }
    );
    return () => {
      cancelled = true;
    };
  }, [imageUrl, mediaType, isLocked]);

  // Play video texture ONLY when the visitor is close, focusing, or hovering this frame!
  useEffect(() => {
    const v = videoElRef.current;
    if (!v) return;
    if (active || focused || hovered) {
      void v.play().catch(() => {
        // Mobile autoplay may pause until tapped; focus modal always plays cleanly!
      });
    } else if (!v.paused) {
      v.pause();
    }
  }, [active, focused, hovered, texture]);

  useEffect(() => {
    if (hovered) document.body.style.cursor = 'pointer';
    return () => {
      if (hovered) document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useEffect(() => {
    return () => {
      placeholder.dispose();
    };
  }, [placeholder]);

  useFrame((state, delta) => {
    const glow = glowMatRef.current;
    if (!glow) return;
    if (!isSecret && !focused && !active && !hovered && Math.abs(glow.opacity - 0.16) < 0.01) {
      return; // Zero work for inactive distant frames!
    }
    const dt = Math.min(delta, 0.05);
    const pulse = isSecret ? 0.1 + Math.sin(state.clock.elapsedTime * 2.8) * 0.08 : 0;
    const lit = focused || active || hovered;
    const target = isSecret
      ? (focused ? 0.85 : 0.55 + pulse)
      : focused
      ? 0.72
      : lit
      ? 0.48
      : 0.16;
    glow.opacity = THREE.MathUtils.lerp(glow.opacity, target, dt * 6);
  });

  const frameH = aspect > 1.1 ? 1.75 : 2.15;
  const frameW = frameH * aspect;
  const border = isSecret ? 0.2 : 0.14;
  const matPad = 0.1;
  const frameMetalColor = isSecret ? '#f0c94d' : '#cfa83c';
  const frameMetalEmissive = isSecret ? '#c9931a' : '#000000';
  const frameMetalEmissiveIntensity = isSecret ? 0.35 : 0;

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        if (!onSelect) return;
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={() => setHovered(false)}
      onClick={(e) => {
        if (!onSelect || e.delta > 6) return;
        e.stopPropagation();
        onSelect();
      }}
    >
      {/* Outer ornate radiant gold backing glow halo (zero-light meshBasicMaterial!) */}
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry
          args={[
            frameW + border * 2 + matPad * 2 + (isSecret ? 0.34 : 0.18),
            frameH + border * 2 + matPad * 2 + (isSecret ? 0.34 : 0.18),
            0.04,
          ]}
        />
        <meshBasicMaterial
          ref={glowMatRef}
          color={isSecret ? '#ffd86b' : '#f2c968'}
          transparent
          opacity={isSecret ? 0.55 : 0.16}
          depthWrite={false}
        />
      </mesh>

      {/* Main carved gold frame bars (brighter & thicker royal gold on Memory #16!) */}
      <mesh position={[0, frameH / 2 + matPad + border / 2, 0.06]}>
        <boxGeometry args={[frameW + matPad * 2 + border * 2, border, isSecret ? 0.16 : 0.11]} />
        <meshStandardMaterial
          color={frameMetalColor}
          emissive={frameMetalEmissive}
          emissiveIntensity={frameMetalEmissiveIntensity}
          roughness={isSecret ? 0.18 : 0.28}
          metalness={0.85}
        />
      </mesh>
      <mesh position={[0, -(frameH / 2 + matPad + border / 2), 0.06]}>
        <boxGeometry args={[frameW + matPad * 2 + border * 2, border, isSecret ? 0.16 : 0.11]} />
        <meshStandardMaterial
          color={frameMetalColor}
          emissive={frameMetalEmissive}
          emissiveIntensity={frameMetalEmissiveIntensity}
          roughness={isSecret ? 0.18 : 0.28}
          metalness={0.85}
        />
      </mesh>
      <mesh position={[-(frameW / 2 + matPad + border / 2), 0, 0.06]}>
        <boxGeometry args={[border, frameH + matPad * 2, isSecret ? 0.16 : 0.11]} />
        <meshStandardMaterial
          color={frameMetalColor}
          emissive={frameMetalEmissive}
          emissiveIntensity={frameMetalEmissiveIntensity}
          roughness={isSecret ? 0.18 : 0.28}
          metalness={0.85}
        />
      </mesh>
      <mesh position={[frameW / 2 + matPad + border / 2, 0, 0.06]}>
        <boxGeometry args={[border, frameH + matPad * 2, isSecret ? 0.16 : 0.11]} />
        <meshStandardMaterial
          color={frameMetalColor}
          emissive={frameMetalEmissive}
          emissiveIntensity={frameMetalEmissiveIntensity}
          roughness={isSecret ? 0.18 : 0.28}
          metalness={0.85}
        />
      </mesh>

      {/* Special Royal-Gold Double Corner Medallions & Crown Emblem ONLY on Memory #16 */}
      {isSecret && (
        <>
          {[
            [-(frameW / 2 + matPad + border / 2), frameH / 2 + matPad + border / 2],
            [frameW / 2 + matPad + border / 2, frameH / 2 + matPad + border / 2],
            [-(frameW / 2 + matPad + border / 2), -(frameH / 2 + matPad + border / 2)],
            [frameW / 2 + matPad + border / 2, -(frameH / 2 + matPad + border / 2)],
          ].map(([cx, cy], i) => (
            <mesh key={i} position={[cx, cy, 0.15]}>
              <octahedronGeometry args={[0.115, 0]} />
              <meshStandardMaterial
                color="#fff0aa"
                emissive="#ffca42"
                emissiveIntensity={0.85}
                roughness={0.15}
                metalness={0.95}
              />
            </mesh>
          ))}
          {/* Top royal golden crown jewel */}
          <mesh position={[0, frameH / 2 + matPad + border + 0.12, 0.14]} rotation={[0, 0, Math.PI / 4]}>
            <octahedronGeometry args={[0.13, 0]} />
            <meshStandardMaterial
              color="#fff4c4"
              emissive="#ffd252"
              emissiveIntensity={1.15}
              roughness={0.12}
              metalness={0.95}
              toneMapped={false}
            />
          </mesh>
        </>
      )}

      {/* Warm cream museum mat board (gold-tinted on Memory #16, zero PBR cost) */}
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[frameW + matPad * 2, frameH + matPad * 2]} />
        <meshBasicMaterial color={isSecret ? '#f9e7b2' : '#f2e6cf'} />
      </mesh>

      {/* Photograph or locked golden veil surface (crisp self-lit museum canvas, zero shader stalls!) */}
      <mesh position={[0, 0, 0.032]}>
        <planeGeometry args={[frameW, frameH]} />
        <meshBasicMaterial
          map={texture || placeholder}
          toneMapped={false}
          color={focused || active || hovered || isSecret ? '#ffffff' : '#ede4d5'}
        />
      </mesh>

      {/* Brass gallery picture light bar above frame */}
      <mesh position={[0, frameH / 2 + matPad + border + 0.24, 0.24]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.024, 0.024, Math.min(1.25, frameW * 0.7), 8]} />
        <meshBasicMaterial color={focused || active || hovered || isSecret ? '#ffe49e' : '#d4af37'} />
      </mesh>
      <mesh position={[0, frameH / 2 + matPad + border + 0.22, 0.1]}>
        <boxGeometry args={[0.06, 0.03, 0.28]} />
        <meshBasicMaterial color="#b89127" />
      </mesh>

      {/* Soft additive wall-wash glow beneath the brass picture light (replaces laggy pointLight!) */}
      {(isSecret || focused || active || hovered) && (
        <mesh position={[0, frameH / 2 + matPad + 0.02, 0.045]}>
          <planeGeometry args={[frameW * 1.15, frameH * 0.72]} />
          <meshBasicMaterial
            color={isSecret ? '#ffd872' : '#ffe2ad'}
            transparent
            opacity={isSecret ? 0.14 : focused ? 0.12 : 0.07}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
      )}
    </group>
  );
});
