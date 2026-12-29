import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export const FINALE_TIMELINE = {
  WALK_END: 5.5,
  HUG_START: 7.0,
  SUNSET_END: 18.8,
  SHOOTING_STAR_START: 19.6,
  SHOOTING_STAR_END: 23.2,
  PULLBACK_START: 18.8,
  PULLBACK_END: 28.0,
  FADE_BLACK_START: 26.2,
  FADE_BLACK_END: 29.5,
  QUOTE_IN: 28.6,
  // Text AND music begin their sumptuous 5.2s fade-out at the EXACT same moment (33.0 -> 38.2s)
  QUOTE_OUT: 33.0,
  FADE_OUT_MS: 5200,
  END: 38.2,
  // Replay appears gently ONLY after both text & music have completely faded to stillness
  REPLAY_IN: 39.2,
};

const SKY_VERT = /* glsl */ `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = /* glsl */ `
  uniform float uNight;
  uniform vec3 uSunDir;
  varying vec3 vWorldDir;

  void main() {
    float h = clamp(vWorldDir.y, 0.0, 1.0);

    vec3 sunsetHorizon = vec3(0.95, 0.56, 0.36);
    vec3 sunsetMid     = vec3(0.55, 0.27, 0.39);
    vec3 sunsetZenith  = vec3(0.14, 0.14, 0.30);

    vec3 duskHorizon   = vec3(0.32, 0.18, 0.32);
    vec3 duskMid       = vec3(0.10, 0.12, 0.26);
    vec3 duskZenith    = vec3(0.04, 0.06, 0.16);

    vec3 nightHorizon  = vec3(0.07, 0.10, 0.22);
    vec3 nightMid      = vec3(0.03, 0.04, 0.12);
    vec3 nightZenith   = vec3(0.012, 0.018, 0.06);

    float t1 = smoothstep(0.0, 0.55, uNight);
    float t2 = smoothstep(0.45, 1.0, uNight);

    vec3 horizon = mix(mix(sunsetHorizon, duskHorizon, t1), nightHorizon, t2);
    vec3 mid     = mix(mix(sunsetMid, duskMid, t1), nightMid, t2);
    vec3 zenith  = mix(mix(sunsetZenith, duskZenith, t1), nightZenith, t2);

    vec3 col = mix(horizon, mid, smoothstep(0.0, 0.28, h));
    col = mix(col, zenith, smoothstep(0.22, 0.85, h));

    float sunDot = max(dot(normalize(vWorldDir), normalize(uSunDir)), 0.0);
    float sunVisibility = 1.0 - smoothstep(0.25, 0.68, uNight);
    vec3 sunGlow = vec3(1.0, 0.78, 0.48) * pow(sunDot, 16.0) * 0.55 * sunVisibility;
    vec3 sunDisc = vec3(1.0, 0.94, 0.78) * smoothstep(0.997, 0.9992, sunDot) * 1.45 * sunVisibility;

    gl_FragColor = vec4(col + sunGlow + sunDisc, 1.0);
  }
`;

const METEOR_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const METEOR_FRAG = /* glsl */ `
  uniform float uOpacity;
  varying vec2 vUv;
  void main() {
    float across = 1.0 - abs(vUv.y - 0.5) * 2.0;
    float core = pow(max(across, 0.0), 3.4);
    float along = pow(max(1.0 - vUv.x, 0.0), 2.1);
    float alpha = core * along * uOpacity;
    vec3 col = mix(vec3(0.75, 0.86, 1.0), vec3(1.0, 0.98, 0.9), pow(max(1.0 - vUv.x, 0.0), 1.4));
    gl_FragColor = vec4(col, alpha);
  }
