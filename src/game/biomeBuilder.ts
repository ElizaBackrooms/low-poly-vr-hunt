import * as THREE from 'three';
import type { BiomeId, GameModeId } from '../types/game';
import { groundHeightAt, PLAYABLE_RADIUS } from './terrain';

export interface RangeTargetRig {
  id: string;
  group: THREE.Group;
  centerMesh: THREE.Object3D;
  radius: number;
  distanceM: number;
  isMoving: boolean;
  baseX: number;
  baseZ: number;
  travelHalfWidth: number;
  speed: number;
  phase: number;
  label: string;
}

export interface WorldHandles {
  root: THREE.Group;
  ambientParticles: THREE.Points;
  particleVelocities: Float32Array;
  windFlags: THREE.Mesh[];
  rangeTargets: RangeTargetRig[];
  treeColliders: Array<{ x: number; z: number; r: number }>;
  dispose: () => void;
}

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Procedural low-poly sky dome with warm/cool horizon gradient (zero external HDR/PNG dependencies)
 */
function createSkyDome(biome: BiomeId): THREE.Mesh {
  const geo = new THREE.SphereGeometry(220, 24, 16);
  const topColor = new THREE.Color(biome === 'autumn' ? '#2A4D73' : '#1E3554');
  const midColor = new THREE.Color(biome === 'autumn' ? '#C98A55' : '#7E9EB8');
  const horizonColor = new THREE.Color(biome === 'autumn' ? '#F3C583' : '#CADAE8');
  const sunDir = biome === 'autumn' ? new THREE.Vector3(0.58, 0.28, -0.76).normalize() : new THREE.Vector3(-0.45, 0.36, -0.82).normalize();
  const sunColor = new THREE.Color(biome === 'autumn' ? '#FFF1C2' : '#FFFFFF');

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: topColor },
      uMid: { value: midColor },
      uHorizon: { value: horizonColor },
      uSunDir: { value: sunDir },
      uSunColor: { value: sunColor },
    },
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float h = clamp(d.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.25, h));
        col = mix(col, uTop, smoothstep(0.22, 0.78, h));
        float sunAmt = max(dot(d, uSunDir), 0.0);
        col += uSunColor * pow(sunAmt, 42.0) * 0.75;
        col += uSunColor * pow(sunAmt, 6.0) * 0.16;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const dome = new THREE.Mesh(geo, mat);
  dome.renderOrder = -10;
  return dome;
}

/**
 * Composite 7-part wooden hunting lookout stand / overlook deck grounded flush on terrain.
 */
function createHuntingStand(x: number, z: number, biome: BiomeId, mode: GameModeId): THREE.Group {
  const group = new THREE.Group();
  const y = groundHeightAt(x, z, biome, mode);
  group.position.set(x, y, z);

  const woodDark = new THREE.MeshStandardMaterial({ color: '#5A3E28', roughness: 0.88, flatShading: true });
  const woodLight = new THREE.MeshStandardMaterial({ color: '#8A6340', roughness: 0.82, flatShading: true });
  const roofMat = new THREE.MeshStandardMaterial({
    color: biome === 'winter' ? '#DCE7F2' : '#4E3929',
    roughness: biome === 'winter' ? 0.65 : 0.9,
    flatShading: true,
  });

  // 4 corner posts
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 3.2, 6);
  const offsets = [
    [-1.6, -1.6],
    [1.6, -1.6],
    [-1.6, 1.6],
    [1.6, 1.6],
  ];
  for (const [px, pz] of offsets) {
    const post = new THREE.Mesh(postGeo, woodDark);
    post.position.set(px, 1.6, pz);
    post.castShadow = true;
    post.receiveShadow = true;
    group.add(post);
  }

  // Plank floor deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.18, 3.8), woodLight);
  deck.position.y = 0.25;
  deck.receiveShadow = true;
  group.add(deck);

  // Chest-high front & side railings
  const railFront = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.14, 0.14), woodLight);
  railFront.position.set(0, 1.2, -1.6);
  group.add(railFront);

  const railLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.5), woodLight);
  railLeft.position.set(-1.6, 1.2, 0);
  group.add(railLeft);

  const railRight = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 3.5), woodLight);
  railRight.position.set(1.6, 1.2, 0);
  group.add(railRight);

  // Pitched timber roof canopy
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.15, 1.25, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 3.65;
  roof.castShadow = true;
  group.add(roof);

  return group;
}

