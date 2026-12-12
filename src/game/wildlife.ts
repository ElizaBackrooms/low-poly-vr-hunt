import * as THREE from 'three';
import type { BiomeId, GameModeId, WildlifeSpecies } from '../types/game';
import { groundHeightAt, PLAYABLE_RADIUS } from './terrain';

export type AgentBehavior = 'graze' | 'wander' | 'alert' | 'flee' | 'charge' | 'downed';

export interface WildlifeAgent {
  id: string;
  species: WildlifeSpecies;
  displayName: string;
  isPredator: boolean;
  group: THREE.Group;
  legs: THREE.Object3D[];
  wings?: THREE.Object3D[];
  headGroup: THREE.Object3D;
  bodyLocalCenter: THREE.Vector3;
  bodyRadius: number;
  vitalLocalCenter: THREE.Vector3;
  vitalRadius: number;
  hp: number;
  maxHp: number;
  basePoints: number;
  speedWalk: number;
  speedRun: number;
  state: AgentBehavior;
  stateTimer: number;
  animPhase: number;
  heading: number;
  targetPos: THREE.Vector3;
  downedTimer: number;
  attackCooldown: number;
  cruiseAltitude: number;
}

const SPECIES_LABELS: Record<WildlifeSpecies, string> = {
  stag: 'Antlered Stag',
  fox: 'Ridge Fox',
  boar: 'Wild Boar',
  wolf: 'Timber Wolf',
  bear: 'Alpine Bear',
  hawk: 'Ridge Hawk',
};

/**
 * Constructs a composite 6–11 part articulated low-poly animal model with bottom-center pivot
 * so paws/hooves rest flush on terrain.
 */
