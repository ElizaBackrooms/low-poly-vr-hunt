import * as THREE from 'three';
import type { BowPhysicsMode, HitZone } from '../types/game';
import type { RangeTargetRig } from './biomeBuilder';
import type { WildlifeAgent } from './wildlife';

export interface BallisticProfile {
  gravity: number;
  windScale: number;
  minSpeed: number;
  maxSpeed: number;
  drawTimeSeconds: number;
}

export function getBallisticProfile(mode: BowPhysicsMode): BallisticProfile {
  if (mode === 'arcade') {
    return {
      gravity: -5.4,
      windScale: 0.1,
      minSpeed: 34,
      maxSpeed: 74,
      drawTimeSeconds: 0.36,
    };
  }
  return {
    gravity: -9.81,
    windScale: 0.65,
    minSpeed: 17,
    maxSpeed: 49,
    drawTimeSeconds: 0.92,
  };
}

export interface ArrowHitEvent {
  kind: 'wildlife' | 'range' | 'terrain';
  distanceM: number;
  hitZone?: HitZone;
  agent?: WildlifeAgent;
  rangeTarget?: RangeTargetRig;
  ringPoints?: number;
  impactPoint: THREE.Vector3;
}

interface PooledArrow {
  mesh: THREE.Group;
  active: boolean;
  lodged: boolean;
  lodgeTimer: number;
  attachedParent: THREE.Object3D | null;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  origin: THREE.Vector3;
  physics: BowPhysicsMode;
  drawRatio: number;
}

const POOL_SIZE = 36;
const _segDir = new THREE.Vector3();
const _worldCenter = new THREE.Vector3();
const _closest = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);
const _lookTarget = new THREE.Vector3();

interface ArrowSharedResources {
  shaftGeo: THREE.CylinderGeometry;
  tipGeo: THREE.ConeGeometry;
  vaneGeo: THREE.BoxGeometry;
  shaftMat: THREE.MeshStandardMaterial;
  tipMat: THREE.MeshStandardMaterial;
  fletchMat: THREE.MeshStandardMaterial;
}

function createSharedArrowResources(): ArrowSharedResources {
  const shaftGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.86, 5);
  shaftGeo.rotateX(Math.PI / 2);
  const tipGeo = new THREE.ConeGeometry(0.025, 0.1, 4);
  tipGeo.rotateX(Math.PI / 2);
  const vaneGeo = new THREE.BoxGeometry(0.004, 0.036, 0.12);
  const shaftMat = new THREE.MeshStandardMaterial({ color: '#B6895B', roughness: 0.78, flatShading: true });
  const tipMat = new THREE.MeshStandardMaterial({ color: '#D7E0E8', roughness: 0.25, metalness: 0.86, flatShading: true });
  const fletchMat = new THREE.MeshStandardMaterial({ color: '#E04826', roughness: 0.72, flatShading: true });
  return { shaftGeo, tipGeo, vaneGeo, shaftMat, tipMat, fletchMat };
}

function createArrowMesh(res: ArrowSharedResources): THREE.Group {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(res.shaftGeo, res.shaftMat);
  g.add(shaft);

  const tip = new THREE.Mesh(res.tipGeo, res.tipMat);
  tip.position.z = 0.46;
  g.add(tip);

  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    const vane = new THREE.Mesh(res.vaneGeo, res.fletchMat);
    vane.position.set(Math.sin(a) * 0.018, Math.cos(a) * 0.018, -0.35);
    vane.rotation.z = -a;
    g.add(vane);
  }
  return g;
}

function segmentIntersectsSphere(
  p0: THREE.Vector3,
  p1: THREE.Vector3,
  center: THREE.Vector3,
  radius: number,
): boolean {
  _segDir.subVectors(p1, p0);
  const lenSq = _segDir.lengthSq();
  if (lenSq < 1e-8) {
    _closest.copy(p0);
    return p0.distanceToSquared(center) <= radius * radius;
  }
  let t = ((center.x - p0.x) * _segDir.x + (center.y - p0.y) * _segDir.y + (center.z - p0.z) * _segDir.z) / lenSq;
  t = Math.max(0, Math.min(1, t));
  _closest.copy(p0).addScaledVector(_segDir, t);
  return _closest.distanceToSquared(center) <= radius * radius;
}

