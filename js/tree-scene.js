// SPDX-License-Identifier: MPL-2.0
// Three.js 3D dot-matrix ring -> botanical particle fir tree -> stardust nebula engine.

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

export const MODES = {
  RING: 'ring',
  TREE: 'tree',
  NEBULA: 'nebula',
};

export const THEMES = {
  HOLIDAY: 'holiday', // Emerald Fir + Golden Spiral Ribbon + Aurora
  ROSE: 'rose',       // Champagne Rose-Pearl Shimmer Fir
  MONO: 'mono',       // Frost Silver-Ice Fir + Glacial Light Ribbon
};

const THEME_ORDER = [THEMES.HOLIDAY, THEMES.ROSE, THEMES.MONO];


const TAU = Math.PI * 2;
const GOLDEN_ANGLE = 2.399963229728653;

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Sample point along the continuous spiral ribbon hugging just outside the fir boughs. */
function sampleSpiralPoint(u, target) {
  // u in [-0.16 .. 1.0]: negative u sweeps gracefully out onto the glowing floor rings
  const baseY = -3.14;
  const height = 6.68;
  const turns = 5.4;
  if (u < 0) {
    const t = -u / 0.16; // 0 at tree skirt -> 1 on outer floor ring
    const angle = u * TAU * turns;
    const r = 2.94 + t * 1.65;
    const y = baseY - 0.05 + Math.sin(t * Math.PI) * 0.03;
    return target.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
  }
  const angle = u * TAU * turns;
  const taper = Math.pow(1.0 - u, 0.94);
  const wave = 1.0 + 0.03 * Math.sin(u * Math.PI * 11.0);
  const r = (2.94 * taper + 0.07) * wave;
  const y = baseY + u * height;
  return target.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
}

/** Procedural soft radial glow texture. */
function makeGlowTexture(size = 128) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  grad.addColorStop(0.18, 'rgba(255,250,242,0.82)');
  grad.addColorStop(0.45, 'rgba(255,235,205,0.22)');
  grad.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Crisp 4-point cross-diffraction starlight lens flare texture for the star topper. */
function makeStarFlareTexture(size = 256) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const half = size / 2;

  const core = ctx.createRadialGradient(half, half, 0, half, half, half * 0.58);
  core.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  core.addColorStop(0.14, 'rgba(255,252,244,0.85)');
  core.addColorStop(0.36, 'rgba(255,244,220,0.22)');
  core.addColorStop(1.0, 'rgba(0,0,0,0.0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, size, size);

  const drawRay = (angle, length, width, alpha) => {
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(angle);
    const g = ctx.createLinearGradient(-length, 0, length, 0);
    g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.36, `rgba(255,252,245,${alpha * 0.38})`);
    g.addColorStop(0.5, `rgba(255,255,255,${alpha})`);
    g.addColorStop(0.64, `rgba(255,252,245,${alpha * 0.38})`);
    g.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, length, width, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  };

  drawRay(0, half * 0.96, size * 0.011, 0.96);
  drawRay(Math.PI / 2, half * 0.96, size * 0.011, 0.96);
  drawRay(Math.PI / 4, half * 0.48, size * 0.008, 0.44);
  drawRay(-Math.PI / 4, half * 0.48, size * 0.008, 0.44);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural reflection env map for the faceted 5-point crystalline star topper. */
function buildEnvironmentTexture(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x0a0d14);

  const panels = [
    { pos: [6, 7, 5], scale: [6, 4, 1], color: 0xfff3dd, intensity: 3.6 },
    { pos: [-7, 4, 4], scale: [5, 6, 1], color: 0xd8ecff, intensity: 3.0 },
    { pos: [0, 9, -4], scale: [8, 3, 1], color: 0xffe4b8, intensity: 3.2 },
    { pos: [0, -7, 3], scale: [10, 10, 1], color: 0x1d2432, intensity: 1.0 },
  ];

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  for (const p of panels) {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(p.color).multiplyScalar(p.intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.position.set(...p.pos);
    mesh.scale.set(...p.scale);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
  }

  const rt = pmrem.fromScene(envScene, 0.04);
  planeGeo.dispose();
  pmrem.dispose();
  return rt.texture;
}


/* =========================== SHADERS =========================== */

// LAYER 1: Depth-buffered botanical pine needles + official OpenZilo ring dots (NormalBlending, zero whiteout!)
const NEEDLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uTreeWeight;
  uniform float uNebulaWeight;
  uniform vec3 uThemeWeights; // x = emerald, y = rose, z = frost
  uniform float uPixelRatio;
  uniform float uVoice;
  uniform float uWavePhase;
  uniform float uWaveAmp;

  attribute vec3 aTreePos;
  attribute vec3 aNebulaPos;
  attribute float aSize;
  attribute float aSeed;
  attribute float aIsRing; // 1.0 = official OpenZilo ring dot, 0.0 = extra fir needle
  attribute vec3 aMeta;    // x = frost (0 trunk..1 outer tip), y = toneRand, z = shade (0 underside..1 upper)

  varying vec3 vColor;
  varying float vAlpha;

  vec3 getNeedlePalette(float frost, float tone, float shade, vec3 w) {
    // Colors calibrated in linear space for Three.js ACESFilmic + sRGB OutputPass
    // 1. EMERALD FIR (Screenshot 3): rich deep pine spruce -> vibrant fir green -> crisp snow-frosted tips
    vec3 emTrunk = vec3(0.003, 0.022, 0.014);
    vec3 emDeep  = vec3(0.006, 0.068, 0.038);
    vec3 emMid   = vec3(0.018, 0.175, 0.100);
    vec3 emMint  = vec3(0.065, 0.360, 0.235);
    vec3 emFrost = vec3(0.620, 0.860, 0.800);
    vec3 emCol = mix(emTrunk, emDeep, smoothstep(0.04, 0.32, frost));
    emCol = mix(emCol, emMid, smoothstep(0.30, 0.68, frost));
    emCol = mix(emCol, emMint, smoothstep(0.64, 0.88, frost));
    emCol = mix(emCol, emFrost, smoothstep(0.84, 1.0, frost) * (0.35 + 0.65 * tone));
    emCol *= (0.42 + 0.72 * shade);

    // 2. CHAMPAGNE ROSE-PEARL SHIMMER FIR (Screenshots 1 & 2): deep smoky plum shadow -> velvety blush -> luminous pearl
    vec3 rsTrunk = vec3(0.035, 0.010, 0.020);
    vec3 rsDeep  = vec3(0.120, 0.036, 0.064);
    vec3 rsMid   = vec3(0.380, 0.155, 0.240);
    vec3 rsPink  = vec3(0.700, 0.420, 0.530);
    vec3 rsFrost = vec3(0.960, 0.840, 0.890);
    vec3 rsCol = mix(rsTrunk, rsDeep, smoothstep(0.04, 0.30, frost));
    rsCol = mix(rsCol, rsMid, smoothstep(0.26, 0.64, frost));
    rsCol = mix(rsCol, rsPink, smoothstep(0.58, 0.84, frost));
    rsCol = mix(rsCol, rsFrost, smoothstep(0.78, 1.0, frost) * (0.45 + 0.55 * tone));
    rsCol *= (0.38 + 0.76 * shade);

    // 3. FROST SILVER-ICE FIR (Screenshot 4): deep polar midnight -> cool arctic steel -> glacial crystal tips
    vec3 frTrunk = vec3(0.006, 0.012, 0.028);
    vec3 frDeep  = vec3(0.018, 0.038, 0.082);
    vec3 frMid   = vec3(0.075, 0.145, 0.260);
    vec3 frIce   = vec3(0.280, 0.440, 0.650);
    vec3 frFrost = vec3(0.780, 0.890, 0.990);
    vec3 frCol = mix(frTrunk, frDeep, smoothstep(0.04, 0.32, frost));
    frCol = mix(frCol, frMid, smoothstep(0.30, 0.68, frost));
    frCol = mix(frCol, frIce, smoothstep(0.64, 0.88, frost));
    frCol = mix(frCol, frFrost, smoothstep(0.82, 1.0, frost) * (0.42 + 0.58 * tone));
    frCol *= (0.40 + 0.74 * shade);

    return emCol * w.x + rsCol * w.y + frCol * w.z;
  }

  void main() {
    float treeOrNeb = clamp(uTreeWeight + uNebulaWeight, 0.0, 1.0);
    float ringWeight = max(0.0, 1.0 - treeOrNeb);

    if (aIsRing < 0.5 && treeOrNeb < 0.005) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = vec3(0.0);
      return;
    }

    vec3 pos = position * ringWeight + aTreePos * uTreeWeight + aNebulaPos * uNebulaWeight;

    // Swirling vortex during Ring <-> Tree <-> Nebula morphs
    float morphEnergy = sin(clamp(uTreeWeight, 0.0, 1.0) * 3.1415926) * (1.0 - uNebulaWeight)
                      + sin(clamp(uNebulaWeight, 0.0, 1.0) * 3.1415926);
    float swirlDir = mod(aSeed * 19.0, 2.0) > 1.0 ? 1.0 : -1.0;
    float swirlAngle = morphEnergy * (1.55 + aSeed * 1.35) * swirlDir;
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    pos.y += morphEnergy * sin(aSeed * 25.0 + uTime * 2.2) * 0.42;

    float frost = aMeta.x;
    float breeze = sin(uTime * 1.15 + aSeed * 6.28318 + pos.y * 0.8);
    pos.y += breeze * (0.012 * ringWeight + (0.010 + 0.018 * frost) * uTreeWeight + 0.14 * uNebulaWeight);
    pos.x += cos(uTime * 0.82 + aSeed * 12.0) * (0.010 * frost * uTreeWeight + 0.12 * uNebulaWeight);

    // Acoustic & side-button pulse wave
    float hNorm = clamp((pos.y + 3.25) / 6.85, 0.0, 1.0);
    float waveBand = exp(-pow((hNorm - uWavePhase) * 6.5, 2.0)) * uWaveAmp;
    float voiceRipple = uVoice * (0.52 + 0.48 * sin(hNorm * 14.0 - uTime * 11.0 + aSeed * 6.0));
    vec2 radialDir = length(pos.xz) > 0.001 ? normalize(pos.xz) : vec2(1.0, 0.0);
    pos.xz += radialDir * (waveBand * 0.20 + voiceRipple * 0.22) * (uTreeWeight + uNebulaWeight * 0.55);
    pos.y += (waveBand * 0.06 + voiceRipple * 0.09) * uTreeWeight;

    // Soft volumetric 3D directional illumination across the fir silhouette
    vec3 viewPos = (modelViewMatrix * vec4(pos, 1.0)).xyz;
    vec3 approxNorm = normalize(vec3(pos.x, 0.35 + aMeta.z * 0.55, pos.z) + vec3(0.0001));
    vec3 viewNorm = normalize(normalMatrix * approxNorm);
    float keyLight = clamp(dot(viewNorm, normalize(vec3(0.32, 0.65, 0.68))) * 0.5 + 0.5, 0.0, 1.0);
    float rimLight = pow(1.0 - abs(dot(viewNorm, normalize(-viewPos))), 2.2);
    float shade = clamp(aMeta.z * 0.48 + keyLight * 0.44 + rimLight * 0.28, 0.15, 1.18);

    vec3 needleCol = getNeedlePalette(frost, aMeta.y, shade, uThemeWeights);
    vec3 ringCol = vec3(0.95, 0.95, 0.97);
    vec3 col = mix(needleCol, ringCol, ringWeight * 0.98);

    // Subtle shimmer on frosted needle tips & wave/voice highlights
    float twinkle = 0.88 + 0.12 * sin(uTime * (1.8 + aSeed * 1.9) + aSeed * 49.0);
    float frostGlow = smoothstep(0.84, 1.0, frost) * 0.22;
    float boost = 1.0 + frostGlow + waveBand * 1.05 + voiceRipple * 0.78;
    // Keep normal pine needles cleanly below bloom threshold (0.86) so tree retains rich color & 3D shading
    vColor = col * twinkle * boost * mix(1.0, 0.86, ringWeight);

    float activeAlpha = mix(0.96, 0.34, uNebulaWeight);
    vAlpha = aIsRing > 0.5
      ? mix(activeAlpha, 0.92, ringWeight)
      : activeAlpha * smoothstep(0.04, 0.62, treeOrNeb);

    gl_Position = projectionMatrix * vec4(viewPos, 1.0);

    float baseScale = aSize * (1.0 + waveBand * 0.32 + voiceRipple * 0.22);
    if (aIsRing > 0.5) {
      baseScale = mix(baseScale, aSize * 0.82, ringWeight);
    }
    float sizeScale = baseScale * mix(0.80, 0.66, uNebulaWeight);
    gl_PointSize = clamp(sizeScale * uPixelRatio * (24.0 / max(2.2, -viewPos.z)), 1.05, 5.6);
  }