/**
 * Wind indicator stake with fluttering cloth pennant so Realistic wind is readable diegetically.
 */
function createWindStake(x: number, z: number, biome: BiomeId, mode: GameModeId): { group: THREE.Group; flag: THREE.Mesh } {
  const group = new THREE.Group();
  const y = groundHeightAt(x, z, biome, mode);
  group.position.set(x, y, z);

  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.055, 2.5, 6),
    new THREE.MeshStandardMaterial({ color: '#5A4330', roughness: 0.9, flatShading: true }),
  );
  pole.position.y = 1.25;
  pole.castShadow = true;
  group.add(pole);

  const flagGeo = new THREE.BoxGeometry(0.02, 0.26, 0.9);
  flagGeo.translate(0, 0, 0.45);
  const flagMat = new THREE.MeshStandardMaterial({
    color: biome === 'autumn' ? '#E05D24' : '#38BDF8',
    roughness: 0.65,
    flatShading: true,
  });
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.set(0, 2.32, 0);
  group.add(flag);

  return { group, flag };
}

/**
 * Composite 6-part straw-bale bullseye target on an A-frame timber stand for Archery Range mode.
 */
function createBullseyeTarget(
  id: string,
  x: number,
  z: number,
  distanceM: number,
  biome: BiomeId,
  mode: GameModeId,
): RangeTargetRig {
  const group = new THREE.Group();
  const y = groundHeightAt(x, z, biome, mode);
  group.position.set(x, y, z);

  const woodMat = new THREE.MeshStandardMaterial({ color: '#6E4C30', roughness: 0.88, flatShading: true });
  const strawMat = new THREE.MeshStandardMaterial({ color: '#C9A86A', roughness: 0.94, flatShading: true });

  // A-frame legs
  const legGeo = new THREE.BoxGeometry(0.11, 2.2, 0.11);
  const legL = new THREE.Mesh(legGeo, woodMat);
  legL.position.set(-0.62, 1.05, 0);
  legL.rotation.z = -0.14;
  legL.castShadow = true;
  group.add(legL);

  const legR = new THREE.Mesh(legGeo, woodMat);
  legR.position.set(0.62, 1.05, 0);
  legR.rotation.z = 0.14;
  legR.castShadow = true;
  group.add(legR);

  const legBack = new THREE.Mesh(legGeo, woodMat);
  legBack.position.set(0, 1.0, -0.58);
  legBack.rotation.x = 0.34;
  group.add(legBack);

  // Straw target drum
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.34, 14), strawMat);
  drum.rotation.x = Math.PI / 2;
  drum.position.set(0, 1.48, 0.04);
  drum.castShadow = true;
  drum.receiveShadow = true;
  group.add(drum);

  // Concentric scoring rings (slightly offset forward on +Z to prevent Z-fighting)
  const rings: Array<{ r: number; color: string; zOff: number }> = [
    { r: 0.68, color: '#F4EFE6', zOff: 0.22 },
    { r: 0.50, color: '#1F2937', zOff: 0.23 },
    { r: 0.33, color: '#2563EB', zOff: 0.24 },
    { r: 0.18, color: '#DC2626', zOff: 0.25 },
    { r: 0.08, color: '#F59E0B', zOff: 0.26 },
  ];

  let centerMesh: THREE.Object3D = drum;
  for (const ring of rings) {
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(ring.r, 16),
      new THREE.MeshStandardMaterial({ color: ring.color, roughness: 0.65 }),
    );
    disc.position.set(0, 1.48, ring.zOff);
    group.add(disc);
    if (ring.r === 0.08) {
      centerMesh = disc;
    }
  }

  // Distance signboard at base
  const post = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.08), woodMat);
  post.position.set(0, 0.36, 0.22);
  group.add(post);

  return {
    id,
    group,
    centerMesh,
    radius: 0.76,
    distanceM,
    isMoving: false,
    baseX: x,
    baseZ: z,
    travelHalfWidth: 0,
    speed: 0,
    phase: 0,
    label: `${distanceM}m Bullseye`,
  };
}