`;

// Crisp circular soft-glow star sprite texture (never harsh squares!)
function createStarSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.2, 'rgba(255,252,240,0.95)');
  grad.addColorStop(0.45, 'rgba(215,230,255,0.42)');
  grad.addColorStop(1.0, 'rgba(180,210,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

interface SunsetFinaleSceneProps {
  active: boolean;
  elapsedRef: React.MutableRefObject<number>;
}

export const SunsetFinaleScene: React.FC<SunsetFinaleSceneProps> = ({ active, elapsedRef }) => {
  const starsMatRef = useRef<THREE.PointsMaterial>(null);
  const heroStarsMatRef = useRef<THREE.PointsMaterial>(null);
  const constellationStarMatRef = useRef<THREE.PointsMaterial>(null);
  const constellationLineMatRef = useRef<THREE.LineBasicMaterial>(null);
  const sunLightRef = useRef<THREE.DirectionalLight>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight>(null);
  const rimLightRef = useRef<THREE.PointLight>(null);
  const meteorGroupRef = useRef<THREE.Group>(null);
  const meteorHeadRef = useRef<THREE.MeshBasicMaterial>(null);
  const meteorHaloRef = useRef<THREE.MeshBasicMaterial>(null);

  const starTexture = useMemo(() => createStarSprite(), []);
  useEffect(() => () => starTexture.dispose(), [starTexture]);

  const meteorUniforms = useMemo(() => ({ uOpacity: { value: 0 } }), []);
  const skyUniforms = useMemo(
    () => ({
      uNight: { value: 0 },
      uSunDir: { value: new THREE.Vector3(0, 0.14, 1).normalize() },
    }),
    []
  );

  // Layer 1: Rich crisp starfield STRICTLY high in the sky above the mountain horizon (zero ground dots!)
  const starsGeo = useMemo(() => {
    const count = 620;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Spread predominantly across the forward-facing sky dome (-Z to +Z, concentrated ahead)
      const az = (Math.random() - 0.5) * Math.PI * 1.45;
      // Elevation strictly well above the mountain ridge (y always >= 11m!)
      const elev = 0.22 + Math.random() * 0.92;
      const r = 68 + Math.random() * 14;
      pos[i * 3] = Math.sin(az) * Math.cos(elev) * r;
      pos[i * 3 + 1] = Math.sin(elev) * r + 2.5;
      pos[i * 3 + 2] = Math.cos(az) * Math.cos(elev) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  // Layer 2: Brighter sparkling hero stars for luminous, breathtaking night sky
  const heroStarsGeo = useMemo(() => {
    const count = 95;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const az = (Math.random() - 0.5) * Math.PI * 1.2;
      const elev = 0.24 + Math.random() * 0.72;
      const r = 62 + Math.random() * 10;
      pos[i * 3] = Math.sin(az) * Math.cos(elev) * r;
      pos[i * 3 + 1] = Math.sin(elev) * r + 3.0;
      pos[i * 3 + 2] = Math.cos(az) * Math.cos(elev) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);

  // Named Stars Constellation: a subtle, delicate "M" overhead right above the ridge
  const constellationObj = useMemo(() => {
    const pts = [
      new THREE.Vector3(-8.5, 22.8, 56),
      new THREE.Vector3(-5.8, 29.2, 56),
      new THREE.Vector3(0.0, 25.0, 56),
      new THREE.Vector3(5.8, 29.2, 56),
      new THREE.Vector3(8.5, 22.8, 56),
    ];
    const starGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({
      color: '#fae4a8',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
    });
    const line = new THREE.Line(lineGeo, lineMat);
    return { starGeo, line, lineMat };
  }, []);

  // Clean serene silhouetted mountain ridges (ZERO distracting dots on the hills or ground!)
  const ridges = useMemo(
    () => [
      { z: 32, y: -2.4, sx: 68, sy: 6.2, col: '#22162a' },
      { z: 48, y: -1.8, sx: 84, sy: 9.5, col: '#191326' },
      { z: 66, y: -1.2, sx: 110, sy: 12.6, col: '#111022' },
    ],
    []
  );

  useFrame(({ scene, clock }) => {
    if (!active) return;
    const t = elapsedRef.current;
    const sysT = clock.elapsedTime;

    const nightT = THREE.MathUtils.clamp((t - 5.5) / (FINALE_TIMELINE.SUNSET_END - 5.5), 0, 1);
    const easedNight = nightT * nightT * (3 - 2 * nightT);

    skyUniforms.uNight.value = easedNight;
    const sunElev = THREE.MathUtils.lerp(0.145, -0.14, easedNight);
    skyUniforms.uSunDir.value.set(0.08, sunElev, 1).normalize();

    if (scene.fog instanceof THREE.Fog) {
      const fogCol = new THREE.Color('#7a434a').lerp(new THREE.Color('#0c1226'), easedNight);
      scene.fog.color.copy(fogCol);
    }

    if (sunLightRef.current) {
      const c1 = new THREE.Color('#ffbe82');
      const c2 = new THREE.Color('#8ea8d9');
      sunLightRef.current.color.copy(c1).lerp(c2, easedNight);
      sunLightRef.current.intensity = THREE.MathUtils.lerp(1.45, 0.55, easedNight);
      sunLightRef.current.position.set(4, THREE.MathUtils.lerp(5.5, 9.0, easedNight), 14);
    }
    if (hemiLightRef.current) {
      const hTop = new THREE.Color('#f5b088').lerp(new THREE.Color('#304270'), easedNight);
      const hBot = new THREE.Color('#3b2028').lerp(new THREE.Color('#0e1222'), easedNight);
      hemiLightRef.current.color.copy(hTop);
      hemiLightRef.current.groundColor.copy(hBot);
      hemiLightRef.current.intensity = THREE.MathUtils.lerp(0.72, 0.36, easedNight);
    }
    if (rimLightRef.current) {
      rimLightRef.current.intensity = THREE.MathUtils.lerp(0.85, 1.35, easedNight);
    }

    // Bright, crisp stars emerging naturally overhead as sunset gives way to night
    const starFade = THREE.MathUtils.smoothstep(nightT, 0.2, 0.85);
    if (starsMatRef.current) {
      starsMatRef.current.opacity = starFade * 0.96;
    }
    if (heroStarsMatRef.current) {
      const twinkle = 0.88 + Math.sin(sysT * 2.4) * 0.12;
      heroStarsMatRef.current.opacity = starFade * twinkle;
    }
    // Delicate "M" constellation shimmers softly right before the shooting star crosses
    const mFade = THREE.MathUtils.smoothstep(nightT, 0.55, 1.0);
    const mPulse = 0.86 + Math.sin(sysT * 1.65) * 0.14;
    if (constellationStarMatRef.current) {
      constellationStarMatRef.current.opacity = mFade * mPulse;
    }
    constellationObj.lineMat.opacity = mFade * 0.28 * mPulse;

    // Single cinematic shooting star with smooth luminous tapered tail
    if (meteorGroupRef.current && meteorHeadRef.current && meteorHaloRef.current) {
      const sStart = FINALE_TIMELINE.SHOOTING_STAR_START;
      const sEnd = FINALE_TIMELINE.SHOOTING_STAR_END;
      if (t >= sStart && t <= sEnd) {
        const p = (t - sStart) / (sEnd - sStart);
        const fade = Math.sin(Math.pow(p, 0.8) * Math.PI);
        meteorGroupRef.current.visible = true;
        meteorGroupRef.current.position.set(
          THREE.MathUtils.lerp(18, -17, p),
          THREE.MathUtils.lerp(14.5, 8.2, p),
          34
        );
        meteorHeadRef.current.opacity = fade * 1.0;
        meteorHaloRef.current.opacity = fade * 0.52;
        meteorUniforms.uOpacity.value = fade * 0.95;
      } else {
        meteorGroupRef.current.visible = false;
        meteorUniforms.uOpacity.value = 0;
      }
    }
  });

  if (!active) return null;

  return (
    <group>
      {/* Dynamic GLSL Sunset-to-Starry-Night Sky Dome (fog disabled for crystal clarity) */}
      <mesh scale={[96, 96, 96]}>
        <sphereGeometry args={[1, 32, 24]} />
        <shaderMaterial
          side={THREE.BackSide}
          depthWrite={false}
          fog={false}
          uniforms={skyUniforms}
          vertexShader={SKY_VERT}
          fragmentShader={SKY_FRAG}
        />
      </mesh>

      {/* Layer 1: Bright crisp sky stars (soft circular sprite, zero fog dimming, strictly overhead!) */}
      <points geometry={starsGeo}>
        <pointsMaterial
          ref={starsMatRef}
          map={starTexture}
          color="#edf3ff"
          size={1.05}
          sizeAttenuation
          transparent
          opacity={0}
          depthWrite={false}
          fog={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Layer 2: Sparkling brighter hero stars */}
      <points geometry={heroStarsGeo}>
        <pointsMaterial
          ref={heroStarsMatRef}
          map={starTexture}
          color="#fff7e2"
          size={1.9}
          sizeAttenuation
          transparent
          opacity={0}
          depthWrite={false}
          fog={false}
          blending={THREE.AdditiveBlending}
        />
      </points>

      {/* Delicate "M" Constellation shimmering softly overhead */}
      <group>
        <points geometry={constellationObj.starGeo}>
          <pointsMaterial
            ref={constellationStarMatRef}
            map={starTexture}
            color="#fff2c2"
            size={2.85}
            sizeAttenuation
            transparent
            opacity={0}
            depthWrite={false}
            fog={false}
            blending={THREE.AdditiveBlending}
          />
        </points>
        <primitive object={constellationObj.line} />
      </group>

      {/* Single cinematic shooting star with luminous core, halo & GLSL fading streak */}
      <group ref={meteorGroupRef} visible={false} rotation={[0, 0, 0.18]}>
        <mesh>
          <sphereGeometry args={[0.12, 12, 10]} />
          <meshBasicMaterial ref={meteorHeadRef} color="#fffcf2" transparent opacity={0} fog={false} />
        </mesh>
        <mesh>
          <sphereGeometry args={[0.38, 12, 10]} />
          <meshBasicMaterial
            ref={meteorHaloRef}
            color="#ffe8b8"
            transparent
            opacity={0}
            depthWrite={false}
            fog={false}
            blending={THREE.AdditiveBlending}
          />
        </mesh>
        <mesh position={[3.8, 0, 0]}>
          <planeGeometry args={[7.8, 0.48]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            fog={false}
            blending={THREE.AdditiveBlending}
            side={THREE.DoubleSide}
            uniforms={meteorUniforms}
            vertexShader={METEOR_VERT}
            fragmentShader={METEOR_FRAG}
          />
        </mesh>
      </group>

      {/* Natural sunset -> moonlight directional & hemisphere illumination */}
      <hemisphereLight ref={hemiLightRef} args={['#f5b088', '#3b2028', 0.72]} />
      <directionalLight
        ref={sunLightRef}
        position={[4, 5.5, 14]}
        intensity={1.45}
        color="#ffbe82"
      />
      <pointLight
        ref={rimLightRef}
        position={[0, 2.6, -1.2]}
        color="#ffd9b3"
        intensity={0.85}
        distance={10}
        decay={2}
      />

      {/* Scenic stone cliffside overlook promenade */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -2.5]} receiveShadow>
        <planeGeometry args={[26, 15]} />
        <meshStandardMaterial color="#342830" roughness={0.78} metalness={0.08} />
      </mesh>
      <mesh position={[0, 0.02, 4.85]}>
        <boxGeometry args={[26, 0.05, 0.45]} />
        <meshStandardMaterial color="#58464c" roughness={0.72} />
      </mesh>
      {/* Low solid stone cliff parapet wall topped with warm antique brass */}
      <mesh position={[0, 0.42, 4.9]} receiveShadow>
        <boxGeometry args={[26, 0.84, 0.22]} />
        <meshStandardMaterial color="#2a2026" roughness={0.86} />
      </mesh>
      <mesh position={[0, 0.88, 4.9]}>
        <boxGeometry args={[26, 0.08, 0.28]} />
        <meshStandardMaterial color="#9e8249" roughness={0.42} metalness={0.65} />
      </mesh>

      {/* Subtle warm cliffside lantern sconces flanking the couple */}
      {[-4.2, 4.2].map((x) => (
        <group key={x} position={[x, 1.02, 4.9]}>
          <mesh>
            <cylinderGeometry args={[0.07, 0.09, 0.22, 8]} />
            <meshStandardMaterial color="#8f723b" roughness={0.4} metalness={0.7} />
          </mesh>
          <mesh position={[0, 0.15, 0]}>
            <sphereGeometry args={[0.065, 10, 8]} />
            <meshStandardMaterial
              color="#ffe5b4"
              emissive="#ffba66"
              emissiveIntensity={1.2}
            />
          </mesh>
          <pointLight color="#ffc680" intensity={0.7} distance={5} decay={2} />
        </group>
      ))}

      {/* Clean calm valley floor far beneath the overlook */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.6, 38]}>
        <planeGeometry args={[160, 90]} />
        <meshStandardMaterial color="#0f0e1c" roughness={0.95} />
      </mesh>

      {/* Clean silhouetted mountain ridges against the starry night horizon */}
      {ridges.map((r, i) => (
        <mesh key={i} position={[0, r.y, r.z]} scale={[r.sx, r.sy, 8]}>
          <coneGeometry args={[1, 1, 5]} />
          <meshBasicMaterial color={r.col} />
        </mesh>
      ))}
    </group>
  );
};
