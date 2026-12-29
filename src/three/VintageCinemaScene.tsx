import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface CinemaSceneProps {
  active: boolean;
  videoUrl: string | null;
  aspectRatio: number;
  replayMovieNonce: number;
  onMovieStarted: () => void;
  onMovieProgress: (sec: number) => void;
  onMovieEnded: () => void;
  onMovieError: (msg: string) => void;
  onLightsFactorRef: React.MutableRefObject<number>;
  doorsClosed: boolean;
  moviePlaying: boolean;
  fadeScreenBlack: number;
}

// Grand Historical Vintage Cinema with velvet seats, gold trim, curtains,
// rear projector booth, volumetric dust beam, and REAL VideoTexture on the 3D screen!
export const VintageCinemaScene: React.FC<CinemaSceneProps> = ({
  active,
  videoUrl,
  aspectRatio,
  replayMovieNonce,
  onMovieStarted,
  onMovieProgress,
  onMovieEnded,
  onMovieError,
  onLightsFactorRef,
  doorsClosed,
  moviePlaying,
  fadeScreenBlack,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [videoTex, setVideoTex] = useState<THREE.VideoTexture | null>(null);
  const lastReportRef = useRef(0);
  const dustRef = useRef<THREE.Points>(null);

  const dustGeo = useMemo(() => {
    const count = 90;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const z = -6 + Math.random() * 14;
      const spread = THREE.MathUtils.lerp(0.5, 4.4, (z + 6) / 14);
      pos[i * 3] = (Math.random() - 0.5) * spread * 2;
      pos[i * 3 + 1] = 2.6 + (Math.random() - 0.5) * spread * 0.85;
      pos[i * 3 + 2] = z;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  // Create & cleanly dispose the HTMLVideoElement + VideoTexture
  useEffect(() => {
    if (!active || !videoUrl) {
      setVideoTex(null);
      return;
    }
    const vid = document.createElement('video');
    vid.src = videoUrl;
    vid.playsInline = true;
    vid.preload = 'auto';
    vid.loop = false;
    vid.crossOrigin = 'anonymous';
    videoRef.current = vid;

    const tex = new THREE.VideoTexture(vid);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.magFilter = THREE.LinearFilter;
    setVideoTex(tex);

    const onEnd = () => {
      vid.pause();
      onMovieEnded();
    };
    const onErr = () => {
      onMovieError('Could not play the uploaded cinema video. Check format (MP4/WebM) and URL.');
    };
    const onTime = () => {
      if (vid.currentTime - lastReportRef.current >= 3) {
        lastReportRef.current = vid.currentTime;
        onMovieProgress(vid.currentTime);
      }
    };
    vid.addEventListener('ended', onEnd);
    vid.addEventListener('error', onErr);
    vid.addEventListener('timeupdate', onTime);

    return () => {
      vid.removeEventListener('ended', onEnd);
      vid.removeEventListener('error', onErr);
      vid.removeEventListener('timeupdate', onTime);
      vid.pause();
      vid.src = '';
      tex.dispose();
      videoRef.current = null;
    };
  }, [active, videoUrl, onMovieEnded, onMovieError, onMovieProgress]);

  // Start/replay movie cleanly (prevents multiple playback instances)
  useEffect(() => {
    const vid = videoRef.current;
    if (!active || !vid) return;
    if (moviePlaying) {
      lastReportRef.current = 0;
      vid.currentTime = 0;
      void vid
        .play()
        .then(() => onMovieStarted())
        .catch(() => {
          // If unmuted autoplay blocked, retry muted briefly so visual plays smoothly
          vid.muted = true;
          void vid
            .play()
            .then(() => onMovieStarted())
            .catch(() => onMovieError('Playback blocked by browser. Tap Play to start the film.'));
        });
    } else {
      vid.pause();
    }
  }, [active, moviePlaying, replayMovieNonce, onMovieStarted, onMovieError]);

  useFrame(({ clock }) => {
    if (!active) return;
    if (dustRef.current) {
      dustRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.12) * 0.04;
    }
  });

  if (!active) return null;

  const clampedAspect = THREE.MathUtils.clamp(aspectRatio || 1.778, 1.0, 2.39);
  const screenW = 9.4;
  const screenH = screenW / clampedAspect;
  const houseLight = Math.max(0.08, onLightsFactorRef.current);

  const seatRows = [-2.2, 0.2, 2.6, 5.0];
  const seatXs = [-4.2, -2.9, -1.6, -0.58, 0.58, 1.6, 2.9, 4.2];

  return (
    <group>
      {/* Enormous theater hall shell */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 2.0]}>
        <planeGeometry args={[18, 22]} />
        <meshStandardMaterial color="#1f0710" roughness={0.92} />
      </mesh>
      <mesh position={[0, 4.6, 10.6]}>
        <boxGeometry args={[18, 9.2, 0.4]} />
        <meshStandardMaterial color="#19050c" roughness={0.9} />
      </mesh>
      <mesh position={[-8.8, 4.6, 2.0]}>
        <boxGeometry args={[0.4, 9.2, 22]} />
        <meshStandardMaterial color="#2b0915" roughness={0.86} />
      </mesh>
      <mesh position={[8.8, 4.6, 2.0]}>
        <boxGeometry args={[0.4, 9.2, 22]} />
        <meshStandardMaterial color="#2b0915" roughness={0.86} />
      </mesh>
      <mesh position={[0, 4.6, -8.2]}>
        <boxGeometry args={[18, 9.2, 0.4]} />
        <meshStandardMaterial color="#220711" roughness={0.88} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 9.2, 2.0]}>
        <planeGeometry args={[18, 22]} />
        <meshStandardMaterial color="#140409" roughness={0.95} />
      </mesh>

      {/* Entrance doors behind the seats */}
      <mesh position={[doorsClosed ? -0.9 : -2.1, 2.0, -7.85]}>
        <boxGeometry args={[1.8, 4.0, 0.18]} />
        <meshStandardMaterial color="#3c0c1b" roughness={0.55} />
      </mesh>
      <mesh position={[doorsClosed ? 0.9 : 2.1, 2.0, -7.85]}>
        <boxGeometry args={[1.8, 4.0, 0.18]} />
        <meshStandardMaterial color="#3c0c1b" roughness={0.55} />
      </mesh>

      {/* Grand ornate cinema stage + screen frame */}
      <mesh position={[0, 0.42, 9.6]}>
        <boxGeometry args={[12.5, 0.84, 2.0]} />
        <meshStandardMaterial color="#340a18" roughness={0.78} />
      </mesh>
      <mesh position={[0, 4.1, 10.22]}>
        <boxGeometry args={[screenW + 0.7, screenH + 0.7, 0.22]} />
        <meshStandardMaterial color="#c9a230" roughness={0.25} metalness={0.88} />
      </mesh>
      {/* Heavy velvet curtains flanking screen */}
      <mesh position={[-(screenW / 2 + 1.45), 4.2, 9.85]}>
        <boxGeometry args={[2.2, 7.6, 0.65]} />
        <meshStandardMaterial color="#4a091d" roughness={0.9} />
      </mesh>
      <mesh position={[screenW / 2 + 1.45, 4.2, 9.85]}>
        <boxGeometry args={[2.2, 7.6, 0.65]} />
        <meshStandardMaterial color="#4a091d" roughness={0.9} />
      </mesh>
      {/* Actual 3D Video Screen Mesh */}
      <mesh position={[0, 4.1, 10.08]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[screenW, screenH]} />
        {videoTex ? (
          <meshBasicMaterial map={videoTex} toneMapped={false} />
        ) : (
          <meshStandardMaterial color="#10060a" roughness={0.8} />
        )}
      </mesh>
      {/* Smooth fade-to-black curtain plane right over the cinema screen */}
      <mesh position={[0, 4.1, 10.06]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[screenW + 0.04, screenH + 0.04]} />
        <meshBasicMaterial color="#000000" transparent opacity={fadeScreenBlack} depthWrite={false} />
      </mesh>

      {/* Burgundy velvet cinema seating rows */}
      {seatRows.map((z, rIdx) => (
        <group key={`row-${z}`}>
          {seatXs.map((x, cIdx) => {
            // Subtle wider aisle clearance
            const isReserved = rIdx === 1 && (cIdx === 3 || cIdx === 4);
            return (
              <group key={`seat-${rIdx}-${cIdx}`} position={[x, 0, z]}>
                {/* Seat cushion */}
                <mesh position={[0, 0.44, 0]}>
                  <boxGeometry args={[0.72, 0.14, 0.68]} />
                  <meshStandardMaterial color={isReserved ? '#6d122f' : '#4a0c1f'} roughness={0.82} />
                </mesh>
                {/* Seat backrest */}
                <mesh position={[0, 0.88, -0.3]}>
                  <boxGeometry args={[0.72, 0.86, 0.14]} />
                  <meshStandardMaterial color={isReserved ? '#751534' : '#4a0c1f'} roughness={0.84} />
                </mesh>
                {/* Gold armrest trim */}
                <mesh position={[-0.38, 0.62, 0]}>
                  <boxGeometry args={[0.07, 0.08, 0.56]} />
                  <meshStandardMaterial color="#b9932e" roughness={0.35} metalness={0.8} />
                </mesh>
              </group>
            );
          })}
        </group>
      ))}

      {/* Rear Vintage Projector + Volumetric Beam + Floating Dust */}
      <group position={[0, 6.2, -7.2]}>
        <mesh>
          <boxGeometry args={[1.1, 0.72, 1.3]} />
          <meshStandardMaterial color="#2b211a" roughness={0.45} metalness={0.65} />
        </mesh>
        <mesh position={[0, 0, 0.76]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.2, 0.14, 0.35, 16]} />
          <meshStandardMaterial color="#d4af37" emissive="#fff0c0" emissiveIntensity={moviePlaying ? 2.2 : 0.25} />
        </mesh>
      </group>
      {moviePlaying && (
        <>
          <mesh position={[0, 5.15, 1.3]} rotation={[Math.PI * 0.5 + 0.12, 0, 0]}>
            <coneGeometry args={[4.8, 17.5, 24, 1, true]} />
            <meshBasicMaterial
              color="#ffe9be"
              transparent
              opacity={0.075}
              side={THREE.DoubleSide}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </mesh>
          <points ref={dustRef} geometry={dustGeo}>
            <pointsMaterial
              color="#fff0c8"
              size={0.08}
              transparent
              opacity={0.55}
              depthWrite={false}
              blending={THREE.AdditiveBlending}
            />
          </points>
        </>
      )}

      {/* Golden wall sconces & house lights */}
      {[-8.4, 8.4].map((x) =>
        [-2.5, 2.5, 7.2].map((z) => (
          <mesh key={`sc-${x}-${z}`} position={[x, 4.1, z]}>
            <sphereGeometry args={[0.16, 10, 8]} />
            <meshStandardMaterial
              color="#ffe2a8"
              emissive="#ffca74"
              emissiveIntensity={houseLight * 2.0}
              toneMapped={false}
            />
          </mesh>
        ))
      )}

      <pointLight
        position={[0, 6.2, 2.0]}
        color="#ffdfa6"
        intensity={houseLight * 4.0}
        distance={28}
        decay={1.4}
      />
      <pointLight
        position={[0, 4.2, 8.2]}
        color="#ffe8c4"
        intensity={moviePlaying ? 2.2 : houseLight * 1.6}
        distance={18}
        decay={1.5}
      />
    </group>
  );
};