/**
 * Moving wooden-rail wildlife silhouette target for Archery Range mode.
 */
function createMovingRailTarget(
  id: string,
  z: number,
  distanceM: number,
  travelHalfWidth: number,
  speed: number,
  phase: number,
  biome: BiomeId,
  mode: GameModeId,
  parentRoot: THREE.Group,
): RangeTargetRig {
  const y = groundHeightAt(0, z, biome, mode);
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5D4029', roughness: 0.9, flatShading: true });
  const railMat = new THREE.MeshStandardMaterial({ color: '#4B5563', roughness: 0.45, metalness: 0.65 });

  // Static wooden track beam
  const track = new THREE.Mesh(new THREE.BoxGeometry(travelHalfWidth * 2 + 2.2, 0.24, 0.42), woodMat);
  track.position.set(0, y + 0.14, z);
  track.receiveShadow = true;
  parentRoot.add(track);

  const rail = new THREE.Mesh(new THREE.BoxGeometry(travelHalfWidth * 2 + 2.0, 0.06, 0.12), railMat);
  rail.position.set(0, y + 0.29, z);
  parentRoot.add(rail);

  // Moving sled + low-poly stag silhouette board
  const sled = new THREE.Group();
  sled.position.set(0, y + 0.32, z);

  const cart = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.45), railMat);
  cart.position.y = 0.08;
  sled.add(cart);

  const boardMat = new THREE.MeshStandardMaterial({ color: '#9E6B43', roughness: 0.82, flatShading: true });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 0.12), boardMat);
  body.position.set(0, 0.82, 0);
  body.castShadow = true;
  sled.add(body);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.12), boardMat);
  neck.position.set(0.56, 1.32, 0);
  neck.rotation.z = -0.22;
  sled.add(neck);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.12), boardMat);
  head.position.set(0.75, 1.58, 0);
  sled.add(head);

  const vitalRing = new THREE.Mesh(
    new THREE.CircleGeometry(0.18, 12),
    new THREE.MeshStandardMaterial({ color: '#DC2626', roughness: 0.55 }),
  );
  vitalRing.position.set(0.2, 0.85, 0.08);
  sled.add(vitalRing);

  parentRoot.add(sled);

  return {
    id,
    group: sled,
    centerMesh: vitalRing,
    radius: 0.72,
    distanceM,
    isMoving: true,
    baseX: 0,
    baseZ: z,
    travelHalfWidth,
    speed,
    phase,
    label: `${distanceM}m Moving Stag`,
  };
}