`;

const NEEDLE_FRAG = /* glsl */ `
  uniform float uNebulaWeight;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    // Crisp alpha-cutout circular needle grain in TREE/RING (no dark fringes!) & soft stardust in NEBULA
    if (uNebulaWeight > 0.25) {
      if (d > 0.5 || vAlpha < 0.01) discard;
      float dust = exp(-d * d * 18.0) * smoothstep(0.5, 0.28, d);
      gl_FragColor = vec4(vColor * 1.18, vAlpha * dust);
      return;
    }
    if (d > 0.44 || vAlpha < 0.15) discard;
    float coreLift = 1.0 + 0.12 * smoothstep(0.32, 0.0, d);
    gl_FragColor = vec4(vColor * coreLift, 1.0);
  }
`;

// LAYER 2: Additive luminous sparkles, 4-point diamond star flares, and spiral ribbon stardust
const SPARKLE_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uTreeWeight;
  uniform float uNebulaWeight;
  uniform vec3 uThemeWeights; // x = emerald, y = rose, z = frost
  uniform float uPixelRatio;
  uniform float uVoice;
  uniform float uWavePhase;
  uniform float uWaveAmp;

  attribute vec3 aNebulaPos;
  attribute float aSize;
  attribute float aSeed;
  attribute float aKind; // 0 = spiral stardust, 1 = 4-point bough diamond star flare
  attribute float aTone;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vFlare;
  varying float vTwinkle;

  vec3 getSparkleColor(float kind, float tone, vec3 w) {
    // Emerald: warm champagne gold spiral + gold/mint-diamond sparkles
    vec3 em = kind < 0.5
      ? mix(vec3(1.00, 0.78, 0.36), vec3(1.00, 0.96, 0.82), tone)
      : (tone < 0.62 ? vec3(1.00, 0.86, 0.50) : vec3(0.92, 1.00, 0.97));

    // Rose: luminous pearl-pink & warm diamond-white sparkles (Screenshot 2)
    vec3 rs = kind < 0.5
      ? mix(vec3(1.00, 0.84, 0.90), vec3(1.00, 0.96, 0.94), tone)
      : (tone < 0.55 ? vec3(1.00, 0.98, 0.99) : vec3(1.00, 0.82, 0.89));

    // Frost: glacial white & cyan-silver sparkles (Screenshot 4)
    vec3 fr = kind < 0.5
      ? mix(vec3(0.80, 0.92, 1.00), vec3(1.00, 1.00, 1.00), tone)
      : (tone < 0.58 ? vec3(0.96, 0.99, 1.00) : vec3(0.74, 0.88, 1.00));

    return em * w.x + rs * w.y + fr * w.z;
  }

  void main() {
    float treeOrNeb = clamp(uTreeWeight + uNebulaWeight, 0.0, 1.0);
    if (treeOrNeb < 0.02) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = vec3(0.0);
      vFlare = 0.0;
      vTwinkle = 0.0;
      return;
    }

    float nebRatio = uNebulaWeight / max(0.0001, treeOrNeb);
    vec3 pos = mix(position, aNebulaPos, nebRatio);

    // Morph swirl
    float morphEnergy = sin(clamp(uTreeWeight, 0.0, 1.0) * 3.1415926) * (1.0 - uNebulaWeight)
                      + sin(clamp(uNebulaWeight, 0.0, 1.0) * 3.1415926);
    float swirlAngle = morphEnergy * (1.4 + aSeed * 1.2) * (mod(aSeed * 17.0, 2.0) > 1.0 ? 1.0 : -1.0);
    float cs = cos(swirlAngle);
    float sn = sin(swirlAngle);
    pos.xz = mat2(cs, -sn, sn, cs) * pos.xz;
    pos.y += morphEnergy * sin(aSeed * 25.0 + uTime * 2.2) * 0.35;

    // Gentle drift
    pos.y += sin(uTime * 1.3 + aSeed * 6.28318) * (0.02 + 0.12 * nebRatio);

    float hNorm = clamp((pos.y + 3.25) / 6.85, 0.0, 1.0);
    float waveBand = exp(-pow((hNorm - uWavePhase) * 6.0, 2.0)) * uWaveAmp;
    float voiceRipple = uVoice * (0.55 + 0.45 * sin(hNorm * 14.0 - uTime * 11.0 + aSeed * 6.0));
    vec2 radialDir = length(pos.xz) > 0.001 ? normalize(pos.xz) : vec2(1.0, 0.0);
    pos.xz += radialDir * (waveBand * 0.22 + voiceRipple * 0.24);

    float isFlare = aKind > 0.5 ? 1.0 : 0.0;
    float speed = isFlare > 0.5 ? (2.2 + aSeed * 2.8) : (3.0 + aSeed * 1.5);
    float rawSin = 0.5 + 0.5 * sin(uTime * speed + aSeed * 67.0);
    float twinkle = isFlare > 0.5 ? (0.18 + 0.82 * pow(rawSin, 2.2)) : (0.55 + 0.45 * rawSin);

    float boost = 1.0 + waveBand * 1.5 + voiceRipple * 1.1;
    if (isFlare < 0.5) {
      // Traveling golden/glacial shimmer ascending the spiral ribbon dust
      float travel = 0.5 + 0.5 * sin(hNorm * 16.0 - uTime * 3.6 + aSeed * 2.0);
      boost += travel * 0.78;
    }

    vec3 col = getSparkleColor(aKind, aTone, uThemeWeights);
    // Rose theme gets rich sparkling diamond flares across the boughs (Screenshot 2)
    float themeIntensity = isFlare > 0.5
      ? (1.05 * uThemeWeights.x + 1.48 * uThemeWeights.y + 1.15 * uThemeWeights.z)
      : (1.18 * uThemeWeights.x + 0.42 * uThemeWeights.y + 1.08 * uThemeWeights.z);

    vColor = col * twinkle * boost * themeIntensity;
    vFlare = isFlare;
    vTwinkle = twinkle * boost;
    float vis = smoothstep(0.18, 0.90, treeOrNeb);
    float baseAlpha = isFlare > 0.5 ? 0.88 : (0.68 * uThemeWeights.x + 0.24 * uThemeWeights.y + 0.62 * uThemeWeights.z);
    vAlpha = vis * baseAlpha * (0.45 + 0.55 * twinkle);

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float sz = aSize * (isFlare > 0.5 ? (0.65 + 0.72 * twinkle) : 1.0) * (1.0 + waveBand * 0.45 + voiceRipple * 0.35);
    gl_PointSize = clamp(sz * uPixelRatio * (27.0 / max(2.2, -mv.z)), 1.2, isFlare > 0.5 ? 26.0 : 10.5);
  }
`;

const SPARKLE_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vFlare;
  varying float vTwinkle;

  void main() {
    if (vAlpha <= 0.002) discard;
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float edgeFade = smoothstep(0.5, 0.32, d);

    if (vFlare > 0.5) {
      // Crisp 4-point diffraction cross-star sparkle (Screenshot 2 & 3 diamond twinkle)
      float core = exp(-d * d * 48.0);
      float spikeH = exp(-abs(uv.y) * 30.0) * exp(-abs(uv.x) * 4.5);
      float spikeV = exp(-abs(uv.x) * 30.0) * exp(-abs(uv.y) * 4.5);
      float halo = exp(-d * d * 11.0) * 0.24;
      float shape = (core * 1.15 + (spikeH + spikeV) * 0.78 + halo) * edgeFade;
      vec3 col = vColor + vec3(0.28) * core * min(1.4, vTwinkle);
      gl_FragColor = vec4(col, vAlpha * shape);
    } else {
      float core = exp(-d * d * 24.0);
      float halo = exp(-d * d * 7.0) * 0.36;
      gl_FragColor = vec4(vColor, vAlpha * (core * 0.88 + halo) * edgeFade);
    }
  }
`;

const RIBBON_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const RIBBON_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uReveal;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform float uWavePhase;
  uniform float uWaveAmp;
  uniform float uVoice;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    if (uOpacity <= 0.002) discard;

    float revealMask = smoothstep(uReveal + 0.02, uReveal - 0.14, vUv.x);
    if (revealMask <= 0.002) discard;

    float facing = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.15);

    float pulse1 = pow(0.5 + 0.5 * sin(vUv.x * 22.0 - uTime * 3.2), 2.5);
    float pulse2 = pow(0.5 + 0.5 * sin(vUv.x * 8.0 - uTime * 1.5 + 1.4), 2.0);
    float waveBand = exp(-pow((vUv.x - uWavePhase) * 6.0, 2.0)) * uWaveAmp;

    float endFade = smoothstep(0.0, 0.06, vUv.x) * smoothstep(1.0, 0.96, vUv.x);

    vec3 col = mix(uColorA, uColorB, 0.45 + 0.55 * pulse1);
    float energy = (0.95 + 0.72 * pulse1 + 0.38 * pulse2 + waveBand * 1.5 + uVoice * 0.9);
    float alpha = facing * endFade * revealMask * uOpacity * (0.72 + 0.28 * pulse1);

    gl_FragColor = vec4(col * energy, alpha);
  }
`;

const FLOOR_RING_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uVisibility;
  uniform float uExpand;
  uniform float uPixelRatio;
  uniform vec3 uColorInner;
  uniform vec3 uColorOuter;
  uniform float uVoice;

  attribute float aSize;
  attribute float aSeed;
  attribute float aRingNorm;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vFlare;

  void main() {
    if (uVisibility <= 0.002) {
      gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
      gl_PointSize = 0.0;
      vAlpha = 0.0;
      vColor = vec3(0.0);
      vFlare = 0.0;
      return;
    }

    vec3 p = position;
    float rotSpeed = mix(0.20, 0.06, aRingNorm) * (mod(floor(aSeed * 7.0), 2.0) > 0.5 ? 1.0 : -0.65);
    float ang = uTime * rotSpeed;
    float cs = cos(ang);
    float sn = sin(ang);
    p.xz = mat2(cs, -sn, sn, cs) * p.xz;

    p.xz *= (1.0 + uExpand * 0.55);

    float r = length(p.xz);
    p.y += sin(r * 2.2 - uTime * 1.4 + aSeed * 6.28) * (0.04 + uVoice * 0.14);

    float twinkle = 0.58 + 0.42 * sin(uTime * (2.2 + aSeed * 3.0) + aSeed * 53.0);
    vec3 col = mix(uColorInner, uColorOuter, aRingNorm);
    float lum = mix(1.38, 0.95, aRingNorm) * (0.82 + 0.36 * twinkle + uVoice * 0.55);

    vColor = col * lum;
    vFlare = aSeed > 0.88 ? 1.0 : 0.0;
    vAlpha = uVisibility * mix(0.84, 0.58, aRingNorm) * twinkle;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPixelRatio * (26.0 / max(2.2, -mv.z)), 1.1, 14.0);
  }
`;

const FLOOR_RING_FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vFlare;

  void main() {
    if (vAlpha <= 0.002) discard;
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float fade = smoothstep(0.5, 0.3, d);
    if (vFlare > 0.5) {
      float core = exp(-d * d * 36.0);
      float sp = exp(-abs(uv.y) * 24.0) * exp(-abs(uv.x) * 4.8)
               + exp(-abs(uv.x) * 24.0) * exp(-abs(uv.y) * 4.8);
      gl_FragColor = vec4(vColor, vAlpha * (core + sp * 0.58) * fade);
    } else {
      float soft = exp(-d * d * 20.0) * 0.88 + exp(-d * d * 6.5) * 0.28;
      gl_FragColor = vec4(vColor, vAlpha * soft * fade);
    }
  }
`;