function buildAnimalMesh(
  species: WildlifeSpecies,
  biome: BiomeId,
): {
  group: THREE.Group;
  legs: THREE.Object3D[];
  wings?: THREE.Object3D[];
  headGroup: THREE.Object3D;
  bodyLocalCenter: THREE.Vector3;
  bodyRadius: number;
  vitalLocalCenter: THREE.Vector3;
  vitalRadius: number;
} {
  const group = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  let wings: THREE.Object3D[] | undefined;
  const headGroup = new THREE.Group();

  const mkMat = (color: string, roughness = 0.85, metalness = 0.04) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true });

  const eyeMat = mkMat('#141414', 0.25, 0.15);

  if (species === 'stag') {
    const coat = mkMat(biome === 'winter' ? '#8C7A68' : '#945B32', 0.88);
    const belly = mkMat('#D9CCB8', 0.9);
    const hoof = mkMat('#2C241E', 0.52);
    const antlerMat = mkMat('#E5D8C0', 0.62);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.72, 1.55), coat);
    torso.position.set(0, 1.24, 0);
    torso.castShadow = true;
    group.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.45), belly);
    chest.position.set(0, 1.18, 0.62);
    group.add(chest);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 5), belly);
    tail.position.set(0, 1.38, -0.84);
    tail.rotation.x = -0.65;
    group.add(tail);

    headGroup.position.set(0, 1.54, 0.68);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 0.72, 6), coat);
    neck.position.set(0, 0.3, 0.14);
    neck.rotation.x = 0.38;
    headGroup.add(neck);

    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.56), coat);
    skull.position.set(0, 0.64, 0.34);
    skull.castShadow = true;
    headGroup.add(skull);

    // Branching low-poly antlers
    for (const side of [-1, 1]) {
      const mainBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.74, 5), antlerMat);
      mainBeam.position.set(side * 0.24, 1.04, 0.24);
      mainBeam.rotation.z = -side * 0.55;
      mainBeam.rotation.x = -0.18;
      headGroup.add(mainBeam);

      const tine = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.38, 5), antlerMat);
      tine.position.set(side * 0.44, 1.18, 0.35);
      tine.rotation.z = -side * 0.25;
      tine.rotation.x = 0.45;
      headGroup.add(tine);
    }
    group.add(headGroup);

    const legOffsets: Array<[number, number]> = [
      [-0.22, 0.55],
      [0.22, 0.55],
      [-0.22, -0.55],
      [0.22, -0.55],
    ];
    for (const [lx, lz] of legOffsets) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.98, lz);
      const upper = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.86, 0.16), coat);
      upper.position.y = -0.43;
      upper.castShadow = true;
      pivot.add(upper);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.14, 0.16), hoof);
      foot.position.y = -0.91;
      pivot.add(foot);
      group.add(pivot);
      legs.push(pivot);
    }

    return {
      group,
      legs,
      headGroup,
      bodyLocalCenter: new THREE.Vector3(0, 1.24, 0),
      bodyRadius: 0.92,
      vitalLocalCenter: new THREE.Vector3(0, 1.65, 0.72),
      vitalRadius: 0.52,
    };
  }

  if (species === 'fox') {
    const coat = mkMat(biome === 'winter' ? '#E9EEF4' : '#C85522', 0.84);
    const accent = mkMat(biome === 'winter' ? '#C4D2DF' : '#F4EFE6', 0.86);
    const paws = mkMat(biome === 'winter' ? '#708090' : '#282320', 0.65);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.95), coat);
    torso.position.set(0, 0.56, 0);
    torso.castShadow = true;
    group.add(torso);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.78, 6), coat);
    tail.position.set(0, 0.6, -0.78);
    tail.rotation.x = -1.25;
    group.add(tail);

    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.25, 6), accent);
    tailTip.position.set(0, 0.72, -1.12);
    tailTip.rotation.x = -1.25;
    group.add(tailTip);

    headGroup.position.set(0, 0.7, 0.44);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.42), coat);
    skull.position.set(0, 0.1, 0.16);
    headGroup.add(skull);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), accent);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.04, 0.46);
    headGroup.add(snout);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.22, 4), coat);
      ear.position.set(side * 0.11, 0.31, 0.1);
      headGroup.add(ear);
    }
    group.add(headGroup);

    for (const [lx, lz] of [
      [-0.14, 0.32],
      [0.14, 0.32],
      [-0.14, -0.32],
      [0.14, -0.32],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.44, lz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.44, 0.1), paws);
      leg.position.y = -0.22;
      pivot.add(leg);
      group.add(pivot);
      legs.push(pivot);
    }

    return {
      group,
      legs,
      headGroup,
      bodyLocalCenter: new THREE.Vector3(0, 0.58, 0),
      bodyRadius: 0.62,
      vitalLocalCenter: new THREE.Vector3(0, 0.78, 0.52),
      vitalRadius: 0.36,
    };
  }

  if (species === 'boar') {
    const coat = mkMat(biome === 'winter' ? '#4C4746' : '#5B4030', 0.92);
    const ridge = mkMat('#31251E', 0.95);
    const tuskMat = mkMat('#EFE5CE', 0.45);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 1.28), coat);
    torso.position.set(0, 0.74, 0);
    torso.castShadow = true;
    group.add(torso);

    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 1.05), ridge);
    crest.position.set(0, 1.12, 0.05);
    group.add(crest);

    headGroup.position.set(0, 0.74, 0.58);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.44, 0.52), coat);
    head.position.set(0, 0.02, 0.2);
    headGroup.add(head);

    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.2, 6), ridge);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.05, 0.52);
    headGroup.add(snout);

    for (const side of [-1, 1]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.24, 5), tuskMat);
      tusk.position.set(side * 0.16, -0.04, 0.46);
      tusk.rotation.z = -side * 0.45;
      tusk.rotation.x = 0.5;
      headGroup.add(tusk);
    }
    group.add(headGroup);

    for (const [lx, lz] of [
      [-0.25, 0.4],
      [0.25, 0.4],
      [-0.25, -0.4],
      [0.25, -0.4],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.48, lz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.48, 0.16), ridge);
      leg.position.y = -0.24;
      pivot.add(leg);
      group.add(pivot);
      legs.push(pivot);
    }

    return {
      group,
      legs,
      headGroup,
      bodyLocalCenter: new THREE.Vector3(0, 0.74, 0),
      bodyRadius: 0.78,
      vitalLocalCenter: new THREE.Vector3(0, 0.76, 0.64),
      vitalRadius: 0.42,
    };
  }

  if (species === 'wolf') {
    const coat = mkMat(biome === 'winter' ? '#B9C4CE' : '#5D636A', 0.86);
    const belly = mkMat('#DCE2E8', 0.88);
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: '#F59E0B',
      emissive: '#B45309',
      emissiveIntensity: 0.6,
      roughness: 0.25,
    });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.56, 1.36), coat);
    torso.position.set(0, 0.84, 0);
    torso.castShadow = true;
    group.add(torso);

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.58, 0.42), belly);
    chest.position.set(0, 0.86, 0.48);
    group.add(chest);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.72, 6), coat);
    tail.position.set(0, 0.86, -0.88);
    tail.rotation.x = -1.1;
    group.add(tail);

    headGroup.position.set(0, 1.0, 0.64);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.5), coat);
    skull.position.set(0, 0.08, 0.18);
    headGroup.add(skull);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.36), belly);
    muzzle.position.set(0, 0.01, 0.5);
    headGroup.add(muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 4), coat);
      ear.position.set(side * 0.14, 0.33, 0.12);
      headGroup.add(ear);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.05), eyeGlow);
      eye.position.set(side * 0.13, 0.14, 0.42);
      headGroup.add(eye);
    }
    group.add(headGroup);

    for (const [lx, lz] of [
      [-0.19, 0.46],
      [0.19, 0.46],
      [-0.19, -0.46],
      [0.19, -0.46],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.64, lz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.64, 0.14), coat);
      leg.position.y = -0.32;
      leg.castShadow = true;
      pivot.add(leg);
      group.add(pivot);
      legs.push(pivot);
    }

    return {
      group,
      legs,
      headGroup,
      bodyLocalCenter: new THREE.Vector3(0, 0.86, 0),
      bodyRadius: 0.82,
      vitalLocalCenter: new THREE.Vector3(0, 1.05, 0.72),
      vitalRadius: 0.44,
    };
  }

  if (species === 'bear') {
    const coat = mkMat(biome === 'winter' ? '#DFE6ED' : '#4C3322', 0.92);
    const snoutMat = mkMat(biome === 'winter' ? '#B9C7D6' : '#73533C', 0.85);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.08, 1.92), coat);
    torso.position.set(0, 1.24, 0);
    torso.castShadow = true;
    group.add(torso);

    const hump = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.42, 0.85), coat);
    hump.position.set(0, 1.82, 0.35);
    group.add(hump);

    headGroup.position.set(0, 1.48, 0.92);
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.64, 0.72), coat);
    skull.position.set(0, 0.08, 0.25);
    skull.castShadow = true;
    headGroup.add(skull);

    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.42), snoutMat);
    muzzle.position.set(0, -0.04, 0.68);
    headGroup.add(muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.12), coat);
      ear.position.set(side * 0.29, 0.42, 0.16);
      headGroup.add(ear);
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), eyeMat);
      eye.position.set(side * 0.22, 0.18, 0.6);
      headGroup.add(eye);
    }
    group.add(headGroup);

    for (const [lx, lz] of [
      [-0.4, 0.64],
      [0.4, 0.64],
      [-0.4, -0.64],
      [0.4, -0.64],
    ]) {
      const pivot = new THREE.Group();
      pivot.position.set(lx, 0.84, lz);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.84, 0.34), coat);
      leg.position.y = -0.42;
      leg.castShadow = true;
      pivot.add(leg);
      group.add(pivot);
      legs.push(pivot);
    }

    return {
      group,
      legs,
      headGroup,
      bodyLocalCenter: new THREE.Vector3(0, 1.28, 0),
      bodyRadius: 1.24,
      vitalLocalCenter: new THREE.Vector3(0, 1.54, 1.08),
      vitalRadius: 0.58,
    };
  }

  // Hawk (soaring ridge predator)
  const feather = mkMat(biome === 'winter' ? '#CBD5E1' : '#5B3E2B', 0.82);
  const tipMat = mkMat('#27211E', 0.85);
  const beakMat = mkMat('#EAB308', 0.45);

  const body = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.05, 6), feather);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.04, 0.42), tipMat);
  tail.position.set(0, 0, -0.62);
  group.add(tail);

  headGroup.position.set(0, 0.05, 0.5);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.24, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0, 0.14);
  headGroup.add(beak);
  group.add(headGroup);

  wings = [];
  for (const side of [-1, 1]) {
    const wingPivot = new THREE.Group();
    wingPivot.position.set(side * 0.18, 0.04, 0.06);
    const wingInner = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.42), feather);
    wingInner.position.set(side * 0.55, 0, 0);
    wingPivot.add(wingInner);
    const wingTip = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.05, 0.3), tipMat);
    wingTip.position.set(side * 1.28, 0, -0.06);
    wingPivot.add(wingTip);
    group.add(wingPivot);
    wings.push(wingPivot);
  }

  return {
    group,
    legs,
    wings,
    headGroup,
    bodyLocalCenter: new THREE.Vector3(0, 0, 0),
    bodyRadius: 0.78,
    vitalLocalCenter: new THREE.Vector3(0, 0.05, 0.45),
    vitalRadius: 0.42,
  };
}