export class ArrowPool {
  private pool: PooledArrow[] = [];
  private shared: ArrowSharedResources;
  private cursor = 0;
  private scene: THREE.Scene;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
    this.shared = createSharedArrowResources();
    for (let i = 0; i < POOL_SIZE; i++) {
      const mesh = createArrowMesh(this.shared);
      mesh.visible = false;
      scene.add(mesh);
      this.pool.push({
        mesh,
        active: false,
        lodged: false,
        lodgeTimer: 0,
        attachedParent: null,
        pos: new THREE.Vector3(),
        prevPos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        origin: new THREE.Vector3(),
        physics: 'realistic',
        drawRatio: 1,
      });
    }
  }

  public spawn(
    origin: THREE.Vector3,
    direction: THREE.Vector3,
    drawRatio: number,
    physics: BowPhysicsMode,
  ): void {
    const arrow = this.pool[this.cursor];
    this.cursor = (this.cursor + 1) % POOL_SIZE;

    if (arrow.attachedParent) {
      arrow.attachedParent.remove(arrow.mesh);
      this.scene.add(arrow.mesh);
      arrow.attachedParent = null;
    }

    const profile = getBallisticProfile(physics);
    const speed = THREE.MathUtils.lerp(profile.minSpeed, profile.maxSpeed, Math.max(0.15, drawRatio));

    arrow.active = true;
    arrow.lodged = false;
    arrow.lodgeTimer = 0;
    arrow.physics = physics;
    arrow.drawRatio = drawRatio;
    arrow.origin.copy(origin);
    arrow.pos.copy(origin);
    arrow.prevPos.copy(origin);
    arrow.vel.copy(direction).normalize().multiplyScalar(speed);

    arrow.mesh.visible = true;
    arrow.mesh.position.copy(origin);
    arrow.mesh.scale.set(1, 1, 1);
    _lookTarget.copy(origin).add(arrow.vel);
    arrow.mesh.lookAt(_lookTarget);
  }

  public detachFrom(parent: THREE.Object3D): void {
    for (const arrow of this.pool) {
      if (arrow.attachedParent === parent) {
        parent.remove(arrow.mesh);
        this.scene.add(arrow.mesh);
        arrow.attachedParent = null;
        arrow.active = false;
        arrow.lodged = false;
        arrow.mesh.visible = false;
      }
    }
  }

  public clearAll(): void {
    for (const arrow of this.pool) {
      if (arrow.attachedParent) {
        arrow.attachedParent.remove(arrow.mesh);
        this.scene.add(arrow.mesh);
        arrow.attachedParent = null;
      }
      arrow.active = false;
      arrow.lodged = false;
      arrow.mesh.visible = false;
    }
  }

  public update(
    dt: number,
    windVec: THREE.Vector3,
    groundFn: (x: number, z: number) => number,
    agents: WildlifeAgent[],
    rangeTargets: RangeTargetRig[],
    onHit: (ev: ArrowHitEvent) => void,
  ): void {
    for (const arrow of this.pool) {
      if (!arrow.active) continue;

      if (arrow.lodged) {
        arrow.lodgeTimer += dt;
        if (arrow.lodgeTimer > 22) {
          if (arrow.attachedParent) {
            arrow.attachedParent.remove(arrow.mesh);
            this.scene.add(arrow.mesh);
            arrow.attachedParent = null;
          }
          arrow.active = false;
          arrow.mesh.visible = false;
        }
        continue;
      }

      const profile = getBallisticProfile(arrow.physics);
      arrow.prevPos.copy(arrow.pos);

      arrow.vel.y += profile.gravity * dt;
      arrow.vel.x += windVec.x * profile.windScale * dt;
      arrow.vel.z += windVec.z * profile.windScale * dt;

      arrow.pos.addScaledVector(arrow.vel, dt);
      arrow.mesh.position.copy(arrow.pos);
      if (arrow.vel.lengthSq() > 0.01) {
        _lookTarget.copy(arrow.pos).add(arrow.vel);
        arrow.mesh.up.copy(_upVec);
        arrow.mesh.lookAt(_lookTarget);
      }

      // 1. Check wildlife swept hits (Vital zone first, then body zone)
      let hitResolved = false;
      for (const agent of agents) {
        if (agent.state === 'downed') continue;

        _worldCenter.copy(agent.vitalLocalCenter).applyMatrix4(agent.group.matrixWorld);
        if (segmentIntersectsSphere(arrow.prevPos, arrow.pos, _worldCenter, agent.vitalRadius)) {
          const distM = Math.round(arrow.origin.distanceTo(_closest));
          arrow.pos.copy(_closest);
          arrow.mesh.position.copy(_closest);
          arrow.lodged = true;
          arrow.lodgeTimer = 14;
          agent.group.attach(arrow.mesh);
          arrow.attachedParent = agent.group;
          onHit({
            kind: 'wildlife',
            distanceM: distM,
            hitZone: 'vital',
            agent,
            impactPoint: _closest.clone(),
          });
          hitResolved = true;
          break;
        }

        _worldCenter.copy(agent.bodyLocalCenter).applyMatrix4(agent.group.matrixWorld);
        if (segmentIntersectsSphere(arrow.prevPos, arrow.pos, _worldCenter, agent.bodyRadius)) {
          const distM = Math.round(arrow.origin.distanceTo(_closest));
          arrow.pos.copy(_closest);
          arrow.mesh.position.copy(_closest);
          arrow.lodged = true;
          arrow.lodgeTimer = 14;
          agent.group.attach(arrow.mesh);
          arrow.attachedParent = agent.group;
          onHit({
            kind: 'wildlife',
            distanceM: distM,
            hitZone: 'body',
            agent,
            impactPoint: _closest.clone(),
          });
          hitResolved = true;
          break;
        }
      }
      if (hitResolved) continue;

      // 2. Check Archery Range targets (bullseye rings & moving rail silhouettes)
      for (const target of rangeTargets) {
        target.centerMesh.getWorldPosition(_worldCenter);
        if (segmentIntersectsSphere(arrow.prevPos, arrow.pos, _worldCenter, target.radius)) {
          const radialErr = Math.hypot(_closest.x - _worldCenter.x, _closest.y - _worldCenter.y);
          let hitZone: HitZone = 'outer';
          let ringPoints = 40;
          if (radialErr <= 0.16) {
            hitZone = 'bullseye';
            ringPoints = 100;
          } else if (radialErr <= 0.36) {
            hitZone = 'inner';
            ringPoints = 80;
          } else if (radialErr <= 0.54) {
            hitZone = 'outer';
            ringPoints = 60;
          }
          const distM = Math.round(arrow.origin.distanceTo(_worldCenter));

          // Physically lodge arrow into target face at impact point
          arrow.pos.copy(_closest);
          arrow.mesh.position.copy(_closest);
          arrow.lodged = true;
          arrow.lodgeTimer = 0;
          target.group.attach(arrow.mesh);
          arrow.attachedParent = target.group;

          onHit({
            kind: 'range',
            distanceM: distM,
            hitZone,
            rangeTarget: target,
            ringPoints,
            impactPoint: _closest.clone(),
          });
          hitResolved = true;
          break;
        }
      }
      if (hitResolved) continue;

      // 3. Check Terrain heightfield impact
      const gy = groundFn(arrow.pos.x, arrow.pos.z);
      if (arrow.pos.y <= gy + 0.05) {
        arrow.pos.y = gy + 0.05;
        arrow.mesh.position.copy(arrow.pos);
        arrow.lodged = true;
        arrow.lodgeTimer = 0;
        onHit({
          kind: 'terrain',
          distanceM: Math.round(arrow.origin.distanceTo(arrow.pos)),
          impactPoint: arrow.pos.clone(),
        });
        continue;
      }

      // Cull out-of-bounds sky arrows
      if (arrow.pos.distanceTo(arrow.origin) > 190) {
        arrow.active = false;
        arrow.mesh.visible = false;
      }
    }
  }

  public dispose(): void {
    this.clearAll();
    for (const arrow of this.pool) {
      this.scene.remove(arrow.mesh);
    }
    this.pool = [];
    this.shared.shaftGeo.dispose();
    this.shared.tipGeo.dispose();
    this.shared.vaneGeo.dispose();
    this.shared.shaftMat.dispose();
    this.shared.tipMat.dispose();
    this.shared.fletchMat.dispose();
  }
}