const AURORA_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const AURORA_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uOpacity;
  uniform vec3 uColorA;
  uniform vec3 uColorB;

  varying vec2 vUv;

  float waveNoise(vec2 p) {
    float n = 0.0;
    n += sin(p.x * 2.1 + uTime * 0.18 + sin(p.y * 1.4 - uTime * 0.12)) * 0.45;
    n += sin(p.x * 4.7 - uTime * 0.24 + cos(p.x * 1.8 + p.y * 2.1)) * 0.30;
    n += sin(p.x * 8.3 + uTime * 0.32 + sin(p.x * 3.2)) * 0.15;
    return n * 0.5 + 0.5;
  }

  void main() {
    if (uOpacity <= 0.002) discard;

    float arch1 = 0.52 + 0.16 * sin(vUv.x * 5.0 + uTime * 0.14) + 0.07 * cos(vUv.x * 9.2 - uTime * 0.19);
    float arch2 = 0.70 + 0.13 * cos(vUv.x * 4.0 - uTime * 0.11 + 1.2);

    float band1 = exp(-pow((vUv.y - arch1) * 5.2, 2.0));
    float band2 = exp(-pow((vUv.y - arch2) * 6.4, 2.0));

    float rays = 0.55 + 0.45 * waveNoise(vec2(vUv.x * 3.5, vUv.y * 1.6));
    float curtains = (band1 * 0.90 + band2 * 0.72) * rays;

    float edgeX = smoothstep(0.0, 0.20, vUv.x) * smoothstep(1.0, 0.80, vUv.x);
    float edgeY = smoothstep(0.12, 0.42, vUv.y) * smoothstep(1.0, 0.80, vUv.y);

    vec3 col = mix(uColorA, uColorB, clamp(band2 / max(0.001, band1 + band2) + vUv.y * 0.35, 0.0, 1.0));
    float alpha = curtains * edgeX * edgeY * uOpacity;
    gl_FragColor = vec4(col, alpha);
  }
`;

const CARD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CARD_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uColorMix;
  uniform float uOpacity;
  uniform float uHighlight;
  uniform float uAspect;
  uniform float uTexAspect;

  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    if (uTexAspect > uAspect) {
      float s = uAspect / uTexAspect;
      uv.x = (uv.x - 0.5) * s + 0.5;
    } else {
      float s = uTexAspect / uAspect;
      uv.y = (uv.y - 0.5) * s + 0.5;
    }

    vec4 tex = texture2D(uMap, uv);
    float luma = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    vec3 gray = vec3(luma * 0.94 + 0.03);
    vec3 col = mix(gray, tex.rgb, uColorMix);

    vec2 edge = min(vUv, 1.0 - vUv);
    float borderX = smoothstep(0.0, 0.018, edge.x);
    float borderY = smoothstep(0.0, 0.014, edge.y);
    float inner = borderX * borderY;
    vec3 frameColor = mix(vec3(0.24), vec3(0.66), uHighlight);

    vec3 photoCol = min(col * mix(0.62, 0.68, uColorMix), vec3(0.68));
    col = mix(frameColor, photoCol, inner);
    gl_FragColor = vec4(col, uOpacity);
  }
`;

const SNOW_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uWindX;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aSpeed;
  attribute float aPhase;
  varying float vAlpha;

  void main() {
    vec3 p = position;
    float fall = mod(p.y - uTime * aSpeed + 7.5, 15.0) - 7.5;
    p.y = fall;
    p.x += sin(uTime * 0.42 + aPhase) * 0.55 + uWindX * (7.5 - fall) * 0.15;
    p.z += cos(uTime * 0.35 + aPhase * 1.3) * 0.45;
    p.x = mod(p.x + 12.0, 24.0) - 12.0;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = clamp(aSize * uPixelRatio * (20.0 / max(2.5, -mv.z)), 1.0, 9.5);
    vAlpha = smoothstep(7.5, 5.2, abs(p.y)) * 0.42;
  }
`;

const SNOW_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float soft = exp(-d * d * 15.0) * smoothstep(0.5, 0.3, d);
    gl_FragColor = vec4(vec3(0.95, 0.97, 1.0), vAlpha * soft);
  }
`;

const STARFIELD_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uVisibility;
  uniform float uPixelRatio;
  attribute float aSize;
  attribute float aSeed;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float tw = 0.45 + 0.55 * sin(uTime * (0.9 + aSeed * 1.8) + aSeed * 80.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (18.0 / max(10.0, -mv.z)), 1.0, 4.5);
    vAlpha = uVisibility * tw * (0.28 + 0.42 * aSeed);
  }
`;

const STARFIELD_FRAG = /* glsl */ `
  varying float vAlpha;
  void main() {
    if (vAlpha <= 0.002) discard;
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float c = exp(-d * d * 24.0) * smoothstep(0.5, 0.3, d);
    gl_FragColor = vec4(vec3(0.92, 0.96, 1.0), vAlpha * c);
  }
