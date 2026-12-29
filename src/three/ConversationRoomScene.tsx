import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { ConversationMessage } from '../types/expansion';

interface ConversationRoomSceneProps {
  active: boolean;
  messages?: ConversationMessage[];
  onOpenArchive: () => void;
}

function makeMessageCardTexture(msg: ConversationMessage): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 240;
  const ctx = c.getContext('2d')!;
  const isMark = msg.sender_side === 'mark';

  // Tasteful burgundy/gold vs charcoal/blush card matching our aesthetic
  ctx.fillStyle = isMark ? '#4a1426' : '#261d1c';
  ctx.fillRect(0, 0, 512, 240);
  ctx.strokeStyle = isMark ? 'rgba(242,211,122,0.8)' : 'rgba(242,190,204,0.65)';
  ctx.lineWidth = 5;
  ctx.strokeRect(8, 8, 496, 224);

  // Header: Sender name (Mark / Milly) + Date/time
  ctx.textBaseline = 'top';
  ctx.fillStyle = isMark ? '#fae08f' : '#f7c5d4';
  ctx.font = '600 26px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText((msg.sender || (isMark ? 'Mark' : 'Milly')).slice(0, 18), 28, 26);

  const dateStr = [msg.date_group, msg.sent_at_label].filter(Boolean).join(' · ');
  if (dateStr) {
    ctx.fillStyle = 'rgba(251,246,236,0.62)';
    ctx.font = '500 20px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(dateStr.slice(0, 22), 484, 30);
  }

  // Thin divider
  ctx.strokeStyle = 'rgba(212,175,55,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(28, 68);
  ctx.lineTo(484, 68);
  ctx.stroke();

  // Message text with automatic RTL detection for Arabic!
  const isRtl = /[\u0600-\u06FF]/.test(msg.body);
  ctx.direction = isRtl ? 'rtl' : 'ltr';
  ctx.textAlign = isRtl ? 'right' : 'left';
  ctx.fillStyle = '#fbf6ec';
  ctx.font = isRtl
    ? '500 28px "Amiri", "Segoe UI", sans-serif'
    : '500 26px system-ui, -apple-system, sans-serif';

  const clean = msg.body.replace(/\s+/g, ' ').trim();
  const words = clean.split(' ');
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > 450 && cur) {
      lines.push(cur);
      cur = w;
      if (lines.length === 3) break;
    } else {
      cur = test;
    }
  }
  if (lines.length < 3 && cur) lines.push(cur);
  if (lines.length === 3 && clean.length > lines.join(' ').length + 2) {
    lines[2] = `${lines[2].slice(0, -1)}…`;
  }

  const xAnchor = isRtl ? 484 : 28;
  lines.forEach((ln, i) => {
    ctx.fillText(ln, xAnchor, 92 + i * 42);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Style C: Living Messages World — real published messages float gently around Milly as she walks freely!
// Every card shows its sender (Mark / Milly), date/time, and message text (RTL/LTR safe).
export const ConversationRoomScene: React.FC<ConversationRoomSceneProps> = ({
  active,
  messages = [],
  onOpenArchive,
}) => {
  const floatingGroupRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Points>(null);

  // Pick up to 24 real published messages distributed organically around the room
  const displayed = useMemo(() => {
    const real = messages.filter((m) => m.sender_side !== 'system' && m.body.trim().length > 0);
    return real.slice(0, 24);
  }, [messages]);

  const cardData = useMemo(() => {
    return displayed.map((msg, i) => {
      const ring = i < 12 ? 0 : 1;
      const idxInRing = ring === 0 ? i : i - 12;
      const countInRing = Math.min(12, Math.max(1, displayed.length - ring * 12));
      const angle = (idxInRing / countInRing) * Math.PI * 2 + ring * 0.3;
      const radius = ring === 0 ? 4.4 : 6.0;
      const x = Math.sin(angle) * radius;
      const z = 2.6 + Math.cos(angle) * (radius * 0.85);
      const y = 1.6 + ((i * 37) % 100) / 100 * 2.5 + ring * 0.55;
      const rotY = Math.atan2(-x, 2.6 - z);
      const tex = makeMessageCardTexture(msg);
      return { id: msg.id, x, y, z, rotY, phase: i * 0.9, tex };
    });
  }, [displayed]);

  useEffect(() => {
    return () => {
      cardData.forEach((cd) => cd.tex.dispose());
    };
  }, [cardData]);

  const particlesGeo = useMemo(() => {
    const count = 48;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 12;
      pos[i * 3 + 1] = 0.8 + Math.random() * 4.8;
      pos[i * 3 + 2] = -3 + Math.random() * 11;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  useFrame(({ clock }) => {
    if (!active) return;
    const t = clock.elapsedTime;
    if (floatingGroupRef.current) {
      floatingGroupRef.current.children.forEach((child, i) => {
        const base = cardData[i];
        if (!base) return;
        child.position.y = base.y + Math.sin(t * 0.75 + base.phase) * 0.14;
      });
    }
    if (particlesRef.current) {
      particlesRef.current.rotation.y = t * 0.025;
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Cream marble floor & deep velvet inlay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 1.8]}>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial color="#f0e3cc" roughness={0.28} metalness={0.1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 2.6]}>
        <circleGeometry args={[3.4, 48]} />
        <meshStandardMaterial color="#421220" roughness={0.82} />
      </mesh>

      {/* Burgundy room shell */}
      <mesh position={[0, 3.4, 8.6]}>
        <boxGeometry args={[16, 6.8, 0.35]} />
        <meshStandardMaterial color="#2b0813" roughness={0.82} />
      </mesh>
      <mesh position={[-7.8, 3.4, 1.8]}>
        <boxGeometry args={[0.35, 6.8, 16]} />
        <meshStandardMaterial color="#260710" roughness={0.82} />
      </mesh>
      <mesh position={[7.8, 3.4, 1.8]}>
        <boxGeometry args={[0.35, 6.8, 16]} />
        <meshStandardMaterial color="#260710" roughness={0.82} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 6.8, 1.8]}>
        <planeGeometry args={[16, 16]} />
        <meshStandardMaterial color="#18040a" roughness={0.94} />
      </mesh>

      {/* Central Interactive Archive Table */}
      <group
        position={[0, 0, 2.6]}
        onClick={(e) => {
          e.stopPropagation();
          onOpenArchive();
        }}
      >
        <mesh position={[0, 0.45, 0]}>
          <cylinderGeometry args={[0.42, 0.62, 0.9, 16]} />
          <meshStandardMaterial color="#3a1e11" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.95, 0]}>
          <cylinderGeometry args={[1.5, 1.5, 0.14, 28]} />
          <meshStandardMaterial color="#4b2716" roughness={0.42} />
        </mesh>
        <mesh position={[0, 1.03, 0]}>
          <torusGeometry args={[1.48, 0.04, 8, 36]} />
          <meshStandardMaterial color="#d4af37" roughness={0.24} metalness={0.9} />
        </mesh>
        <mesh position={[0, 1.11, 0]} rotation={[-0.12, 0, 0]}>
          <boxGeometry args={[0.88, 0.07, 0.62]} />
          <meshStandardMaterial
            color="#f5e6c8"
            emissive="#ffcf78"
            emissiveIntensity={0.45}
            roughness={0.5}
          />
        </mesh>
      </group>

      {/* Living Floating Messages World! */}
      <group ref={floatingGroupRef}>
        {cardData.map((cd) => (
          <mesh
            key={cd.id}
            position={[cd.x, cd.y, cd.z]}
            rotation={[0, cd.rotY, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onOpenArchive();
            }}
          >
            <planeGeometry args={[1.95, 0.92]} />
            <meshBasicMaterial map={cd.tex} side={THREE.DoubleSide} />
          </mesh>
        ))}
      </group>

      <points ref={particlesRef} geometry={particlesGeo}>
        <pointsMaterial
          color="#f7df9d"
          size={0.07}
          transparent
          opacity={0.55}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      <pointLight position={[0, 4.8, 2.6]} color="#ffe0a6" intensity={3.2} distance={22} decay={1.4} />
    </group>
  );
};
