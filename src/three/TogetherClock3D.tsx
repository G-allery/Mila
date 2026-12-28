import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// Verified DD/MM/YYYY start date: August 5, 2024 ("2 years and 4-5 months" as of Dec 2026)
const START_DATE = new Date(2024, 7, 5, 0, 0, 0); // Month is 0-indexed: 7 = August

function computeElapsed(now: Date) {
  const diffMs = Math.max(0, now.getTime() - START_DATE.getTime());
  const totalSeconds = Math.floor(diffMs / 1000);
  const secs = totalSeconds % 60;
  const mins = Math.floor(totalSeconds / 60) % 60;
  const hours = Math.floor(totalSeconds / 3600) % 24;
  const days = Math.floor(totalSeconds / 86400);

  // Exact calendar years & months
  let years = now.getFullYear() - START_DATE.getFullYear();
  let months = now.getMonth() - START_DATE.getMonth();
  let remDays = now.getDate() - START_DATE.getDate();

  if (remDays < 0) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const yLabel = `${years} ${years === 1 ? 'year' : 'years'}`;
  const mLabel = `${months} ${months === 1 ? 'month' : 'months'}`;
  const totalSummary = years > 0 ? `${yLabel} and ${mLabel}` : mLabel;

  return { days, hours, mins, secs, totalSummary };
}

function drawClockCanvas(canvas: HTMLCanvasElement, now: Date) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  const { days, hours, mins, secs, totalSummary } = computeElapsed(now);

  // Deep burgundy velvet gradient plate
  const grad = ctx.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, W * 0.6);
  grad.addColorStop(0, '#4f1224');
  grad.addColorStop(1, '#1d050c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // Fine inner antique-gold hairline border
  ctx.strokeStyle = 'rgba(242, 214, 128, 0.72)';
  ctx.lineWidth = 4;
  ctx.strokeRect(16, 16, W - 32, H - 32);

  // Eyebrow header
  ctx.fillStyle = 'rgba(242, 222, 160, 0.85)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 22px Georgia, serif';
  ctx.fillText('TOGETHER SINCE  5 / 8 / 2024', W / 2, 58);

  // Main live counter row: DAYS / HOURS / MINS / SECS
  const cols = [
    { val: String(days), unit: 'DAYS' },
    { val: String(hours).padStart(2, '0'), unit: 'HOURS' },
    { val: String(mins).padStart(2, '0'), unit: 'MINS' },
    { val: String(secs).padStart(2, '0'), unit: 'SECS' },
  ];
  const colPositions = [W * 0.16, W * 0.4, W * 0.63, W * 0.85];

  cols.forEach((c, i) => {
    const x = colPositions[i];
    ctx.fillStyle = '#fce59d';
    ctx.font = 'bold 68px system-ui, -apple-system, sans-serif';
    ctx.fillText(c.val, x, 134);

    ctx.fillStyle = 'rgba(242, 222, 160, 0.78)';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(c.unit, x, 180);

    // Subtle divider dot between columns
    if (i < 3) {
      const midX = (x + colPositions[i + 1]) / 2;
      ctx.fillStyle = 'rgba(212, 175, 55, 0.55)';
      ctx.font = 'bold 46px Georgia, serif';
      ctx.fillText(':', midX, 130);
    }
  });

  // Thin gold divider line
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W * 0.22, 208);
  ctx.lineTo(W * 0.78, 208);
  ctx.stroke();

  // Exact calendar duration beneath (e.g., "2 years and 4 months")
  ctx.fillStyle = '#fbf6ec';
  ctx.font = 'italic 36px Georgia, serif';
  ctx.fillText(totalSummary, W / 2, 252);
}

interface TogetherClock3DProps {
  position: [number, number, number];
  rotationY?: number;
}

export const TogetherClock3D: React.FC<TogetherClock3DProps> = ({
  position,
  rotationY = Math.PI,
}) => {
  const lastSecRef = useRef(-1);

  const { canvas, texture } = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 300;
    drawClockCanvas(c, new Date());
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return { canvas: c, texture: tex };
  }, []);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  // Lightweight 1-Hz refresh (zero wasted GPU work between seconds!)
  useFrame(() => {
    const now = new Date();
    const sec = now.getSeconds();
    if (sec !== lastSecRef.current) {
      lastSecRef.current = sec;
      drawClockCanvas(canvas, now);
      texture.needsUpdate = true;
    }
  });

  const plateW = 3.4;
  const plateH = 1.0;
  const bezel = 0.08;

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Ornate antique gold outer backing bezel */}
      <mesh position={[0, 0, -0.04]} castShadow>
        <boxGeometry args={[plateW + bezel * 2, plateH + bezel * 2, 0.08]} />
        <meshStandardMaterial
          color="#d4af37"
          roughness={0.26}
          metalness={0.9}
          emissive="#a67c18"
          emissiveIntensity={0.22}
        />
      </mesh>

      {/* Live-ticking glowing clock face */}
      <mesh position={[0, 0, 0.008]}>
        <planeGeometry args={[plateW, plateH]} />
        <meshStandardMaterial
          map={texture}
          emissiveMap={texture}
          emissive="#ffe7b0"
          emissiveIntensity={0.55}
          roughness={0.42}
          metalness={0.05}
        />
      </mesh>

      {/* Delicate overhead warm glow washing the brass plaque */}
      <pointLight
        position={[0, 0.45, 0.85]}
        color="#ffd88e"
        intensity={1.6}
        distance={6.5}
        decay={2}
      />
    </group>
  );
};