export function buildBiomeWorld(
  scene: THREE.Scene,
  biome: BiomeId,
  mode: GameModeId,
  isSoftwareGl: boolean,
): WorldHandles {
  const root = new THREE.Group();
  root.name = `biome_${biome}_${mode}`;
  scene.add(root);

  const rand = seededRandom(biome === 'autumn' ? 104729 : 229403);
  const disposables: Array<{ dispose: () => void }> = [];
  const treeColliders: Array<{ x: number; z: number; r: number }> = [];
  const windFlags: THREE.Mesh[] = [];
  const rangeTargets: RangeTargetRig[] = [];

  // Sky & matched atmospheric horizon fog
  const fogColor = biome === 'autumn' ? '#E4BC84' : '#B7C9DA';
  scene.background = new THREE.Color(fogColor);
  scene.fog = new THREE.FogExp2(fogColor, biome === 'autumn' ? 0.0085 : 0.0115);

  const skyDome = createSkyDome(biome);
  root.add(skyDome);
  disposables.push(skyDome.geometry, skyDome.material as THREE.Material);

  // Balanced warm/cool outdoor 3-point lighting rig (≤ 1 shadow caster for Quest/mobile speed)
  const hemiLight = new THREE.HemisphereLight(
    biome === 'autumn' ? '#8FB7D9' : '#B5D2EE',
    biome === 'autumn' ? '#6D4B2B' : '#4E6075',
    biome === 'autumn' ? 0.92 : 1.05,
  );
  root.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(
    biome === 'autumn' ? '#FFCF8B' : '#F0F6FF',
    biome === 'autumn' ? 2.15 : 1.85,
  );
  sunLight.position.set(biome === 'autumn' ? 48 : -40, 38, -62);
  if (!isSoftwareGl) {
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 5;
    sunLight.shadow.camera.far = 175;
    const d = 68;
    sunLight.shadow.camera.left = -d;
    sunLight.shadow.camera.right = d;
    sunLight.shadow.camera.top = d;
    sunLight.shadow.camera.bottom = -d;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
  }
  root.add(sunLight);

  const rimLight = new THREE.DirectionalLight(
    biome === 'autumn' ? '#6F93B5' : '#89B0D6',
    0.55,
  );
  rimLight.position.set(-40, 22, 55);
  root.add(rimLight);

  // Water / Frozen Tarn plane
  if (mode !== 'range') {
    const waterGeo = new THREE.PlaneGeometry(biome === 'autumn' ? 160 : 30, biome === 'autumn' ? 16 : 30);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: biome === 'autumn' ? '#36687A' : '#8EB5CE',
      roughness: biome === 'autumn' ? 0.18 : 0.26,
      metalness: biome === 'autumn' ? 0.35 : 0.22,
    });
    const water = new THREE.Mesh(waterGeo, waterMat);
    if (biome === 'autumn') {
      water.position.set(0, -1.25, -26);
    } else {
      water.position.set(20, -1.45, -28);
    }
    root.add(water);
    disposables.push(waterGeo, waterMat);
  }

  // Hunting stand overlook (positioned behind/beside spawn or as elevated ridge fort in waves)
  if (mode === 'waves') {
    const fort = createHuntingStand(0, 0, biome, mode);
    root.add(fort);
  } else if (mode !== 'range') {
    const stand = createHuntingStand(-14, 10, biome, mode);
    stand.rotation.y = 0.55;
    root.add(stand);
  }

  // Diegetic wind indicator flags placed naturally near spawn clearing
  const stakePositions: Array<[number, number]> =
    mode === 'range'
      ? [
          [-7.5, -10],
          [7.5, -24],
          [-8.5, -42],
        ]
      : [
          [-6.5, -8],
          [11, -14],
          [-16, -24],
        ];
  for (const [sx, sz] of stakePositions) {
    const { group, flag } = createWindStake(sx, sz, biome, mode);
    root.add(group);
    windFlags.push(flag);
  }

  // InstancedMesh Conifers (Multi-tier pines / frosted spruces)
  const PINE_COUNT = 260;
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.36, 3.2, 6);
  trunkGeo.translate(0, 1.6, 0);
  const tier1Geo = new THREE.ConeGeometry(2.15, 4.4, 7);
  tier1Geo.translate(0, 4.2, 0);
  const tier2Geo = new THREE.ConeGeometry(1.65, 3.8, 7);
  tier2Geo.translate(0, 6.7, 0);
  const tier3Geo = new THREE.ConeGeometry(1.05, 3.0, 7);
  tier3Geo.translate(0, 8.9, 0);

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#4E3726', roughness: 0.94, flatShading: true });
  const pineMat = new THREE.MeshStandardMaterial({
    color: biome === 'autumn' ? '#2F5636' : '#2C494E',
    roughness: 0.85,
    flatShading: true,
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: '#E7F0F8',
    roughness: 0.65,
    flatShading: true,
  });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, PINE_COUNT);
  const tier1Inst = new THREE.InstancedMesh(tier1Geo, pineMat, PINE_COUNT);
  const tier2Inst = new THREE.InstancedMesh(tier2Geo, pineMat, PINE_COUNT);
  const tier3Inst = new THREE.InstancedMesh(tier3Geo, biome === 'winter' ? snowCapMat : pineMat, PINE_COUNT);

  trunkInst.castShadow = !isSoftwareGl;
  tier1Inst.castShadow = !isSoftwareGl;
  tier2Inst.castShadow = !isSoftwareGl;
  tier3Inst.castShadow = !isSoftwareGl;
  tier1Inst.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const tintColor = new THREE.Color();
  const pinePalette =
    biome === 'autumn'
      ? ['#2D5435', '#3A6138', '#24462D', '#436434']
      : ['#2B4C52', '#355A63', '#233F47', '#3E656B'];

  let placedPines = 0;
  let attempts = 0;
  while (placedPines < PINE_COUNT && attempts < 1400) {
    attempts++;
    const angle = rand() * Math.PI * 2;
    const radial = 11 + Math.pow(rand(), 0.72) * (PLAYABLE_RADIUS + 26);
    const x = Math.cos(angle) * radial;
    const z = Math.sin(angle) * radial;

    // Keep clear sightline around spawn & archery range lanes
    if (Math.hypot(x, z) < 11) continue;
    if (mode === 'range' && Math.abs(x) < 15 && z < 10 && z > -64) continue;
    if (mode === 'waves' && Math.hypot(x, z) < 19) continue;
    // Keep creek & tarn clear
    if (biome === 'autumn' && Math.abs(z - (-26 + Math.sin(x * 0.06) * 8)) < 5.5) continue;
    if (biome === 'winter' && Math.hypot(x - 20, z + 28) < 11) continue;

    const y = groundHeightAt(x, z, biome, mode);
    const scale = 0.78 + rand() * 0.56;
    dummy.position.set(x, y - 0.12, z);
    dummy.rotation.set((rand() - 0.5) * 0.06, rand() * Math.PI * 2, (rand() - 0.5) * 0.06);
    dummy.scale.set(scale, scale * (0.9 + rand() * 0.25), scale);
    dummy.updateMatrix();

    trunkInst.setMatrixAt(placedPines, dummy.matrix);
    tier1Inst.setMatrixAt(placedPines, dummy.matrix);
    tier2Inst.setMatrixAt(placedPines, dummy.matrix);
    tier3Inst.setMatrixAt(placedPines, dummy.matrix);

    tintColor.set(pinePalette[Math.floor(rand() * pinePalette.length)]);
    tier1Inst.setColorAt(placedPines, tintColor);
    tier2Inst.setColorAt(placedPines, tintColor);
    if (biome === 'autumn') {
      tier3Inst.setColorAt(placedPines, tintColor);
    }

    if (radial < PLAYABLE_RADIUS + 2) {
      treeColliders.push({ x, z, r: 0.75 * scale });
    }
    placedPines++;
  }

  trunkInst.count = placedPines;
  tier1Inst.count = placedPines;
  tier2Inst.count = placedPines;
  tier3Inst.count = placedPines;
  trunkInst.instanceMatrix.needsUpdate = true;
  tier1Inst.instanceMatrix.needsUpdate = true;
  tier2Inst.instanceMatrix.needsUpdate = true;
  tier3Inst.instanceMatrix.needsUpdate = true;
  if (tier1Inst.instanceColor) tier1Inst.instanceColor.needsUpdate = true;
  if (tier2Inst.instanceColor) tier2Inst.instanceColor.needsUpdate = true;
  if (tier3Inst.instanceColor) tier3Inst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  tier1Inst.computeBoundingSphere();
  tier2Inst.computeBoundingSphere();
  tier3Inst.computeBoundingSphere();
  root.add(trunkInst, tier1Inst, tier2Inst, tier3Inst);
  disposables.push(trunkGeo, tier1Geo, tier2Geo, tier3Geo, trunkMat, pineMat, snowCapMat);

  // Autumn Deciduous Trees (Golden Ochre / Amber / Crimson)
  if (biome === 'autumn') {
    const DECID_COUNT = 110;
    const dTrunkGeo = new THREE.CylinderGeometry(0.2, 0.34, 3.0, 6);
    dTrunkGeo.translate(0, 1.5, 0);
    const crownGeo = new THREE.DodecahedronGeometry(2.3, 0);
    crownGeo.translate(0, 4.4, 0);
    const crownMat = new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 0.84, flatShading: true });

    const dTrunkInst = new THREE.InstancedMesh(dTrunkGeo, trunkMat, DECID_COUNT);
    const dCrownInst = new THREE.InstancedMesh(crownGeo, crownMat, DECID_COUNT);
    dCrownInst.castShadow = !isSoftwareGl;
    dCrownInst.receiveShadow = true;

    const autumnColors = ['#D97706', '#E59A2B', '#C2410C', '#B45309', '#DC6B2F', '#EAB308'];
    let placedDecid = 0;
    let tries = 0;
    while (placedDecid < DECID_COUNT && tries < 700) {
      tries++;
      const a = rand() * Math.PI * 2;
      const r = 13 + rand() * (PLAYABLE_RADIUS + 8);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (mode === 'range' && Math.abs(x) < 16 && z < 10 && z > -64) continue;
      if (mode === 'waves' && Math.hypot(x, z) < 20) continue;
      if (Math.abs(z - (-26 + Math.sin(x * 0.06) * 8)) < 5.5) continue;

      const y = groundHeightAt(x, z, biome, mode);
      const sc = 0.78 + rand() * 0.45;
      dummy.position.set(x, y - 0.1, z);
      dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      dummy.scale.set(sc, sc * (0.92 + rand() * 0.2), sc);
      dummy.updateMatrix();
      dTrunkInst.setMatrixAt(placedDecid, dummy.matrix);
      dCrownInst.setMatrixAt(placedDecid, dummy.matrix);

      tintColor.set(autumnColors[Math.floor(rand() * autumnColors.length)]);
      dCrownInst.setColorAt(placedDecid, tintColor);
      treeColliders.push({ x, z, r: 0.75 * sc });
      placedDecid++;
    }
    dTrunkInst.count = placedDecid;
    dCrownInst.count = placedDecid;
    dTrunkInst.instanceMatrix.needsUpdate = true;
    dCrownInst.instanceMatrix.needsUpdate = true;
    if (dCrownInst.instanceColor) dCrownInst.instanceColor.needsUpdate = true;
    dTrunkInst.computeBoundingSphere();
    dCrownInst.computeBoundingSphere();
    root.add(dTrunkInst, dCrownInst);
    disposables.push(dTrunkGeo, crownGeo, crownMat);
  }

  // Instanced Low-Poly Granite Boulders & Crags
  const ROCK_COUNT = 95;
  const rockGeo = new THREE.DodecahedronGeometry(1.3, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    color: biome === 'autumn' ? '#706960' : '#64748B',
    roughness: 0.9,
    metalness: 0.05,
    flatShading: true,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, ROCK_COUNT);
  rockInst.castShadow = !isSoftwareGl;
  rockInst.receiveShadow = true;

  let placedRocks = 0;
  for (let i = 0; i < ROCK_COUNT; i++) {
    const a = rand() * Math.PI * 2;
    const r = 10 + rand() * (PLAYABLE_RADIUS + 18);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (mode === 'range' && Math.abs(x) < 14 && z < 8 && z > -62) continue;
    const y = groundHeightAt(x, z, biome, mode);
    const sx = 0.65 + rand() * 1.9;
    const sy = 0.45 + rand() * 1.25;
    const sz = 0.65 + rand() * 1.8;
    dummy.position.set(x, y + sy * 0.35, z);
    dummy.rotation.set(rand() * Math.PI, rand() * Math.PI, rand() * Math.PI);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    rockInst.setMatrixAt(placedRocks, dummy.matrix);
    tintColor.set(biome === 'autumn' ? '#6D655B' : '#6D7B8D').multiplyScalar(0.85 + rand() * 0.3);
    rockInst.setColorAt(placedRocks, tintColor);
    placedRocks++;
  }
  rockInst.count = placedRocks;
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  rockInst.computeBoundingSphere();
  root.add(rockInst);
  disposables.push(rockGeo, rockMat);

  // Archery Range Mode Structures (Shooting bench + 15m/30m/50m Bullseyes + 2 Moving Rail Silhouettes)
  if (mode === 'range') {
    const benchMat = new THREE.MeshStandardMaterial({ color: '#6E4C30', roughness: 0.88, flatShading: true });
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.14, 0.85), benchMat);
    const by = groundHeightAt(0, -2.5, biome, mode);
    benchTop.position.set(0, by + 0.88, -2.6);
    benchTop.receiveShadow = true;
    root.add(benchTop);

    const benchLegL = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.65), benchMat);
    benchLegL.position.set(-2.2, by + 0.44, -2.6);
    root.add(benchLegL);
    const benchLegR = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.88, 0.65), benchMat);
    benchLegR.position.set(2.2, by + 0.44, -2.6);
    root.add(benchLegR);

    const t15 = createBullseyeTarget('bull_15', -4.2, -15, 15, biome, mode);
    const t30 = createBullseyeTarget('bull_30', 0, -30, 30, biome, mode);
    const t50 = createBullseyeTarget('bull_50', 4.6, -50, 50, biome, mode);
    root.add(t15.group, t30.group, t50.group);
    rangeTargets.push(t15, t30, t50);

    const rail22 = createMovingRailTarget('rail_22', -22, 22, 6.5, 1.35, 0.2, biome, mode, root);
    const rail38 = createMovingRailTarget('rail_38', -38, 38, 8.5, 1.75, 2.4, biome, mode, root);
    rangeTargets.push(rail22, rail38);
  }

  // Ambient drifting particles (Golden Autumn Leaves vs Alpine Snowflakes)
  const PARTICLE_COUNT = 260;
  const pPos = new Float32Array(PARTICLE_COUNT * 3);
  const pVel = new Float32Array(PARTICLE_COUNT * 3);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    pPos[i * 3] = (rand() - 0.5) * 90;
    pPos[i * 3 + 1] = 1 + rand() * 24;
    pPos[i * 3 + 2] = (rand() - 0.5) * 90;

    pVel[i * 3] = (rand() - 0.5) * 0.8;
    pVel[i * 3 + 1] = biome === 'winter' ? -(1.2 + rand() * 1.4) : -(0.5 + rand() * 0.7);
    pVel[i * 3 + 2] = (rand() - 0.5) * 0.8;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({
    color: biome === 'autumn' ? '#E69F35' : '#F1F7FF',
    size: biome === 'autumn' ? 0.24 : 0.16,
    transparent: true,
    opacity: biome === 'autumn' ? 0.85 : 0.78,
    depthWrite: false,
  });
  const ambientParticles = new THREE.Points(pGeo, pMat);
  ambientParticles.frustumCulled = false;
  root.add(ambientParticles);
  disposables.push(pGeo, pMat);

  return {
    root,
    ambientParticles,
    particleVelocities: pVel,
    windFlags,
    rangeTargets,
    treeColliders,
    dispose: () => {
      scene.remove(root);
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) geos.add(mesh.geometry);
        if (mesh.material) {
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => mats.add(m));
          } else {
            mats.add(mesh.material);
          }
        }
      });
      for (const d of disposables) {
        if (d instanceof THREE.BufferGeometry) geos.add(d);
        else if (d instanceof THREE.Material) mats.add(d);
      }
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
