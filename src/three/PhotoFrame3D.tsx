import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

interface PhotoFrame3DProps {
  imageUrl?: string;
  position: [number, number, number];
  rotationY: number;
  active?: boolean;
  focused?: boolean;
  fallbackLabel?: string;
  slotNumber?: number;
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

export const PhotoFrame3D: React.FC<PhotoFrame3DProps> = ({
  imageUrl,
  position,
  rotationY,
  active = false,
  focused = false,
  fallbackLabel = 'Our Memory',
  slotNumber,
  onSelect,
}) => {
  const glowMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spotRef = useRef<THREE.PointLight>(null);
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  const [hovered, setHovered] = useState(false);
  const [aspect, setAspect] = useState(0.82);

  const placeholder = useMemo(
    () => createPlaceholderTexture(fallbackLabel, slotNumber),
    [fallbackLabel, slotNumber]
  );

  useEffect(() => {
    if (!imageUrl) {
      setTexture(null);
      return;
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
        loaded.anisotropy = 4;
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
  }, [imageUrl]);

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      if (hovered) document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  useEffect(() => {
    return () => {
      placeholder.dispose();
    };
  }, [placeholder]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const lit = focused || active || hovered;
    if (glowMatRef.current) {
      const target = focused ? 1.15 : lit ? 0.8 : 0.12;
      glowMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        glowMatRef.current.emissiveIntensity,
        target,
        dt * 6
      );
    }
    if (spotRef.current) {
      const target = focused ? 3.8 : lit ? 2.4 : 0.9;
      spotRef.current.intensity = THREE.MathUtils.lerp(spotRef.current.intensity, target, dt * 6);
    }
  });

  const frameH = aspect > 1.1 ? 1.75 : 2.15;
  const frameW = frameH * aspect;
  const border = 0.14;
  const matPad = 0.1;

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
      {/* Outer ornate antique gold backing glow halo */}
      <mesh position={[0, 0, -0.02]}>
        <boxGeometry
          args={[
            frameW + border * 2 + matPad * 2 + 0.16,
            frameH + border * 2 + matPad * 2 + 0.16,
            0.04,
          ]}
        />
        <meshStandardMaterial
          ref={glowMatRef}
          color="#d4af37"
          emissive="#f2c968"
          emissiveIntensity={0.12}
          roughness={0.35}
          metalness={0.8}
        />
      </mesh>

      {/* Main carved gold frame bars */}
      <mesh position={[0, frameH / 2 + matPad + border / 2, 0.06]} castShadow>
        <boxGeometry args={[frameW + matPad * 2 + border * 2, border, 0.11]} />
        <meshStandardMaterial color="#cfa83c" roughness={0.28} metalness={0.88} />
      </mesh>
      <mesh position={[0, -(frameH / 2 + matPad + border / 2), 0.06]} castShadow>
        <boxGeometry args={[frameW + matPad * 2 + border * 2, border, 0.11]} />
        <meshStandardMaterial color="#cfa83c" roughness={0.28} metalness={0.88} />
      </mesh>
      <mesh position={[-(frameW / 2 + matPad + border / 2), 0, 0.06]} castShadow>
        <boxGeometry args={[border, frameH + matPad * 2, 0.11]} />
        <meshStandardMaterial color="#cfa83c" roughness={0.28} metalness={0.88} />
      </mesh>
      <mesh position={[frameW / 2 + matPad + border / 2, 0, 0.06]} castShadow>
        <boxGeometry args={[border, frameH + matPad * 2, 0.11]} />
        <meshStandardMaterial color="#cfa83c" roughness={0.28} metalness={0.88} />
      </mesh>

      {/* Warm cream museum mat board */}
      <mesh position={[0, 0, 0.02]}>
        <planeGeometry args={[frameW + matPad * 2, frameH + matPad * 2]} />
        <meshStandardMaterial color="#f5ebd6" roughness={0.92} metalness={0.0} />
      </mesh>

      {/* Actual photograph surface (clickable!) */}
      <mesh position={[0, 0, 0.032]}>
        <planeGeometry args={[frameW, frameH]} />
        <meshStandardMaterial
          map={texture || placeholder}
          roughness={0.55}
          metalness={0.02}
          emissive="#fff6e0"
          emissiveMap={texture || placeholder}
          emissiveIntensity={focused ? 0.36 : active || hovered ? 0.22 : 0.06}
        />
      </mesh>

      {/* Brass gallery picture light bar above frame */}
      <mesh position={[0, frameH / 2 + matPad + border + 0.18, 0.24]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.022, 0.022, Math.min(1.1, frameW * 0.65), 10]} />
        <meshStandardMaterial color="#d4af37" roughness={0.24} metalness={0.9} />
      </mesh>
      <mesh position={[0, frameH / 2 + matPad + border + 0.16, 0.1]}>
        <boxGeometry args={[0.06, 0.03, 0.28]} />
        <meshStandardMaterial color="#b89127" roughness={0.3} metalness={0.88} />
      </mesh>

      <pointLight
        ref={spotRef}
        position={[0, frameH / 2 + 0.25, 0.95]}
        color="#ffe2ad"
        intensity={0.9}
        distance={5.4}
        decay={2}
      />
    </group>
  );
};
