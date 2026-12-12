import * as THREE from 'three';
import type { BiomeId, GameModeId } from '../types/game';

export const PLAYABLE_RADIUS = 72;
export const TERRAIN_SIZE = 280;
export const TERRAIN_SEGMENTS = 96;

function hash2D(x: number, z: number): number {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Deterministic low-poly terrain heightfield.
 * - Keeps the spawn clearing (near origin) gently contoured and walkable.
 * - Creates a natural creek valley in Autumn or dramatic alpine ridges in Winter.
 * - Rises smoothly into impassable perimeter mountains beyond PLAYABLE_RADIUS
 *   so outdoor worlds never end in artificial walls or floating slabs.
 */
export function groundHeightAt(x: number, z: number, biome: BiomeId, mode: GameModeId): number {
  const dist = Math.hypot(x, z);

  // Flattened shooting lane corridor in Archery Range mode (looking along -Z)
  let rangeFlat = 0;
  if (mode === 'range' && Math.abs(x) < 26 && z < 14 && z > -70) {
    const edgeX = THREE.MathUtils.smoothstep(Math.abs(x), 18, 26);
    const edgeZ = z > 6 ? THREE.MathUtils.smoothstep(z, 6, 14) : z < -58 ? THREE.MathUtils.smoothstep(-z, 58, 70) : 0;
    rangeFlat = 1 - Math.max(edgeX, edgeZ);
  }

  // Spawn overlook terrace for Predator Defense Waves
  let waveTerrace = 0;
  if (mode === 'waves' && dist < 16) {
    waveTerrace = (1 - THREE.MathUtils.smoothstep(dist, 7, 16)) * 2.4;
  }

  // Rolling natural undulations
  let h = 0;
  if (biome === 'autumn') {
    h =
      Math.sin(x * 0.045) * Math.cos(z * 0.04) * 2.2 +
      Math.sin(x * 0.095 + 1.2) * Math.sin(z * 0.085 - 0.6) * 0.95 +
      Math.cos((x + z) * 0.025) * 1.4;

    // Gentle creek bed winding east-west around z = -26
    const creekCenterZ = -26 + Math.sin(x * 0.06) * 8;
    const distCreek = Math.abs(z - creekCenterZ);
    if (distCreek < 9) {
      const dip = (1 - THREE.MathUtils.smoothstep(distCreek, 2.5, 9)) * 1.85;
      h -= dip;
    }
  } else {
    // Winter Alpine Ridge: steeper crags and higher elevation contours
    h =
      Math.sin(x * 0.052 + 0.5) * Math.cos(z * 0.048 - 0.3) * 3.6 +
      Math.cos(x * 0.11 - z * 0.09) * 1.35 +
      Math.sin((x - z) * 0.032) * 2.1;

    // Frozen alpine tarn depression around (20, -28)
    const distTarn = Math.hypot(x - 20, z + 28);
    if (distTarn < 14) {
      const dip = (1 - THREE.MathUtils.smoothstep(distTarn, 6, 14)) * 2.6;
      h -= dip;
    }
  }

  // Flatten center spawn slightly so the player starts on level footing
  const spawnCalm = 1 - THREE.MathUtils.smoothstep(dist, 3, 14);
  h *= 1 - spawnCalm * 0.72;

  // Apply range flattening or wave overlook terrace
  if (rangeFlat > 0) {
    h = THREE.MathUtils.lerp(h, 0.15, rangeFlat);
  }
  h += waveTerrace;

  // Dramatic natural perimeter mountain ring beyond playable area
  if (dist > PLAYABLE_RADIUS - 4) {
    const rimT = THREE.MathUtils.clamp((dist - (PLAYABLE_RADIUS - 4)) / 56, 0, 1);
    const jagged =
      0.7 +
      0.45 * Math.sin(Math.atan2(z, x) * 7 + 0.6) +
      0.28 * Math.cos(Math.atan2(z, x) * 13 - 1.1);
    const peakHeight = biome === 'winter' ? 42 : 28;
    h += rimT * rimT * peakHeight * jagged;
  }

  return h;
}

export function createTerrainMesh(biome: BiomeId, mode: GameModeId): THREE.Mesh {
  const baseGeo = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, TERRAIN_SEGMENTS, TERRAIN_SEGMENTS);
  baseGeo.rotateX(-Math.PI / 2);

  // Convert to non-indexed so every triangle gets crisp low-poly flat shading
  const geo = baseGeo.toNonIndexed();
  baseGeo.dispose();

  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const count = posAttr.count;
  const colors = new Float32Array(count * 3);

  // First pass: apply heightfield with tiny deterministic micro-facet jitter outside spawn
  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const y = groundHeightAt(x, z, biome, mode);
    posAttr.setY(i, y);
  }

  geo.computeVertexNormals();
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;

  const cGrassA = new THREE.Color(biome === 'autumn' ? '#58693A' : '#DCE7F2');
  const cGrassB = new THREE.Color(biome === 'autumn' ? '#7E6434' : '#C5D6E8');
  const cPineFloor = new THREE.Color(biome === 'autumn' ? '#494E2C' : '#A9BFD6');
  const cRock = new THREE.Color(biome === 'autumn' ? '#635C54' : '#586472');
  const cPeak = new THREE.Color(biome === 'autumn' ? '#8B7963' : '#EEF5FC');
  const cCreekBed = new THREE.Color(biome === 'autumn' ? '#4A4336' : '#7BA0BD');
  const tmpColor = new THREE.Color();

  // Color per triangle face (every 3 vertices share one faceted tint)
  for (let i = 0; i < count; i += 3) {
    const cx = (posAttr.getX(i) + posAttr.getX(i + 1) + posAttr.getX(i + 2)) / 3;
    const cy = (posAttr.getY(i) + posAttr.getY(i + 1) + posAttr.getY(i + 2)) / 3;
    const cz = (posAttr.getZ(i) + posAttr.getZ(i + 1) + posAttr.getZ(i + 2)) / 3;
    const ny = normAttr.getY(i);
    const n = hash2D(Math.floor(cx * 0.4), Math.floor(cz * 0.4));

    if (biome === 'autumn') {
      if (cy < -1.1) {
        tmpColor.copy(cCreekBed).lerp(cGrassB, 0.25 * n);
      } else if (ny < 0.78 || cy > 8.5) {
        tmpColor.copy(cRock).lerp(cPeak, THREE.MathUtils.clamp((cy - 7) / 18, 0, 0.7));
      } else {
        const patch = Math.sin(cx * 0.06) * Math.cos(cz * 0.06) * 0.5 + 0.5;
        tmpColor.copy(cGrassA).lerp(cGrassB, patch * 0.75 + n * 0.25);
        if (n > 0.72) tmpColor.lerp(cPineFloor, 0.45);
      }
    } else {
      if (cy < -1.3) {
        tmpColor.copy(cCreekBed).lerp(cGrassA, 0.35);
      } else if (ny < 0.76) {
        tmpColor.copy(cRock).lerp(cGrassB, 0.22 * n);
      } else if (cy > 12) {
        tmpColor.copy(cPeak).lerp(cGrassA, 0.2 * n);
      } else {
        const drift = Math.sin(cx * 0.05 + cz * 0.04) * 0.5 + 0.5;
        tmpColor.copy(cGrassA).lerp(cGrassB, drift * 0.6 + n * 0.25);
        if (n > 0.78) tmpColor.lerp(cPineFloor, 0.35);
      }
    }

    // Slight facet brightness jitter for handcrafted low-poly crispness
    const facetBoost = 0.94 + n * 0.12;
    tmpColor.multiplyScalar(facetBoost);

    for (let k = 0; k < 3; k++) {
      colors[(i + k) * 3] = tmpColor.r;
      colors[(i + k) * 3 + 1] = tmpColor.g;
      colors[(i + k) * 3 + 2] = tmpColor.b;
    }
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: biome === 'winter' ? 0.72 : 0.92,
    metalness: 0.02,
    flatShading: true,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}