`;

/* =========================== SCENE ENGINE =========================== */

export class XmasTreeScene {
  constructor(canvas, { onFrame } = {}) {
    this.canvas = canvas;
    this.onFrame = onFrame || null;

    this.mode = MODES.RING;
    this.theme = THEMES.HOLIDAY;
    this.hudVisible = true;

    this._treeWeight = 0.0;
    this._nebulaWeight = 0.0;
    this._themeW = new THREE.Vector3(1, 0, 0); // x = emerald, y = rose, z = frost

    this.spinYaw = 0.0;
    this.spinVelocity = 0.15;
    this.followActive = false;
    this.targetFollowYaw = 0.0;
    this.manualYawOffset = 0.0;
    this.targetPitch = 0.0;
    this.currentPitch = 0.0;
    this.targetRoll = 0.0;
    this.currentRoll = 0.0;
    this._yawSpringVel = 0.0;
    this._pitchSpringVel = 0.0;
    this._rollSpringVel = 0.0;

    this.voiceLevel = 0.0;
    this.targetVoice = 0.0;
    this.musicPulse = 0.0;
    this.wavePhase = -0.5;
    this.waveAmp = 0.0;

    this.cardsData = [];
    this.cardMeshes = [];
    this.focusedCardIndex = 0;
    this.grabbedCardIndex = -1;

    this._lastFrameTime = performance.now();
    this._elapsed = 0;
    this._disposed = false;
    this._ringDots = null;

    this._tmpColor = new THREE.Color();
    this._tmpColor2 = new THREE.Color();
    this._tmpColor3 = new THREE.Color();
    this._bgRing = new THREE.Color(0x121212);

    this._initRenderer();
    this._initLighting();
    this._buildAuroraBackdrop();
    this._buildStarfield();
    this._buildSnow();
    this._buildSparks();
    this._buildSpiralRibbon();
    this._buildFloorRings();
    this._buildIceFloor();
    this._buildButterflies();
    this._buildFireworks();
    this._buildStarTopper();
    this._buildCards();

    this._resize();
    window.addEventListener('resize', this._onResize);
  }

  _onResize = () => this._resize();

  async init() {
    try {
      const resp = await fetch('./assets/ring-points.json');
      if (resp.ok) {
        this._ringDots = await resp.json();
      }
    } catch (err) {
      console.warn('ring-points.json unavailable, falling back to procedural torus:', err);
    }
    this._buildParticles();
    this._animate();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x121212);
    this.scene.fog = new THREE.FogExp2(0x121212, 0.016);

    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 140);
    this.camera.position.set(0, 0.35, 11.4);

    this.stage = new THREE.Group();
    this.scene.add(this.stage);

    this.world = new THREE.Group();
    this.stage.add(this.world);

    this.envTexture = buildEnvironmentTexture(this.renderer);
    this.scene.environment = this.envTexture;
    this.glowTexture = makeGlowTexture(128);
    this.starFlareTexture = makeStarFlareTexture(256);

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // Threshold 0.86: pine needles stay rich & deep while star topper, spiral ribbon, and 4-point diamond flares bloom dreamily
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1280, 720), 0.42, 0.52, 0.86);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
  }

  _initLighting() {
    this.scene.add(new THREE.AmbientLight(0xdce8f8, 0.48));

    const key = new THREE.DirectionalLight(0xfff0d8, 1.85);
    key.position.set(5, 8, 7);
    this.scene.add(key);

    const rim = new THREE.DirectionalLight(0xa8d4ff, 1.2);
    rim.position.set(-7, 4, -5);
    this.scene.add(rim);

    this.coreLight = new THREE.PointLight(0xffe1a8, 2.0, 14, 1.6);
    this.coreLight.position.set(0, -1.8, 0.6);
    this.world.add(this.coreLight);

    this.topLight = new THREE.PointLight(0xfff4d8, 3.2, 12, 1.5);
    this.topLight.position.set(0, 3.7, 0);
    this.world.add(this.topLight);
  }

  _buildAuroraBackdrop() {
    const geo = new THREE.PlaneGeometry(54, 24, 1, 1);
    this.auroraMat = new THREE.ShaderMaterial({
      vertexShader: AURORA_VERT,
      fragmentShader: AURORA_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uOpacity: { value: 0 },
        uColorA: { value: new THREE.Color(0x189c82) },
        uColorB: { value: new THREE.Color(0x4a469c) },
      },
    });
    this.auroraMesh = new THREE.Mesh(geo, this.auroraMat);
    this.auroraMesh.position.set(0, 3.6, -24);
    this.scene.add(this.auroraMesh);
  }

  _buildStarfield() {
    const count = 840;
    const rand = seededRandom(994123);
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const theta = (rand() - 0.5) * Math.PI * 1.1;
      const phi = (rand() - 0.35) * Math.PI * 0.55;
      const r = 34 + rand() * 24;
      pos[i * 3] = Math.sin(theta) * Math.cos(phi) * r;
      pos[i * 3 + 1] = Math.sin(phi) * r + 3.0;
      pos[i * 3 + 2] = -Math.abs(Math.cos(theta) * Math.cos(phi) * r) - 6.0;
      sizes[i] = 1.0 + Math.pow(rand(), 2.2) * 3.2;
      seeds[i] = rand();
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));

    this.starfieldMat = new THREE.ShaderMaterial({
      vertexShader: STARFIELD_VERT,
      fragmentShader: STARFIELD_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uVisibility: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
      },
    });

    this.starfield = new THREE.Points(geo, this.starfieldMat);
    this.scene.add(this.starfield);
  }

  /**
   * Botanical procedural particle fir tree generator (`makeFir` architecture):
   * Returns { needles, sparkles } so pine needles render with depth-buffered NormalBlending
   * while 4-point star flares & spiral ribbon stardust render with crisp AdditiveBlending.
   */
  _generateFirData(rand) {
    const needles = [];
    const sparkles = [];
    const baseY = -3.14;
    const H = 6.62;
    const R = 2.82;

    const pushNeedle = (x, y, z, size, frost, shade) => {
      needles.push({
        x,
        y,
        z,
        size,
        frost: clamp(frost, 0, 1),
        tone: rand(),
        shade: clamp(shade, 0.1, 1.0),
      });
    };

    const pushSparkle = (x, y, z, size, kind) => {
      sparkles.push({
        x,
        y,
        z,
        size,
        kind, // 0 = spiral stardust, 1 = 4-point diamond flare
        tone: rand(),
      });
    };

    // 1. Inner tapered trunk & shadowed botanical core (~2,400 needles)
    for (let i = 0; i < 2400; i++) {
      const h = Math.pow(rand(), 0.90);
      const a = rand() * TAU;
      const width = (0.05 + 0.28 * Math.pow(1 - h, 1.1)) * Math.sqrt(rand());
      pushNeedle(
        Math.cos(a) * width,
        baseY + h * (H * 0.96),
        Math.sin(a) * width,
        1.15 + rand() * 0.95,
        0.04 + h * 0.14,
        0.22 + h * 0.25,
      );
    }

    const tmpDir = new THREE.Vector3();
    const tmpSide = new THREE.Vector3();
    const tmpUp = new THREE.Vector3();
    const worldUp = new THREE.Vector3(0, 1, 0);

    const addNeedleFan = (ax, ay, az, bx, by, bz, thickness, densityScale, frostStart, frostEnd) => {
      const dx = bx - ax;
      const dy = by - ay;
      const dz = bz - az;
      const len = Math.hypot(dx, dy, dz);
      if (len < 0.01) return;

      tmpDir.set(dx / len, dy / len, dz / len);
      tmpSide.set(-tmpDir.z, 0, tmpDir.x);
      if (tmpSide.lengthSq() < 0.0001) tmpSide.set(1, 0, 0);
      else tmpSide.normalize();
      tmpUp.crossVectors(tmpSide, tmpDir).normalize();
      if (tmpUp.dot(worldUp) < 0) tmpUp.negate();

      const n = Math.max(10, Math.round(len * 82 * densityScale));
      for (let k = 0; k < n; k++) {
        const u = (k + rand()) / n;
        const angle = k * GOLDEN_ANGLE + rand() * 0.55;
        const spread = thickness * (0.40 + 0.72 * rand()) * (1.0 - 0.52 * u);
        const ca = Math.cos(angle);
        const sa = Math.sin(angle);
        const arch = Math.sin(u * Math.PI) * thickness * 0.18;

        const px = ax + dx * u + tmpSide.x * (ca * spread) + tmpUp.x * (sa * spread * 0.58 + arch);
        const py = ay + dy * u + tmpSide.y * (ca * spread) + tmpUp.y * (sa * spread * 0.58 + arch);
        const pz = az + dz * u + tmpSide.z * (ca * spread) + tmpUp.z * (sa * spread * 0.58 + arch);

        // Upper frond needles catch frost & starlight; underside stays rich shadowed pine
        const upperBias = sa > 0 ? 0.14 : -0.10;
        const frost = clamp(
          frostStart + (frostEnd - frostStart) * Math.pow(u, 0.85) + upperBias + (rand() - 0.5) * 0.14,
          0.06,
          1.0,
        );
        const shade = clamp(0.32 + 0.42 * u + (sa > 0 ? 0.26 : -0.18), 0.14, 1.0);
        const size = (1.05 + rand() * 1.15) * (0.86 + 0.28 * frost);
        pushNeedle(px, py, pz, size, frost, shade);

        // Sprinkle twinkling 4-point diamond star flares on outer frosted bough tips
        if (u > 0.76 && sa > -0.1 && rand() < 0.055) {
          pushSparkle(px, py, pz, 2.2 + rand() * 2.4, 1.0);
        }
      }
    };

    // 2. 13 distinct layered botanical fir tiers (lush drooping scalloped boughs + feathery sub-fronds)
    const tiers = 13;
    for (let tier = 0; tier < tiers; tier++) {
      const tNorm = tier / (tiers - 1);
      const hTier = 0.02 + Math.pow(tNorm, 0.96) * 0.92;
      const boughCount = Math.round(13 - tNorm * 7.2);
      const tierAzOffset = tier * GOLDEN_ANGLE;

      for (let b = 0; b < boughCount; b++) {
        const h = clamp(hTier + (rand() - 0.5) * 0.024, 0.015, 0.96);
        const az = tierAzOffset + (b / boughCount) * TAU + (rand() - 0.5) * (0.26 / (1 - tNorm * 0.35));

        const skirtBoost = h < 0.16 ? 1.0 + (0.16 - h) * 0.58 : 1.0;
        const boughLen = R * Math.pow(1.0 - h, 0.95) * skirtBoost * (0.86 + 0.28 * rand());
        const y0 = baseY + h * H;

        // Pronounced graceful fir droop + subtle upturned frosted bough tip
        const droop = boughLen * (0.34 - 0.09 * h) * (0.88 + 0.24 * rand());
        const tipLift = boughLen * 0.095;
        const midFrac = 0.55;

        const dirX = Math.cos(az);
        const dirZ = Math.sin(az);
        const midX = dirX * (boughLen * midFrac);
        const midY = y0 - droop * 0.70;
        const midZ = dirZ * (boughLen * midFrac);

        const tipX = dirX * boughLen;
        const tipY = y0 - droop + tipLift;
        const tipZ = dirZ * boughLen;

        const baseThick = (0.16 + 0.25 * (1.0 - h)) * (0.90 + 0.22 * rand());
        const density = 0.78 + 0.30 * (1.0 - h * 0.45);

        addNeedleFan(
          dirX * 0.05, y0, dirZ * 0.05,
          midX, midY, midZ,
          baseThick * 1.08,
          density * 0.88,
          0.10 + h * 0.08,
          0.42 + h * 0.10,
        );
        addNeedleFan(
          midX, midY, midZ,
          tipX, tipY, tipZ,
          baseThick * 0.86,
          density * 1.15,
          0.40 + h * 0.08,
          0.92,
        );

        const subPairs = h < 0.68 ? 2 : 1;
        for (let sp = 0; sp < subPairs; sp++) {
          const anchor = sp === 0 ? 0.38 : 0.65;
          const ax = dirX * (boughLen * anchor);
          const ay = y0 - droop * (anchor * 0.92);
          const azPos = dirZ * (boughLen * anchor);
          const subLen = boughLen * (sp === 0 ? 0.50 : 0.38) * (0.84 + 0.30 * rand());

          for (const sideSign of [-1, 1]) {
            const subAz = az + sideSign * (0.46 + rand() * 0.28);
            const sx = ax + Math.cos(subAz) * subLen;
            const sy = ay - subLen * (0.22 + rand() * 0.08) + subLen * 0.07;
            const sz = azPos + Math.sin(subAz) * subLen;
            addNeedleFan(
              ax, ay, azPos,
              sx, sy, sz,
              baseThick * (sp === 0 ? 0.68 : 0.56),
              density * 0.86,
              0.30 + anchor * 0.24,
              0.90,
            );
          }
        }
      }
    }

    // 3. Tapered evergreen spire tuft right beneath the 5-point star
    for (let i = 0; i < 480; i++) {
      const h = 0.91 + rand() * 0.095;
      const a = rand() * TAU;
      const maxR = (1.01 - h) * 2.9 + 0.025;
      const r = maxR * Math.pow(rand(), 0.55);
      const frost = clamp(0.60 + (r / Math.max(0.05, maxR)) * 0.40, 0.52, 1.0);
      pushNeedle(
        Math.cos(a) * r,
        baseY + h * H,
        Math.sin(a) * r,
        1.0 + rand() * 1.0,
        frost,
        0.65 + rand() * 0.35,
      );
    }

    // 4. Additional dazzling 4-point diamond star flares dancing across the outer canopy (~950 flares)
    for (let i = 0; i < 950; i++) {
      const h = Math.pow(rand(), 0.78);
      const a = rand() * TAU;
      const tierWave = 0.86 + 0.16 * Math.sin(h * tiers * TAU);
      const r = (R * Math.pow(1.0 - h, 0.95) * tierWave + 0.05) * (0.78 + 0.26 * rand());
      pushSparkle(
        Math.cos(a) * r,
        baseY + h * H - 0.18 * (1 - h),
        Math.sin(a) * r,
        2.3 + rand() * 2.8,
        1.0,
      );
    }

    // 5. Dense luminous stardust cloud trailing along the continuous spiral ribbon (~4,600 pts)
    const tmpP = new THREE.Vector3();
    for (let i = 0; i < 4600; i++) {
      const u = -0.09 + rand() * 1.09;
      sampleSpiralPoint(u, tmpP);
      const tight = rand() < 0.70;
      const jitterR = (tight ? 0.065 : 0.22) * (1.0 - Math.max(0, u) * 0.45) * rand();
      const jAng = rand() * TAU;
      const jY = (rand() - 0.5) * (tight ? 0.08 : 0.24);
      const isStar = !tight && rand() < 0.18 ? 1.0 : 0.0;
      pushSparkle(
        tmpP.x + Math.cos(jAng) * jitterR,
        tmpP.y + jY,
        tmpP.z + Math.sin(jAng) * jitterR,
        isStar ? 2.1 + rand() * 2.2 : 1.0 + rand() * 1.5,
        isStar,
      );
    }

    return { needles, sparkles };
  }

  _buildParticles() {
    const rand = seededRandom(20261225);
    const { needles, sparkles } = this._generateFirData(rand);

    // Shuffle needles so the first `ringCount` points (morphing from OpenZilo ring) spread across the entire fir
    for (let i = needles.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = needles[i];
      needles[i] = needles[j];
      needles[j] = tmp;
    }

    const ringPoints = this._ringDots ? this._ringDots.points : [];
    const ringCount = Math.floor(ringPoints.length / 4);
    const total = Math.max(ringCount, needles.length);

    const ringPositions = new Float32Array(total * 3);
    const treePositions = new Float32Array(total * 3);
    const nebulaPositions = new Float32Array(total * 3);
    const sizes = new Float32Array(total);
    const seeds = new Float32Array(total);
    const isRing = new Float32Array(total);
    const metas = new Float32Array(total * 3);

    const w = this._ringDots ? this._ringDots.width : 125;
    const h = this._ringDots ? this._ringDots.height : 108;

    for (let i = 0; i < total; i++) {
      const i3 = i * 3;
      seeds[i] = rand();
      const np = needles[i % needles.length];

      if (i < ringCount) {
        const px = ringPoints[i * 4];
        const py = ringPoints[i * 4 + 1];
        const pr = ringPoints[i * 4 + 2];
        const pop = ringPoints[i * 4 + 3];
        const nx = (px - w * 0.5) * 0.045;
        const ny = -(py - h * 0.5) * 0.045 + 0.15;
        const rad = Math.hypot(nx, ny);
        const nz =
          (pop - 0.65) * 0.95 +
          Math.sin(nx * 1.15 + ny * 0.85) * 0.36 +
          (rand() - 0.5) * 0.06 * clamp(rad, 0.3, 1.8);
        ringPositions[i3] = nx;
        ringPositions[i3 + 1] = ny;
        ringPositions[i3 + 2] = nz;
        sizes[i] = clamp(pr * 2.5 + 0.52, 0.78, 1.9);
        isRing[i] = 1.0;
      } else {
        const theta = rand() * TAU;
        const phi = rand() * TAU;
        const Rm = 1.95 + (rand() - 0.5) * 0.45;
        const rm = 0.42 + rand() * 0.32;
        ringPositions[i3] = (Rm + rm * Math.cos(phi)) * Math.cos(theta);
        ringPositions[i3 + 1] = (Rm + rm * Math.cos(phi)) * Math.sin(theta) * 0.78 + 0.15;
        ringPositions[i3 + 2] = rm * Math.sin(phi);
        sizes[i] = np.size;
        isRing[i] = 0.0;
      }

      treePositions[i3] = np.x;
      treePositions[i3 + 1] = np.y;
      treePositions[i3 + 2] = np.z;

      metas[i3] = np.frost;
      metas[i3 + 1] = np.tone;
      metas[i3 + 2] = np.shade;

      const arm = i % 3;
      const dist = 1.3 + Math.pow(rand(), 0.74) * 8.2;
      const spiral = dist * 0.68 + (arm * TAU) / 3 + (rand() - 0.5) * 0.92;
      const bandY = (rand() - 0.5) * (3.9 - dist * 0.22) + Math.sin(spiral * 1.5) * 0.65;
      nebulaPositions[i3] = Math.cos(spiral) * dist;
      nebulaPositions[i3 + 1] = bandY;
      nebulaPositions[i3 + 2] = Math.sin(spiral) * dist;
    }

    const needleGeo = new THREE.BufferGeometry();
    needleGeo.setAttribute('position', new THREE.BufferAttribute(ringPositions, 3));
    needleGeo.setAttribute('aTreePos', new THREE.BufferAttribute(treePositions, 3));
    needleGeo.setAttribute('aNebulaPos', new THREE.BufferAttribute(nebulaPositions, 3));
    needleGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    needleGeo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    needleGeo.setAttribute('aIsRing', new THREE.BufferAttribute(isRing, 1));
    needleGeo.setAttribute('aMeta', new THREE.BufferAttribute(metas, 3));

    this.particleMat = new THREE.ShaderMaterial({
      vertexShader: NEEDLE_VERT,
      fragmentShader: NEEDLE_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: true,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uTreeWeight: { value: 0 },
        uNebulaWeight: { value: 0 },
        uThemeWeights: { value: new THREE.Vector3(1, 0, 0) },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uVoice: { value: 0 },
        uWavePhase: { value: -0.5 },
        uWaveAmp: { value: 0 },
      },
    });

    this.particles = new THREE.Points(needleGeo, this.particleMat);
    this.particles.frustumCulled = false;
    this.world.add(this.particles);

    // --- LAYER 2: Additive sparkles, 4-point star flares & spiral stardust ---
    const sTotal = sparkles.length;
    const sPos = new Float32Array(sTotal * 3);
    const sNeb = new Float32Array(sTotal * 3);
    const sSize = new Float32Array(sTotal);
    const sSeed = new Float32Array(sTotal);
    const sKind = new Float32Array(sTotal);
    const sTone = new Float32Array(sTotal);

    for (let i = 0; i < sTotal; i++) {
      const i3 = i * 3;
      const sp = sparkles[i];
      sPos[i3] = sp.x;
      sPos[i3 + 1] = sp.y;
      sPos[i3 + 2] = sp.z;
      sSize[i] = sp.size;
      sSeed[i] = rand();
      sKind[i] = sp.kind;
      sTone[i] = sp.tone;

      const arm = i % 3;
      const dist = 1.6 + Math.pow(rand(), 0.72) * 8.4;
      const spiral = dist * 0.66 + (arm * TAU) / 3 + (rand() - 0.5) * 0.88;
      sNeb[i3] = Math.cos(spiral) * dist;
      sNeb[i3 + 1] = (rand() - 0.5) * 3.8 + Math.sin(spiral * 1.5) * 0.6;
      sNeb[i3 + 2] = Math.sin(spiral) * dist;
    }

    const sparkleGeo = new THREE.BufferGeometry();
    sparkleGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    sparkleGeo.setAttribute('aNebulaPos', new THREE.BufferAttribute(sNeb, 3));
    sparkleGeo.setAttribute('aSize', new THREE.BufferAttribute(sSize, 1));
    sparkleGeo.setAttribute('aSeed', new THREE.BufferAttribute(sSeed, 1));
    sparkleGeo.setAttribute('aKind', new THREE.BufferAttribute(sKind, 1));
    sparkleGeo.setAttribute('aTone', new THREE.BufferAttribute(sTone, 1));

    this.sparkleMat = new THREE.ShaderMaterial({
      vertexShader: SPARKLE_VERT,
      fragmentShader: SPARKLE_FRAG,
      transparent: true,
      depthTest: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uTreeWeight: { value: 0 },
        uNebulaWeight: { value: 0 },
        uThemeWeights: { value: new THREE.Vector3(1, 0, 0) },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uVoice: { value: 0 },
        uWavePhase: { value: -0.5 },
        uWaveAmp: { value: 0 },
      },
    });

    this.sparkleParticles = new THREE.Points(sparkleGeo, this.sparkleMat);
    this.sparkleParticles.frustumCulled = false;
    this.world.add(this.sparkleParticles);
  }

  /** Continuous sleek luminous spiral ribbon wrapping from the floor rings up to the star topper. */
  _buildSpiralRibbon() {
    const samples = 260;
    const curvePts = [];
    for (let i = 0; i <= samples; i++) {
      const u = -0.16 + (i / samples) * 1.16;
      curvePts.push(sampleSpiralPoint(u, new THREE.Vector3()));
    }
    const curve = new THREE.CatmullRomCurve3(curvePts);

    const coreGeo = new THREE.TubeGeometry(curve, 340, 0.028, 8, false);
    const auraGeo = new THREE.TubeGeometry(curve, 240, 0.095, 8, false);

    const taperTube = (geo, maxScale, tipScale) => {
      const pos = geo.attributes.position;
      const uv = geo.attributes.uv;
      const center = new THREE.Vector3();
      const v = new THREE.Vector3();
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i);
        curve.getPointAt(clamp(u, 0, 1), center);
        v.fromBufferAttribute(pos, i).sub(center);
        const s = THREE.MathUtils.lerp(maxScale, tipScale, Math.pow(u, 0.85));
        v.multiplyScalar(s).add(center);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
      pos.needsUpdate = true;
    };
    taperTube(coreGeo, 1.0, 0.34);
    taperTube(auraGeo, 1.0, 0.42);

    const makeRibbonMat = () =>
      new THREE.ShaderMaterial({
        vertexShader: RIBBON_VERT,
        fragmentShader: RIBBON_FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
          uTime: { value: 0 },
          uReveal: { value: 0 },
          uOpacity: { value: 0 },
          uColorA: { value: new THREE.Color(0xffd27a) },
          uColorB: { value: new THREE.Color(0xfff9e8) },
          uWavePhase: { value: -0.5 },
          uWaveAmp: { value: 0 },
          uVoice: { value: 0 },
        },
      });

    this.ribbonCoreMat = makeRibbonMat();
    this.ribbonAuraMat = makeRibbonMat();

    this.ribbonGroup = new THREE.Group();
    this.ribbonGroup.add(new THREE.Mesh(coreGeo, this.ribbonCoreMat));
    this.ribbonGroup.add(new THREE.Mesh(auraGeo, this.ribbonAuraMat));
    this.world.add(this.ribbonGroup);
  }

  /** Concentric sparkling particle galaxy rings & radiant floor mist beneath the tree. */
  _buildFloorRings() {
    const rand = seededRandom(884210);
    const count = 9200;
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const seeds = new Float32Array(count);
    const ringNorms = new Float32Array(count);

    const baseY = -3.22;
    const ringRadii = [1.55, 2.38, 3.24, 4.18, 5.22];

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      seeds[i] = rand();
      const pick = rand();
      let r, angle, y, rn, sz;

      if (pick < 0.14) {
        r = Math.pow(rand(), 0.72) * 2.05;
        angle = rand() * TAU;
        y = baseY + (rand() - 0.5) * 0.08;
        rn = r / 5.5;
        sz = 0.95 + rand() * 1.45;
      } else if (pick < 0.80) {
        const ringIdx = Math.floor(rand() * ringRadii.length);
        const targetR = ringRadii[ringIdx];
        angle = rand() * TAU;
        const spiralOffset = (angle / TAU) * 0.34;
        const spread = (0.042 + ringIdx * 0.020) * (rand() - 0.5) * 2.0;
        const wave = Math.sin(angle * (3 + ringIdx) + ringIdx) * 0.055;
        r = targetR + spiralOffset + spread + wave;
        y = baseY + (rand() - 0.5) * 0.05;
        rn = clamp(r / 5.7, 0, 1);
        sz = (0.95 + rand() * 1.55) * (ringIdx === 0 ? 1.18 : 1.0);
      } else {
        const arm = i % 3;
        const t = rand();
        r = 1.15 + t * 4.95;
        angle = t * TAU * 1.65 + (arm * TAU) / 3 + (rand() - 0.5) * (0.26 + t * 0.30);
        y = baseY + (rand() - 0.5) * 0.085;
        rn = clamp(r / 6.0, 0, 1);
        sz = 0.85 + rand() * 1.35;
      }

      pos[i3] = Math.cos(angle) * r;
      pos[i3 + 1] = y;
      pos[i3 + 2] = Math.sin(angle) * r;
      sizes[i] = sz;
      ringNorms[i] = rn;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geo.setAttribute('aRingNorm', new THREE.BufferAttribute(ringNorms, 1));

    this.floorRingsMat = new THREE.ShaderMaterial({
      vertexShader: FLOOR_RING_VERT,
      fragmentShader: FLOOR_RING_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uVisibility: { value: 0 },
        uExpand: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
        uColorInner: { value: new THREE.Color(0xfff4d8) },
        uColorOuter: { value: new THREE.Color(0x98d8cc) },
        uVoice: { value: 0 },
      },
    });

    this.floorRings = new THREE.Points(geo, this.floorRingsMat);
    this.floorRings.frustumCulled = false;
    this.world.add(this.floorRings);

    const glowGeo = new THREE.PlaneGeometry(7.6, 7.6);
    const glowMat = new THREE.MeshBasicMaterial({
      map: this.glowTexture,
      color: 0xffebc2,
      transparent: true,
      opacity: 0.16,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.floorGlow = new THREE.Mesh(glowGeo, glowMat);
    this.floorGlow.rotation.x = -Math.PI / 2;
    this.floorGlow.position.y = baseY - 0.03;
    this.world.add(this.floorGlow);
  }

  /** Sculpted 3D faceted 5-point crystalline star + sparkling outline + 4-point diffraction flare. */
  _buildStarTopper() {
    this.starGroup = new THREE.Group();
    this.starGroup.position.set(0, 3.74, 0);
    this.starGroup.visible = false;

    const points = 5;
    const outerR = 0.54;
    const innerR = 0.21;
    const depth = 0.145;

    const positions = [];
    const rim = [];
    for (let i = 0; i < points * 2; i++) {
      const ang = Math.PI / 2 + (i * Math.PI) / points;
      const rad = i % 2 === 0 ? outerR : innerR;
      rim.push([Math.cos(ang) * rad, Math.sin(ang) * rad]);
    }

    for (let i = 0; i < rim.length; i++) {
      const a = rim[i];
      const b = rim[(i + 1) % rim.length];
      positions.push(0, 0, depth, a[0], a[1], 0, b[0], b[1], 0);
      positions.push(0, 0, -depth, b[0], b[1], 0, a[0], a[1], 0);
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    starGeo.computeVertexNormals();

    this.starMat = new THREE.MeshPhysicalMaterial({
      color: 0xfff2cc,
      emissive: 0xffd278,
      emissiveIntensity: 1.55,
      metalness: 0.68,
      roughness: 0.14,
      envMapIntensity: 2.2,
    });
    this.starMesh = new THREE.Mesh(starGeo, this.starMat);
    this.starGroup.add(this.starMesh);

    const rand = seededRandom(50505);
    const outlinePts = [];
    for (let i = 0; i < rim.length; i++) {
      const a = rim[i];
      const b = rim[(i + 1) % rim.length];
      for (let k = 0; k < 18; k++) {
        const t = k / 18;
        outlinePts.push(
          a[0] + (b[0] - a[0]) * t + (rand() - 0.5) * 0.028,
          a[1] + (b[1] - a[1]) * t + (rand() - 0.5) * 0.028,
          (rand() - 0.5) * 0.07,
        );
      }
    }
    const outlineGeo = new THREE.BufferGeometry();
    outlineGeo.setAttribute('position', new THREE.Float32BufferAttribute(outlinePts, 3));
    this.starOutlineMat = new THREE.PointsMaterial({
      map: this.glowTexture,
      color: 0xfff5d8,
      size: 0.11,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starOutline = new THREE.Points(outlineGeo, this.starOutlineMat);
    this.starGroup.add(this.starOutline);

    const flareMat = new THREE.SpriteMaterial({
      map: this.starFlareTexture,
      color: 0xfff2cc,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.starHalo = new THREE.Sprite(flareMat);
    this.starHalo.scale.set(2.85, 2.85, 1);
    this.starGroup.add(this.starHalo);

    this.world.add(this.starGroup);
  }

  _buildSnow() {
    const count = 880;
    const rand = seededRandom(55123);
    const pos = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rand() - 0.5) * 24;
      pos[i * 3 + 1] = (rand() - 0.5) * 15;
      pos[i * 3 + 2] = (rand() - 0.5) * 16 - 1.5;
      sizes[i] = 0.8 + rand() * 1.9;
      speeds[i] = 0.24 + rand() * 0.56;
      phases[i] = rand() * TAU;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    geo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.snowMat = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERT,
      fragmentShader: SNOW_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uWindX: { value: 0 },
        uPixelRatio: { value: this.renderer.getPixelRatio() },
      },
    });

    this.snow = new THREE.Points(geo, this.snowMat);
    this.scene.add(this.snow);
  }

  _buildSparks() {
    const count = 240;
    this._sparkCount = count;
    this._sparkPos = new Float32Array(count * 3);
    this._sparkVel = new Float32Array(count * 3);
    this._sparkLife = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      this._sparkPos[i * 3 + 1] = -999;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this._sparkPos, 3));

    this._sparkMat = new THREE.PointsMaterial({
      map: this.starFlareTexture,
      color: 0xffe8ba,
      size: 0.34,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.sparks = new THREE.Points(geo, this._sparkMat);
    this.sparks.frustumCulled = false;
    this.world.add(this.sparks);
  }

  spawnSparks(intensity = 1.0, originY = 0.4) {
    let spawned = 0;
    const target = Math.floor(24 + 48 * clamp(intensity, 0.2, 1.5));
    for (let i = 0; i < this._sparkCount && spawned < target; i++) {
      if (this._sparkLife[i] <= 0.02) {
        const ang = Math.random() * TAU;
        const r = 0.3 + Math.random() * 1.9;
        this._sparkPos[i * 3] = Math.cos(ang) * r;
        this._sparkPos[i * 3 + 1] = originY + (Math.random() - 0.5) * 3.8;
        this._sparkPos[i * 3 + 2] = Math.sin(ang) * r;

        const out = 0.8 + Math.random() * 2.2 * intensity;
        this._sparkVel[i * 3] = Math.cos(ang) * out;
        this._sparkVel[i * 3 + 1] = 1.4 + Math.random() * 2.8 * intensity;
        this._sparkVel[i * 3 + 2] = Math.sin(ang) * out;
        this._sparkLife[i] = 0.75 + Math.random() * 0.85;
        spawned++;
      }
    }
  }

  /** Subtle obsidian-ice reflective floor with concentric mirrored light rings. */
  _buildIceFloor() {
    const geo = new THREE.CircleGeometry(7.2, 72);
    geo.rotateX(-Math.PI / 2);
    this.iceFloorMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uVisibility: { value: 0 },
        uPulse: { value: 0 },
        uColorA: { value: new THREE.Color(0x1f8e70) },
        uColorB: { value: new THREE.Color(0xffd788) },
      },
      vertexShader: /* glsl */ `
        varying vec2 vPos;
        void main() {
          vPos = position.xz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uVisibility;
        uniform float uPulse;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vPos;

        void main() {
          if (uVisibility <= 0.005) discard;
          float r = length(vPos);
          float edge = smoothstep(7.0, 2.2, r);
          float centerGlow = exp(-r * r * 0.14);
          float ripple1 = 0.5 + 0.5 * sin(r * 4.2 - uTime * 1.4);
          float ripple2 = 0.5 + 0.5 * sin(r * 9.0 + uTime * 0.9 + atan(vPos.y, vPos.x) * 3.0);
          float sheen = (0.14 + 0.12 * ripple1 + 0.05 * ripple2) * centerGlow;
          vec3 col = mix(uColorA, uColorB, clamp(centerGlow * 0.72 + ripple1 * 0.28, 0.0, 1.0));
          float alpha = uVisibility * edge * (sheen + centerGlow * (0.16 + uPulse * 0.12));
          gl_FragColor = vec4(col * (0.95 + uPulse * 0.45), alpha);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.iceFloor = new THREE.Mesh(geo, this.iceFloorMat);
    this.iceFloor.position.y = -3.22;
    this.world.add(this.iceFloor);
  }

  /** 7 glowing 3D double-winged iridescent butterflies orbiting the fir boughs. */
  _buildButterflies() {
    this.butterfliesGroup = new THREE.Group();
    this.world.add(this.butterfliesGroup);
    this._butterflies = [];

    const wingGeo = new THREE.PlaneGeometry(0.42, 0.30, 8, 4);
    this.butterflyMat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uVisibility: { value: 0 },
        uColorA: { value: new THREE.Color(0xffe090) },
        uColorB: { value: new THREE.Color(0x6ff5d0) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute float aPhase;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec3 p = position;
          float distFromSpine = abs(p.x) / 0.21;
          float flap = sin(uTime * 19.0) * 0.92 + 0.22;
          float angle = flap * pow(distFromSpine, 1.15);
          float s = sin(angle);
          float c = cos(angle);
          float rx = abs(p.x);
          p.x = sign(p.x) * rx * c;
          p.z += rx * s;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uVisibility;
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying vec2 vUv;
        void main() {
          if (uVisibility <= 0.005) discard;
          vec2 p = vec2(abs(vUv.x - 0.5) * 2.0, vUv.y - 0.5);
          // Graceful forewing + hindwing silhouette
          float upper = length((p - vec2(0.46, 0.16)) * vec2(1.05, 1.55));
          float lower = length((p - vec2(0.32, -0.20)) * vec2(1.35, 1.65));
          float wing = smoothstep(0.56, 0.34, min(upper, lower));
          float body = smoothstep(0.08, 0.02, p.x) * smoothstep(0.38, 0.05, abs(p.y));
          float shape = max(wing, body);
          if (shape < 0.05) discard;
          float veins = 0.72 + 0.28 * sin(p.x * 16.0 + p.y * 12.0);
          vec3 col = mix(uColorA, uColorB, clamp(p.x * 0.9 + (p.y + 0.5) * 0.35, 0.0, 1.0));
          col += vec3(0.45) * body;
          gl_FragColor = vec4(col * 1.45 * veins, shape * uVisibility * 0.92);
        }
      `,
      transparent: true,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const rand = seededRandom(7731);
    for (let i = 0; i < 7; i++) {
      const mesh = new THREE.Mesh(wingGeo, this.butterflyMat);
      mesh.scale.setScalar(0.62 + rand() * 0.38);
      this.butterfliesGroup.add(mesh);
      this._butterflies.push({
        mesh,
        angle: (i / 7) * TAU + rand() * 0.5,
        speed: 0.24 + rand() * 0.18,
        baseY: -2.0 + (i / 6) * 4.4,
        bobAmp: 0.28 + rand() * 0.25,
        bobFreq: 0.9 + rand() * 0.6,
        phase: rand() * TAU,
        radiusPad: 0.55 + rand() * 0.75,
      });
    }
  }

  /** 3D spherical fireworks pool bursting around the crown on Wish / F key. */
  _buildFireworks() {
    const count = 420;
    this._fwCount = count;
    this._fwPos = new Float32Array(count * 3);
    this._fwVel = new Float32Array(count * 3);
    this._fwCol = new Float32Array(count * 3);
    this._fwLife = new Float32Array(count);
    for (let i = 0; i < count; i++) this._fwPos[i * 3 + 1] = -999;

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this._fwPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this._fwCol, 3));

    this._fwMat = new THREE.PointsMaterial({
      map: this.starFlareTexture,
      size: 0.42,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.fireworks = new THREE.Points(geo, this._fwMat);
    this.fireworks.frustumCulled = false;
    this.world.add(this.fireworks);
  }

  launchFirework(bursts = 2) {
    const palettes = [
      [new THREE.Color(0xffe08a), new THREE.Color(0x78ffd6), new THREE.Color(0xffffff)],
      [new THREE.Color(0xffb8d4), new THREE.Color(0xffe4b8), new THREE.Color(0xffffff)],
      [new THREE.Color(0x9be2ff), new THREE.Color(0xd8b8ff), new THREE.Color(0xffffff)],
    ];
    const themeIdx = this.theme === THEMES.ROSE ? 1 : this.theme === THEMES.MONO ? 2 : 0;
    const palette = palettes[themeIdx];

    for (let b = 0; b < bursts; b++) {
      const ang = Math.random() * TAU;
      const dist = 2.0 + Math.random() * 2.2;
      const cx = Math.cos(ang) * dist;
      const cy = 1.2 + Math.random() * 2.8;
      const cz = Math.sin(ang) * dist;

      let spawned = 0;
      const perBurst = 75;
      for (let i = 0; i < this._fwCount && spawned < perBurst; i++) {
        if (this._fwLife[i] <= 0.02) {
          // Uniform spherical shell velocity
          const u = Math.random() * 2 - 1;
          const phi = Math.random() * TAU;
          const sinT = Math.sqrt(Math.max(0, 1 - u * u));
          const spd = 1.4 + Math.random() * 2.4;

          this._fwPos[i * 3] = cx;
          this._fwPos[i * 3 + 1] = cy;
          this._fwPos[i * 3 + 2] = cz;
          this._fwVel[i * 3] = sinT * Math.cos(phi) * spd;
          this._fwVel[i * 3 + 1] = u * spd + 0.65;
          this._fwVel[i * 3 + 2] = sinT * Math.sin(phi) * spd;

          const col = palette[spawned % palette.length];
          this._fwCol[i * 3] = col.r;
          this._fwCol[i * 3 + 1] = col.g;
          this._fwCol[i * 3 + 2] = col.b;
          this._fwLife[i] = 1.0 + Math.random() * 0.75;
          spawned++;
        }
      }
    }
    this.triggerWave(1.15);
  }

  setMusicPulse(level) {
    this.musicPulse = clamp(level, 0, 1);
  }

  _buildCards() {
    this.cardsGroup = new THREE.Group();
    this.world.add(this.cardsGroup);
    this._texLoader = new THREE.TextureLoader();
    this._cardGeo = new THREE.PlaneGeometry(1.42, 1.72);
  }

  _rebuildCardMeshes() {
    for (const entry of this.cardMeshes) {
      this.cardsGroup.remove(entry.mesh);
      entry.mat.uniforms.uMap.value?.dispose();
      entry.mat.dispose();
    }
    this.cardMeshes = [];

    const total = this.cardsData.length;
    if (total === 0) return;

    const cardAspect = 1.42 / 1.72;
    this.cardsData.forEach((item, idx) => {
      const orbitAngle = (idx / total) * TAU;
      const orbitRadius = 4.6 + (idx % 2) * 0.55;
      const orbitY = ((idx % 3) - 1) * 0.92;

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: null },
          uColorMix: { value: 0 },
          uOpacity: { value: 0 },
          uHighlight: { value: 0 },
          uAspect: { value: cardAspect },
          uTexAspect: { value: cardAspect },
        },
        vertexShader: CARD_VERT,
        fragmentShader: CARD_FRAG,
        transparent: true,
        side: THREE.DoubleSide,
      });

      this._texLoader.load(item.src, (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 4;
        mat.uniforms.uMap.value = tex;
        if (tex.image && tex.image.width && tex.image.height) {
          mat.uniforms.uTexAspect.value = tex.image.width / tex.image.height;
        }
      });

      const mesh = new THREE.Mesh(this._cardGeo, mat);
      mesh.userData = { index: idx };
      this.cardsGroup.add(mesh);
      this.cardMeshes.push({
        mesh,
        mat,
        orbitAngle,
        orbitRadius,
        orbitY,
        colorMix: 0,
        grabMix: 0,
      });
    });
  }

  _revokeCustomUrls() {
    for (const item of this.cardsData) {
      if (item.objectUrl) {
        URL.revokeObjectURL(item.objectUrl);
      }
    }
  }

  addCustomPhotos(files) {
    const valid = Array.from(files || [])
      .filter((f) => f && f.type && f.type.startsWith('image/'))
      .slice(0, 36);
    if (valid.length === 0) return 0;

    this._revokeCustomUrls();
    this.cardsData = valid.map((file, idx) => {
      const url = URL.createObjectURL(file);
      return { id: `custom-${idx}`, src: url, objectUrl: url };
    });
    this.focusedCardIndex = 0;
    this.grabbedCardIndex = -1;
    this._rebuildCardMeshes();
    this.setMode(MODES.NEBULA);
    this.triggerWave(1.1);
    return valid.length;
  }

  clearPhotos() {
    this._revokeCustomUrls();
    this.cardsData = [];
    this.focusedCardIndex = 0;
    this.grabbedCardIndex = -1;
    this._rebuildCardMeshes();
    this.triggerWave(0.9);
  }

  // --- Public control API called by RingInput & UI ---

  setMode(nextMode, { instant = false } = {}) {
    if (!Object.values(MODES).includes(nextMode)) return;
    const changed = this.mode !== nextMode;
    this.mode = nextMode;
    if (nextMode !== MODES.NEBULA) {
      this.grabbedCardIndex = -1;
    }
    if (instant) {
      this._treeWeight = nextMode === MODES.TREE ? 1.0 : 0.0;
      this._nebulaWeight = nextMode === MODES.NEBULA ? 1.0 : 0.0;
      const isWide = window.innerWidth >= 980;
      this.stage.position.x = isWide && this.hudVisible && this.grabbedCardIndex < 0 ? 1.55 : 0.0;
      this.camera.position.z = nextMode === MODES.RING ? 9.6 : nextMode === MODES.NEBULA ? 12.6 : 12.2;
      this.camera.position.y = nextMode === MODES.TREE ? 0.68 : 0.35;
      return;
    }
    if (changed) {
      this.triggerWave(1.15);
      this.spawnSparks(1.1, nextMode === MODES.NEBULA ? 0.2 : -0.6);
    }
  }

  toggleScatter() {
    if (this.mode === MODES.RING) {
      this.setMode(MODES.TREE);
    } else if (this.mode === MODES.TREE) {
      this.setMode(MODES.NEBULA);
    } else {
      this.setMode(MODES.TREE);
    }
  }

  setTheme(theme, { instant = false } = {}) {
    if (theme === 'frost') theme = THEMES.MONO;
    if (theme === 'emerald') theme = THEMES.HOLIDAY;
    this.theme = THEME_ORDER.includes(theme) ? theme : THEMES.HOLIDAY;
    if (instant) {
      this._themeW.set(
        this.theme === THEMES.HOLIDAY ? 1 : 0,
        this.theme === THEMES.ROSE ? 1 : 0,
        this.theme === THEMES.MONO ? 1 : 0,
      );
      return;
    }
    this.triggerWave(0.95);
  }

  cycleTheme() {
    const idx = THEME_ORDER.indexOf(this.theme);
    const next = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
    this.setTheme(next);
    return this.theme;
  }

  setHudVisible(visible) {
    this.hudVisible = visible;
  }

  addSpin(deltaVelocity) {
    if (this.followActive) {
      this.manualYawOffset += deltaVelocity * 0.28;
      return;
    }
    this.spinVelocity = clamp(this.spinVelocity + deltaVelocity, -3.4, 3.4);
  }

  setFollowPose(yawRad, pitchRad, rollRad) {
    this.followActive = true;
    this.targetFollowYaw = yawRad;
    this.targetPitch = clamp(pitchRad, -0.52, 0.52);
    this.targetRoll = clamp(rollRad, -0.45, 0.45);
  }

  setFollowActive(active) {
    this.followActive = Boolean(active);
    if (active) {
      this.manualYawOffset = 0;
      this.spinVelocity = 0;
    }
  }

  setTilt(pitchRad, rollRad) {
    this.targetPitch = clamp(pitchRad, -0.58, 0.58);
    this.targetRoll = clamp(rollRad, -0.45, 0.45);
  }

  setVoiceLevel(rms, peak = 0) {
    // Boost real wearable mic levels (typically 0.01..0.12 RMS) with a smooth perceptual curve
    const raw = Math.max(rms * 11.5, peak * 3.8);
    const boosted = raw > 0.06 ? Math.pow(clamp(raw, 0, 1.4), 0.72) : 0;
    this.targetVoice = Math.max(this.targetVoice * 0.75, clamp(boosted, 0, 1.4));
    if (this.targetVoice > 0.16) {
      this.spawnSparks(Math.max(0.55, this.targetVoice), (Math.random() - 0.3) * 3.0);
    }
  }

  triggerWave(amplitude = 1.1) {
    this.wavePhase = -0.15;
    this.waveAmp = Math.max(this.waveAmp, amplitude);
    this.spawnSparks(amplitude * 0.9, -1.2);
  }

  toggleGrabFocusedCard() {
    if (this.mode !== MODES.NEBULA) {
      if (this.mode === MODES.RING) this.setMode(MODES.TREE);
      else this.triggerWave(1.25);
      return null;
    }
    if (this.cardsData.length === 0) {
      this.launchFirework(2);
      return null;
    }
    if (this.grabbedCardIndex >= 0) {
      this.grabbedCardIndex = -1;
      return null;
    }
    this.grabbedCardIndex = this.focusedCardIndex;
    this.spawnSparks(0.75, 0.2);
    return this.cardsData[this.grabbedCardIndex];
  }

  stepCardFocus(delta) {
    if (this.mode !== MODES.NEBULA || this.cardsData.length === 0) return;
    const n = this.cardsData.length;
    this.focusedCardIndex = (this.focusedCardIndex + delta + n) % n;
    if (this.grabbedCardIndex >= 0) {
      this.grabbedCardIndex = this.focusedCardIndex;
    } else {
      this.addSpin(-delta * 0.65);
    }
  }

  pickCardAtPointer(ndcX, ndcY) {
    if (this.mode !== MODES.NEBULA || this.cardMeshes.length === 0) return false;
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);
    const hits = raycaster.intersectObjects(this.cardMeshes.map((c) => c.mesh), false);
    if (hits.length > 0) {
      const idx = hits[0].object.userData?.index;
      if (idx === undefined) return false;
      if (this.grabbedCardIndex === idx) {
        this.grabbedCardIndex = -1;
      } else {
        this.focusedCardIndex = idx;
        this.grabbedCardIndex = idx;
      }
      return true;
    }
    if (this.grabbedCardIndex >= 0) {
      this.grabbedCardIndex = -1;
      return true;
    }
    return false;
  }

  _blendThemeColor(out, emHex, rsHex, frHex) {
    const w = this._themeW;
    const c1 = this._tmpColor.setHex(emHex);
    const c2 = this._tmpColor2.setHex(rsHex);
    const c3 = this._tmpColor3.setHex(frHex);
    out.setRGB(
      c1.r * w.x + c2.r * w.y + c3.r * w.z,
      c1.g * w.x + c2.g * w.y + c3.g * w.z,
      c1.b * w.x + c2.b * w.y + c3.b * w.z,
    );
    return out;
  }

  _resize() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);

    const pr = this.renderer.getPixelRatio();
    if (this.particleMat) this.particleMat.uniforms.uPixelRatio.value = pr;
    if (this.sparkleMat) this.sparkleMat.uniforms.uPixelRatio.value = pr;
    if (this.snowMat) this.snowMat.uniforms.uPixelRatio.value = pr;
    if (this.floorRingsMat) this.floorRingsMat.uniforms.uPixelRatio.value = pr;
    if (this.starfieldMat) this.starfieldMat.uniforms.uPixelRatio.value = pr;
  }

  _animate = () => {
    if (this._disposed) return;
    requestAnimationFrame(this._animate);

    const now = performance.now();
    if (this.onFrame) this.onFrame(now);
    const dt = Math.min((now - this._lastFrameTime) / 1000, 0.05);
    this._lastFrameTime = now;
    this._elapsed += dt;
    const t = this._elapsed;

    // 1. Smoothly interpolate morph weights & 3-theme blend vector
    const goalTree = this.mode === MODES.TREE ? 1.0 : 0.0;
    const goalNebula = this.mode === MODES.NEBULA ? 1.0 : 0.0;
    const goalEm = this.theme === THEMES.HOLIDAY ? 1.0 : 0.0;
    const goalRs = this.theme === THEMES.ROSE ? 1.0 : 0.0;
    const goalFr = this.theme === THEMES.MONO ? 1.0 : 0.0;

    const morphRate = 1.0 - Math.exp(-dt * 2.8);
    const themeRate = 1.0 - Math.exp(-dt * 4.2);
    this._treeWeight += (goalTree - this._treeWeight) * morphRate;
    this._nebulaWeight += (goalNebula - this._nebulaWeight) * morphRate;
    this._themeW.x += (goalEm - this._themeW.x) * themeRate;
    this._themeW.y += (goalRs - this._themeW.y) * themeRate;
    this._themeW.z += (goalFr - this._themeW.z) * themeRate;
    const wSum = this._themeW.x + this._themeW.y + this._themeW.z || 1;
    this._themeW.divideScalar(wSum);

    const treeOrNeb = clamp(this._treeWeight + this._nebulaWeight, 0, 1);
    const ringWeight = clamp(1.0 - treeOrNeb, 0, 1);

    // 2. Cinema-gimbal spring follow
    if (this.followActive) {
      const springStep = (cur, target, vel, omega) => {
        const exp = Math.exp(-omega * dt);
        const diff = cur - target;
        const temp = (vel + omega * diff) * dt;
        const nextVel = (vel - omega * temp) * exp;
        const nextVal = target + (diff + temp) * exp;
        return [nextVal, nextVel];
      };
      const goalYaw = this.targetFollowYaw + this.manualYawOffset;
      [this.spinYaw, this._yawSpringVel] = springStep(this.spinYaw, goalYaw, this._yawSpringVel, 8.5);
      [this.currentPitch, this._pitchSpringVel] = springStep(
        this.currentPitch,
        this.targetPitch,
        this._pitchSpringVel,
        6.5,
      );
      [this.currentRoll, this._rollSpringVel] = springStep(
        this.currentRoll,
        this.targetRoll,
        this._rollSpringVel,
        6.5,
      );
    } else {
      const baseDrift = this.mode === MODES.RING ? 0.24 : this.grabbedCardIndex >= 0 ? 0.04 : 0.14;
      this.spinVelocity += (baseDrift - this.spinVelocity) * (1.0 - Math.exp(-dt * 2.4));
      this.spinYaw += this.spinVelocity * dt;
      this.currentPitch += (this.targetPitch - this.currentPitch) * (1.0 - Math.exp(-dt * 5.0));
      this.currentRoll += (this.targetRoll - this.currentRoll) * (1.0 - Math.exp(-dt * 5.0));
    }

    const isWide = window.innerWidth >= 980;
    const goalStageX = isWide && this.hudVisible && this.grabbedCardIndex < 0 ? 1.55 : 0.0;
    this.stage.position.x += (goalStageX - this.stage.position.x) * (1.0 - Math.exp(-dt * 4.0));

    const goalCamZ = this.mode === MODES.RING ? 9.6 : this.mode === MODES.NEBULA ? 12.6 : 12.2;
    const goalCamY = (this.mode === MODES.TREE ? 0.68 : 0.35) + this.currentPitch * 2.2;
    this.camera.position.z += (goalCamZ - this.camera.position.z) * (1.0 - Math.exp(-dt * 3.0));
    this.camera.position.y += (goalCamY - this.camera.position.y) * (1.0 - Math.exp(-dt * 4.5));
    this.camera.lookAt(0, 0.14, 0);

    this.world.rotation.y = this.spinYaw;
    this.world.rotation.x = this.currentPitch * 0.24;
    this.world.rotation.z = -this.currentRoll * 0.18;

    // 3. Voice & wave dynamics
    this.voiceLevel += (this.targetVoice - this.voiceLevel) * (1.0 - Math.exp(-dt * 12.0));
    this.targetVoice *= Math.exp(-dt * 3.8);

    if (this.waveAmp > 0.005) {
      this.wavePhase += dt * 1.05;
      if (this.wavePhase > 1.35) {
        this.waveAmp *= Math.exp(-dt * 5.0);
      }
    } else {
      this.waveAmp = 0;
    }

    // 4. Deep polar night sky & animated aurora backdrop (pure #121212 in RING mode)
    const skyBg = this._blendThemeColor(this.scene.background, 0x060b12, 0x08050c, 0x060913);
    skyBg.lerp(this._bgRing, ringWeight);
    this.scene.fog.color.copy(skyBg);

    this.auroraMat.uniforms.uTime.value = t;
    const auroraStrength = (0.44 * this._themeW.x + 0.18 * this._themeW.y + 0.46 * this._themeW.z) * treeOrNeb;
    this.auroraMat.uniforms.uOpacity.value = auroraStrength;
    this._blendThemeColor(this.auroraMat.uniforms.uColorA.value, 0x1ca88a, 0x7c4470, 0x209c96);
    this._blendThemeColor(this.auroraMat.uniforms.uColorB.value, 0x4b4aa4, 0x443272, 0x6a3ea6);

    this.starfieldMat.uniforms.uTime.value = t;
    this.starfieldMat.uniforms.uVisibility.value = smoothstep(0.08, 0.85, treeOrNeb);

    // 5. Update Layer 1 (Depth-buffered pine needles + Ring) & Layer 2 (Additive sparkles + ribbon stardust)
    if (this.particleMat) {
      const wantNebBlend = this._nebulaWeight > 0.25;
      if (this.particleMat.depthWrite === wantNebBlend) {
        this.particleMat.depthWrite = !wantNebBlend;
        this.particleMat.blending = wantNebBlend ? THREE.AdditiveBlending : THREE.NormalBlending;
        this.particleMat.needsUpdate = true;
      }
      const u = this.particleMat.uniforms;
      u.uTime.value = t;
      u.uTreeWeight.value = this._treeWeight;
      u.uNebulaWeight.value = this._nebulaWeight;
      u.uThemeWeights.value.copy(this._themeW);
      u.uVoice.value = this.voiceLevel;
      u.uWavePhase.value = this.wavePhase;
      u.uWaveAmp.value = this.waveAmp;
    }
    if (this.sparkleMat) {
      const su = this.sparkleMat.uniforms;
      su.uTime.value = t;
      su.uTreeWeight.value = this._treeWeight;
      su.uNebulaWeight.value = this._nebulaWeight;
      su.uThemeWeights.value.copy(this._themeW);
      su.uVoice.value = this.voiceLevel;
      su.uWavePhase.value = this.wavePhase;
      su.uWaveAmp.value = this.waveAmp;
    }

    // 6. Update continuous glowing spiral ribbon
    const ribbonReveal = smoothstep(0.20, 0.94, this._treeWeight);
    // Warm golden ribbon in Emerald (Screenshot 3), subtle delicate pearl shimmer in Rose (Screenshot 2), crisp glacial ribbon in Frost (Screenshot 4)
    const ribbonThemeAlpha = 0.95 * this._themeW.x + 0.14 * this._themeW.y + 1.0 * this._themeW.z;
    const updateRibbonMat = (mat, mult) => {
      mat.uniforms.uTime.value = t;
      mat.uniforms.uReveal.value = ribbonReveal;
      mat.uniforms.uOpacity.value = ribbonReveal * ribbonThemeAlpha * mult;
      mat.uniforms.uWavePhase.value = this.wavePhase;
      mat.uniforms.uWaveAmp.value = this.waveAmp;
      mat.uniforms.uVoice.value = this.voiceLevel;
      this._blendThemeColor(mat.uniforms.uColorA.value, 0xf2a830, 0xffbcd4, 0x9ed4ff);
      this._blendThemeColor(mat.uniforms.uColorB.value, 0xffe49c, 0xfff0f5, 0xf4faff);
    };
    updateRibbonMat(this.ribbonCoreMat, 0.95);
    updateRibbonMat(this.ribbonAuraMat, 0.28);
    this.ribbonGroup.visible = ribbonReveal > 0.01;

    // 7. Update concentric glowing floor galaxy rings & base glow
    const floorVis = smoothstep(0.15, 0.90, this._treeWeight) + this._nebulaWeight * 0.35;
    this.floorRingsMat.uniforms.uTime.value = t;
    this.floorRingsMat.uniforms.uVisibility.value = floorVis;
    this.floorRingsMat.uniforms.uExpand.value = this._nebulaWeight;
    this.floorRingsMat.uniforms.uVoice.value = this.voiceLevel;
    this._blendThemeColor(this.floorRingsMat.uniforms.uColorInner.value, 0xfff2d2, 0xffe6f0, 0xf0f8ff);
    this._blendThemeColor(this.floorRingsMat.uniforms.uColorOuter.value, 0xa8e6da, 0xe0b2ca, 0x94c2f2);

    this.floorGlow.material.opacity =
      (0.18 + 0.12 * this._themeW.y) * this._treeWeight + 0.06 * ringWeight;
    this._blendThemeColor(this.floorGlow.material.color, 0xffdfaa, 0xffd2e4, 0xc8e4ff);

    // 7b. Update obsidian-ice reflective mirror floor
    this.iceFloorMat.uniforms.uTime.value = t;
    this.iceFloorMat.uniforms.uVisibility.value = floorVis * 0.85;
    this.iceFloorMat.uniforms.uPulse.value = this.musicPulse * 0.65 + this.voiceLevel * 0.5 + this.waveAmp * 0.4;
    this._blendThemeColor(this.iceFloorMat.uniforms.uColorA.value, 0x1c9b78, 0x9e4b76, 0x3b86d6);
    this._blendThemeColor(this.iceFloorMat.uniforms.uColorB.value, 0xffe096, 0xffd2e6, 0xc4e6ff);

    // 8. Update 5-point faceted crystalline star topper (explicitly hidden in RING mode!)
    const starVis = smoothstep(0.28, 0.95, this._treeWeight);
    this.starGroup.visible = starVis > 0.01;
    if (this.starGroup.visible) {
      const starScale = starVis * (1.0 + this.voiceLevel * 0.35 + this.waveAmp * 0.2 + this.musicPulse * 0.16);
      this.starGroup.scale.setScalar(starScale);
      this.starGroup.position.y = 3.74 + Math.sin(t * 1.9) * 0.045;
      this.starMesh.rotation.y = t * 0.72;
      this.starOutline.rotation.y = t * 0.72;

      this._blendThemeColor(this.starMat.color, 0xfff2cc, 0xfff4f8, 0xf2f8ff);
      this._blendThemeColor(this.starMat.emissive, 0xffcf6e, 0xffc8dc, 0xb8dcff);
      this.starMat.emissiveIntensity =
        1.48 + Math.sin(t * 3.0) * 0.22 + this.voiceLevel * 1.5 + this.waveAmp * 0.85 + this.musicPulse * 0.75;
      this._blendThemeColor(this.starOutlineMat.color, 0xfff4d4, 0xfff0f6, 0xeaf6ff);
      this._blendThemeColor(this.starHalo.material.color, 0xffe8b4, 0xffe0ec, 0xdcf0ff);
      this.starHalo.material.opacity = starVis * (0.82 + Math.sin(t * 2.4) * 0.12 + this.voiceLevel * 0.22 + this.musicPulse * 0.18);
      this.starHalo.scale.setScalar(2.85 + this.voiceLevel * 1.2 + this.musicPulse * 0.55);
    }

    // 9. Update Floating Custom Photos (when user uploads local images)
    this._updateCards(dt, t);

    // 10. Update Snow, Wish Sparks, Butterflies & Fireworks
    this.snowMat.uniforms.uTime.value = t;
    this.snowMat.uniforms.uWindX.value = this.currentRoll * 2.2;
    this._updateSparks(dt);
    this._updateButterflies(dt, t, treeOrNeb);
    this._updateFireworks(dt);

    // 12. Dynamic Lights & Bloom
    this.coreLight.intensity = 1.6 + this.voiceLevel * 2.8 + this.waveAmp * 1.2 + this.musicPulse * 0.7;
    this._blendThemeColor(this.coreLight.color, 0xffd996, 0xffc8dc, 0xb8dcff);
    this.topLight.intensity = (2.8 + this.voiceLevel * 2.2 + this.musicPulse * 0.9) * starVis;
    this._blendThemeColor(this.topLight.color, 0xfff0cc, 0xffe6f0, 0xdceeff);

    const baseBloom = 0.40 * this._themeW.x + 0.48 * this._themeW.y + 0.44 * this._themeW.z;
    this.bloomPass.strength =
      THREE.MathUtils.lerp(0.26, baseBloom, treeOrNeb) + this.voiceLevel * 0.22 + this.waveAmp * 0.14 + this.musicPulse * 0.08;

    this.composer.render();
  };

  _updateButterflies(dt, t, treeOrNeb) {
    const vis = smoothstep(0.25, 0.95, treeOrNeb);
    this.butterfliesGroup.visible = vis > 0.01;
    if (!this.butterfliesGroup.visible) return;

    const excitement = 1.0 + this.voiceLevel * 1.6 + this.waveAmp * 0.9 + this.musicPulse * 0.4;
    this.butterflyMat.uniforms.uTime.value = t * (1.0 + this.voiceLevel * 0.35);
    this.butterflyMat.uniforms.uVisibility.value = vis;
    this._blendThemeColor(this.butterflyMat.uniforms.uColorA.value, 0xffe08a, 0xffb8d8, 0x9ce4ff);
    this._blendThemeColor(this.butterflyMat.uniforms.uColorB.value, 0x62f5cc, 0xfff0c8, 0xe8d4ff);

    for (const b of this._butterflies) {
      b.angle += dt * b.speed * excitement;
      const y = b.baseY + Math.sin(t * b.bobFreq + b.phase) * b.bobAmp + this.voiceLevel * 0.45;
      const hNorm = clamp((y + 3.2) / 6.7, 0, 1);
      const treeR = 2.85 * Math.pow(1.0 - hNorm, 0.9) + b.radiusPad + this._nebulaWeight * 1.8;
      const x = Math.cos(b.angle) * treeR;
      const z = Math.sin(b.angle) * treeR;
      b.mesh.position.set(x, y, z);
      // Face tangent direction along helical orbit
      b.mesh.rotation.set(0.35, -b.angle, Math.sin(t * 2.2 + b.phase) * 0.25);
    }
  }

  _updateFireworks(dt) {
    let dirty = false;
    const drag = Math.exp(-dt * 1.65);
    for (let i = 0; i < this._fwCount; i++) {
      if (this._fwLife[i] > 0) {
        dirty = true;
        this._fwLife[i] -= dt;
        if (this._fwLife[i] <= 0) {
          this._fwPos[i * 3 + 1] = -999;
        } else {
          this._fwVel[i * 3] *= drag;
          this._fwVel[i * 3 + 1] = this._fwVel[i * 3 + 1] * drag - 1.85 * dt;
          this._fwVel[i * 3 + 2] *= drag;
          this._fwPos[i * 3] += this._fwVel[i * 3] * dt;
          this._fwPos[i * 3 + 1] += this._fwVel[i * 3 + 1] * dt;
          this._fwPos[i * 3 + 2] += this._fwVel[i * 3 + 2] * dt;
        }
      }
    }
    if (dirty) {
      this.fireworks.geometry.attributes.position.needsUpdate = true;
      this.fireworks.geometry.attributes.color.needsUpdate = true;
    }
  }

  _updateCards(dt, t) {
    const nebVis = smoothstep(0.18, 0.94, this._nebulaWeight);
    this.cardsGroup.visible = nebVis > 0.005 && this.cardMeshes.length > 0;
    if (!this.cardsGroup.visible) return;

    let bestIdx = this.focusedCardIndex;
    let bestZ = -Infinity;
    const worldPos = new THREE.Vector3();

    if (this.grabbedCardIndex < 0) {
      for (let i = 0; i < this.cardMeshes.length; i++) {
        const c = this.cardMeshes[i];
        worldPos.set(
          Math.cos(c.orbitAngle) * c.orbitRadius,
          c.orbitY,
          Math.sin(c.orbitAngle) * c.orbitRadius,
        );
        this.world.localToWorld(worldPos);
        if (worldPos.z > bestZ) {
          bestZ = worldPos.z;
          bestIdx = i;
        }
      }
      this.focusedCardIndex = bestIdx;
    }

    const heroOffsetX = window.innerWidth >= 980 && this.hudVisible ? 0.65 : 0.0;
    const camForward = new THREE.Vector3(heroOffsetX, 0.12, -5.65)
      .applyQuaternion(this.camera.quaternion)
      .add(this.camera.position);
    const heroLocalPos = this.world.worldToLocal(camForward.clone());

    const invWorldQuat = this.world.getWorldQuaternion(new THREE.Quaternion()).invert();
    const faceCamQuat = invWorldQuat.clone().multiply(this.camera.quaternion);
    const colorRate = dt / 0.35;

    for (let i = 0; i < this.cardMeshes.length; i++) {
      const c = this.cardMeshes[i];
      const isGrabbed = i === this.grabbedCardIndex;
      const isFocused = i === this.focusedCardIndex;

      const orbitX = Math.cos(c.orbitAngle) * c.orbitRadius;
      const orbitY = c.orbitY + Math.sin(t * 1.1 + i * 0.8) * 0.16;
      const orbitZ = Math.sin(c.orbitAngle) * c.orbitRadius;

      const goalGrab = isGrabbed ? 1.0 : 0.0;
      c.grabMix += (goalGrab - c.grabMix) * (1.0 - Math.exp(-dt * 7.5));

      c.mesh.position.set(
        THREE.MathUtils.lerp(orbitX, heroLocalPos.x, c.grabMix),
        THREE.MathUtils.lerp(orbitY, heroLocalPos.y, c.grabMix),
        THREE.MathUtils.lerp(orbitZ, heroLocalPos.z, c.grabMix),
      );

      c.mesh.lookAt(this.camera.position);
      if (c.grabMix > 0.01) {
        c.mesh.quaternion.slerp(faceCamQuat, c.grabMix);
      }

      const focusScale = isFocused && this.grabbedCardIndex < 0 ? 1.14 : 1.0;
      const grabScale = THREE.MathUtils.lerp(focusScale, 1.52, c.grabMix);
      const dimOthers = this.grabbedCardIndex >= 0 && !isGrabbed ? 0.45 : 1.0;
      c.mesh.scale.setScalar(Math.max(0.001, nebVis * grabScale));

      const goalColor = isGrabbed ? 1.0 : isFocused ? 0.72 : 0.0;
      if (c.colorMix < goalColor) c.colorMix = Math.min(goalColor, c.colorMix + colorRate);
      else c.colorMix = Math.max(goalColor, c.colorMix - colorRate);

      c.mat.uniforms.uColorMix.value = c.colorMix;
      c.mat.uniforms.uHighlight.value = isGrabbed ? 1.0 : isFocused ? 0.55 : 0.0;
      c.mat.uniforms.uOpacity.value = nebVis * dimOthers;
      c.mesh.renderOrder = isGrabbed ? 20 : 0;
      c.mat.depthTest = !isGrabbed;
    }
  }

  _updateSparks(dt) {
    let dirty = false;
    for (let i = 0; i < this._sparkCount; i++) {
      if (this._sparkLife[i] > 0) {
        dirty = true;
        this._sparkLife[i] = Math.max(0, this._sparkLife[i] - dt);
        this._sparkPos[i * 3] += this._sparkVel[i * 3] * dt;
        this._sparkPos[i * 3 + 1] += this._sparkVel[i * 3 + 1] * dt;
        this._sparkPos[i * 3 + 2] += this._sparkVel[i * 3 + 2] * dt;
        this._sparkVel[i * 3] *= Math.exp(-dt * 1.4);
        this._sparkVel[i * 3 + 1] -= 0.9 * dt;
        this._sparkVel[i * 3 + 2] *= Math.exp(-dt * 1.4);
        if (this._sparkLife[i] <= 0) {
          this._sparkPos[i * 3 + 1] = -999;
        }
      } else if (this._sparkPos[i * 3 + 1] > -500) {
        this._sparkPos[i * 3 + 1] = -999;
        dirty = true;
      }
    }
    if (dirty) {
      this.sparks.geometry.attributes.position.needsUpdate = true;
    }
    this._blendThemeColor(this._sparkMat.color, 0xffe6b0, 0xffe0ee, 0xe4f4ff);
  }

  dispose() {
    this._disposed = true;
    window.removeEventListener('resize', this._onResize);
    this.renderer.dispose();
  }
}