let agentCounter = 0;

export function spawnWildlifeAgent(
  species: WildlifeSpecies,
  biome: BiomeId,
  mode: GameModeId,
  spawnX: number,
  spawnZ: number,
  isPredatorWave = false,
): WildlifeAgent {
  const built = buildAnimalMesh(species, biome);
  const cruiseAltitude = species === 'hawk' ? 14 + Math.random() * 8 : 0;
  const y = groundHeightAt(spawnX, spawnZ, biome, mode) + cruiseAltitude;
  built.group.position.set(spawnX, y, spawnZ);

  const stats: Record<WildlifeSpecies, { hp: number; pts: number; walk: number; run: number }> = {
    stag: { hp: 100, pts: 150, walk: 2.3, run: 9.2 },
    fox: { hp: 65, pts: 180, walk: 3.1, run: 10.6 },
    boar: { hp: 115, pts: 140, walk: 2.2, run: 7.4 },
    wolf: { hp: 85, pts: 160, walk: 3.4, run: 8.6 },
    bear: { hp: 210, pts: 280, walk: 2.4, run: 6.4 },
    hawk: { hp: 55, pts: 260, walk: 8.5, run: 11.5 },
  };
  const s = stats[species];

  const heading = Math.random() * Math.PI * 2;
  built.group.rotation.y = heading;

  return {
    id: `agent_${++agentCounter}`,
    species,
    displayName: SPECIES_LABELS[species],
    isPredator: isPredatorWave || species === 'wolf' || species === 'bear',
    group: built.group,
    legs: built.legs,
    wings: built.wings,
    headGroup: built.headGroup,
    bodyLocalCenter: built.bodyLocalCenter,
    bodyRadius: built.bodyRadius,
    vitalLocalCenter: built.vitalLocalCenter,
    vitalRadius: built.vitalRadius,
    hp: s.hp,
    maxHp: s.hp,
    basePoints: s.pts,
    speedWalk: s.walk,
    speedRun: s.run,
    state: isPredatorWave ? 'charge' : 'wander',
    stateTimer: 2 + Math.random() * 4,
    animPhase: Math.random() * Math.PI * 2,
    heading,
    targetPos: new THREE.Vector3(spawnX + (Math.random() - 0.5) * 24, y, spawnZ + (Math.random() - 0.5) * 24),
    downedTimer: 0,
    attackCooldown: 0,
    cruiseAltitude,
  };
}

const _toPlayer = new THREE.Vector3();
const _desired = new THREE.Vector3();

export function updateWildlifeAgent(
  agent: WildlifeAgent,
  dt: number,
  playerPos: THREE.Vector3,
  playerIsCrouching: boolean,
  biome: BiomeId,
  mode: GameModeId,
  onPlayerBite: (damage: number, speciesName: string) => void,
): void {
  if (agent.state === 'downed') {
    agent.downedTimer += dt;
    agent.group.rotation.z = THREE.MathUtils.damp(agent.group.rotation.z, Math.PI / 2, 7, dt);
    if (agent.species === 'hawk') {
      const gy = groundHeightAt(agent.group.position.x, agent.group.position.z, biome, mode);
      if (agent.group.position.y > gy + 0.18) {
        agent.group.position.y = Math.max(gy + 0.18, agent.group.position.y - 14 * dt);
      }
    }
    return;
  }

  if (agent.attackCooldown > 0) {
    agent.attackCooldown = Math.max(0, agent.attackCooldown - dt);
  }

  // Hawk glides in broad circles overhead
  if (agent.species === 'hawk') {
    agent.animPhase += dt * 5.2;
    agent.heading += dt * 0.28;
    const radius = 28;
    const nx = Math.cos(agent.heading) * radius;
    const nz = Math.sin(agent.heading) * radius - 14;
    const ny = groundHeightAt(nx, nz, biome, mode) + agent.cruiseAltitude + Math.sin(agent.animPhase * 0.35) * 1.4;
    agent.group.position.set(nx, ny, nz);
    agent.group.rotation.y = -agent.heading;
    if (agent.wings) {
      const flap = Math.sin(agent.animPhase) * 0.42;
      agent.wings[0].rotation.z = flap;
      agent.wings[1].rotation.z = -flap;
    }
    return;
  }

  _toPlayer.subVectors(playerPos, agent.group.position);
  _toPlayer.y = 0;
  const distToPlayer = _toPlayer.length();

  if (agent.isPredator && mode === 'waves') {
    agent.state = 'charge';
  } else {
    const alertDist = playerIsCrouching ? 13 : 22;
    const fleeDist = playerIsCrouching ? 7 : 13;

    if (agent.state !== 'flee' && distToPlayer < fleeDist) {
      agent.state = 'flee';
      agent.stateTimer = 5.5;
    } else if (agent.state !== 'flee' && distToPlayer < alertDist) {
      agent.state = 'alert';
      agent.stateTimer = 1.6;
    }
  }

  let moveSpeed = 0;

  if (agent.state === 'charge') {
    if (distToPlayer > 2.35) {
      const targetAngle = Math.atan2(_toPlayer.x, _toPlayer.z);
      agent.heading = lerpAngle(agent.heading, targetAngle, dt * 6);
      moveSpeed = agent.speedRun;
    } else {
      moveSpeed = 0;
      if (agent.attackCooldown <= 0) {
        onPlayerBite(agent.species === 'bear' ? 28 : 16, agent.displayName);
        agent.attackCooldown = agent.species === 'bear' ? 1.65 : 1.15;
      }
    }
  } else if (agent.state === 'flee') {
    agent.stateTimer -= dt;
    const awayAngle = Math.atan2(-_toPlayer.x, -_toPlayer.z);
    agent.heading = lerpAngle(agent.heading, awayAngle, dt * 4.5);
    moveSpeed = agent.speedRun;
    if (agent.stateTimer <= 0 && distToPlayer > 28) {
      agent.state = 'wander';
      agent.stateTimer = 4;
    }
  } else if (agent.state === 'alert') {
    agent.stateTimer -= dt;
    const lookAngle = Math.atan2(_toPlayer.x, _toPlayer.z);
    agent.heading = lerpAngle(agent.heading, lookAngle, dt * 4);
    agent.headGroup.rotation.x = THREE.MathUtils.damp(agent.headGroup.rotation.x, -0.18, 6, dt);
    if (agent.stateTimer <= 0) {
      agent.state = distToPlayer < 18 ? 'flee' : 'wander';
      agent.stateTimer = 4;
    }
  } else if (agent.state === 'graze') {
    agent.stateTimer -= dt;
    agent.headGroup.rotation.x = THREE.MathUtils.damp(agent.headGroup.rotation.x, 0.42, 4, dt);
    if (agent.stateTimer <= 0) {
      agent.state = 'wander';
      agent.stateTimer = 4 + Math.random() * 5;
      const a = Math.random() * Math.PI * 2;
      const r = 14 + Math.random() * (PLAYABLE_RADIUS - 22);
      agent.targetPos.set(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
  } else {
    // Wander
    agent.stateTimer -= dt;
    agent.headGroup.rotation.x = THREE.MathUtils.damp(agent.headGroup.rotation.x, 0, 5, dt);
    _desired.subVectors(agent.targetPos, agent.group.position);
    _desired.y = 0;
    if (_desired.length() < 3 || agent.stateTimer <= 0) {
      agent.state = 'graze';
      agent.stateTimer = 2.5 + Math.random() * 3.5;
    } else {
      const targetAngle = Math.atan2(_desired.x, _desired.z);
      agent.heading = lerpAngle(agent.heading, targetAngle, dt * 2.5);
      moveSpeed = agent.speedWalk;
    }
  }

  // Advance position & keep inside natural mountain ring
  if (moveSpeed > 0.01) {
    const nx = agent.group.position.x + Math.sin(agent.heading) * moveSpeed * dt;
    const nz = agent.group.position.z + Math.cos(agent.heading) * moveSpeed * dt;
    const r = Math.hypot(nx, nz);
    if (r < PLAYABLE_RADIUS - 6) {
      agent.group.position.x = nx;
      agent.group.position.z = nz;
    } else {
      agent.heading += Math.PI * 0.75;
    }
  }

  const gy = groundHeightAt(agent.group.position.x, agent.group.position.z, biome, mode);
  agent.group.position.y = gy;
  agent.group.rotation.y = agent.heading;

  // Articulated leg stride animation
  const strideFreq = moveSpeed > 0.1 ? (agent.state === 'flee' || agent.state === 'charge' ? 14 : 6.5) : 0;
  if (strideFreq > 0) {
    agent.animPhase += dt * strideFreq;
    const amp = agent.state === 'flee' || agent.state === 'charge' ? 0.62 : 0.34;
    for (let i = 0; i < agent.legs.length; i++) {
      const phaseOffset = i === 0 || i === 3 ? 0 : Math.PI;
      agent.legs[i].rotation.x = Math.sin(agent.animPhase + phaseOffset) * amp;
    }
  } else {
    for (let i = 0; i < agent.legs.length; i++) {
      agent.legs[i].rotation.x = THREE.MathUtils.damp(agent.legs[i].rotation.x, 0, 8, dt);
    }
  }
}

export function disposeWildlifeAgent(agent: WildlifeAgent): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  agent.group.traverse((obj) => {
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
  geos.forEach((g) => g.dispose());
  mats.forEach((m) => m.dispose());
}

function lerpAngle(current: number, target: number, alpha: number): number {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * Math.min(alpha, 1);
}
