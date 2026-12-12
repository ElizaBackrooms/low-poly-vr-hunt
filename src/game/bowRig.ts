import * as THREE from 'three';
import type { BowPhysicsMode } from '../types/game';
import { getBallisticProfile } from './arrowPool';

export interface BowRigHandles {
  root: THREE.Group;
  arcLine: THREE.Line;
  arcMarker: THREE.Mesh;
  update: (params: {
    dt: number;
    elapsed: number;
    drawRatio: number;
    holdDuration: number;
    physics: BowPhysicsMode;
    camera: THREE.PerspectiveCamera;
    windVec: THREE.Vector3;
    isDrawing: boolean;
    hasNockedArrow: boolean;
    groundFn: (x: number, z: number) => number;
  }) => void;
  triggerRecoil: () => void;
  getReleaseTransform: (
    camera: THREE.PerspectiveCamera,
    outOrigin: THREE.Vector3,
    outDir: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

const ARC_STEPS = 32;
const SIGHT_ZERO_DISTANCE = 40;
const _tmpPos = new THREE.Vector3();
const _tmpVel = new THREE.Vector3();
const _tmpDir = new THREE.Vector3();
const _tmpOrigin = new THREE.Vector3();
const _camPos = new THREE.Vector3();
const _camDir = new THREE.Vector3();
const _rightVec = new THREE.Vector3();
const _upVec = new THREE.Vector3();
const _convergePoint = new THREE.Vector3();

function computeConvergedLaunch(
  camera: THREE.PerspectiveCamera,
  outOrigin: THREE.Vector3,
  outDir: THREE.Vector3,
): void {
  camera.getWorldPosition(_camPos);
  camera.getWorldDirection(_camDir);
  _rightVec.set(1, 0, 0).applyQuaternion(camera.quaternion);
  _upVec.set(0, 1, 0).applyQuaternion(camera.quaternion);

  // Arrow release origin at bow rest
  outOrigin
    .copy(_camPos)
    .addScaledVector(_rightVec, 0.14)
    .addScaledVector(_upVec, -0.06)
    .addScaledVector(_camDir, 0.55);

  // Converge launch direction onto center reticle ray at 40m to eliminate close/mid parallax error
  _convergePoint.copy(_camPos).addScaledVector(_camDir, SIGHT_ZERO_DISTANCE);
  outDir.subVectors(_convergePoint, outOrigin).normalize();
}

/**
 * Composite 8-part low-poly recurve hunting bow mounted in first-person view,
 * featuring flexing upper/lower limbs, live 2-segment bowstring, nocked broadhead arrow,
 * fluttering wind ribbon, recoil spring, and an Arcade 3D parabolic trajectory ribbon.
 */
export function createBowRig(scene: THREE.Scene): BowRigHandles {
  const root = new THREE.Group();
  root.position.set(0.27, -0.18, -0.56);
  root.rotation.set(0.04, 0.08, 0.14);

  const walnutMat = new THREE.MeshStandardMaterial({ color: '#6E472B', roughness: 0.72, metalness: 0.05, flatShading: true });
  const laminateMat = new THREE.MeshStandardMaterial({ color: '#9C6D44', roughness: 0.65, metalness: 0.08, flatShading: true });
  const leatherMat = new THREE.MeshStandardMaterial({ color: '#2F221A', roughness: 0.92, flatShading: true });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#D4A548', roughness: 0.28, metalness: 0.85, flatShading: true });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#CBD5E1', roughness: 0.22, metalness: 0.88, flatShading: true });
  const fletchMat = new THREE.MeshStandardMaterial({ color: '#DC4C2E', roughness: 0.75, flatShading: true });
  const ribbonMat = new THREE.MeshStandardMaterial({ color: '#E07A22', roughness: 0.65, side: THREE.DoubleSide });

  // 1. Sculpted riser + leather grip
  const riser = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.34, 0.06), walnutMat);
  root.add(riser);

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.032, 0.14, 7), leatherMat);
  grip.position.set(0, -0.04, 0.008);
  root.add(grip);

  // 2. Brass arrow rest & sight pin ring
  const rest = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.012, 0.035), brassMat);
  rest.position.set(-0.025, 0.06, -0.01);
  root.add(rest);

  const sightMount = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.018, 0.018), brassMat);
  sightMount.position.set(-0.035, 0.11, -0.035);
  root.add(sightMount);

  const sightRing = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0038, 6, 12), brassMat);
  sightRing.position.set(-0.058, 0.11, -0.04);
  root.add(sightRing);

  // 3. Articulated Upper Limb
  const upperPivot = new THREE.Group();
  upperPivot.position.set(0, 0.16, 0);
  const upperLimb = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 0.024), laminateMat);
  upperLimb.position.set(0, 0.17, 0.022);
  upperLimb.rotation.x = 0.12;
  upperPivot.add(upperLimb);

  const upperTip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.018), walnutMat);
  upperTip.position.set(0, 0.41, 0.028);
  upperTip.rotation.x = -0.22;
  upperPivot.add(upperTip);

  // Fluttering wind ribbon tied to upper bow tip
  const windRibbon = new THREE.Mesh(new THREE.PlaneGeometry(0.024, 0.15), ribbonMat);
  windRibbon.position.set(0.02, 0.44, 0.01);
  upperPivot.add(windRibbon);
  root.add(upperPivot);

  // 4. Articulated Lower Limb
  const lowerPivot = new THREE.Group();
  lowerPivot.position.set(0, -0.16, 0);
  const lowerLimb = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 0.024), laminateMat);
  lowerLimb.position.set(0, -0.17, 0.022);
  lowerLimb.rotation.x = -0.12;
  lowerPivot.add(lowerLimb);

  const lowerTip = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.16, 0.018), walnutMat);
  lowerTip.position.set(0, -0.41, 0.028);
  lowerTip.rotation.x = 0.22;
  lowerPivot.add(lowerTip);
  root.add(lowerPivot);

  // 5. Dynamic 2-segment bowstring (upper tip -> nock -> lower tip)
  const stringPositions = new Float32Array(9);
  const stringGeo = new THREE.BufferGeometry();
  stringGeo.setAttribute('position', new THREE.BufferAttribute(stringPositions, 3));
  const stringMat = new THREE.LineBasicMaterial({ color: '#EAE2D3' });
  const bowString = new THREE.Line(stringGeo, stringMat);
  root.add(bowString);

  // 6. Nocked Broadhead Arrow resting on bow
  const nockedArrow = new THREE.Group();
  nockedArrow.position.set(-0.028, 0.068, 0.05);

  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0065, 0.0065, 0.72, 6),
    new THREE.MeshStandardMaterial({ color: '#B6895B', roughness: 0.76, flatShading: true }),
  );
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = -0.22;
  nockedArrow.add(shaft);

  const broadhead = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.075, 4), steelMat);
  broadhead.rotation.x = -Math.PI / 2;
  broadhead.position.z = -0.61;
  nockedArrow.add(broadhead);

  const vaneGeo = new THREE.BoxGeometry(0.003, 0.028, 0.095);
  for (let i = 0; i < 3; i++) {
    const vane = new THREE.Mesh(vaneGeo, fletchMat);
    const angle = (i * Math.PI * 2) / 3;
    vane.position.set(Math.sin(angle) * 0.014, Math.cos(angle) * 0.014, 0.09);
    vane.rotation.z = -angle;
    nockedArrow.add(vane);
  }
  root.add(nockedArrow);

  // 7. Arcade Mode Glowing 3D Parabolic Aim Arc & Target Ring
  const arcPositions = new Float32Array(ARC_STEPS * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute('position', new THREE.BufferAttribute(arcPositions, 3));
  const arcMat = new THREE.LineBasicMaterial({
    color: '#FBBF24',
    transparent: true,
    opacity: 0.88,
  });
  const arcLine = new THREE.Line(arcGeo, arcMat);
  arcLine.frustumCulled = false;
  arcLine.visible = false;
  scene.add(arcLine);

  const markerGeo = new THREE.RingGeometry(0.18, 0.34, 16);
  markerGeo.rotateX(-Math.PI / 2);
  const markerMat = new THREE.MeshBasicMaterial({
    color: '#FBBF24',
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.9,
  });
  const arcMarker = new THREE.Mesh(markerGeo, markerMat);
  arcMarker.visible = false;
  scene.add(arcMarker);

  let recoilOffset = 0;

  const updateStringGeometry = (drawRatio: number) => {
    const tipZ = 0.055 + drawRatio * 0.095;
    const tipY = 0.62 - drawRatio * 0.055;
    const pullZ = 0.065 + drawRatio * 0.34;
    const arr = stringGeo.attributes.position as THREE.BufferAttribute;
    arr.setXYZ(0, 0, tipY, tipZ);
    arr.setXYZ(1, -0.012, 0.068, pullZ);
    arr.setXYZ(2, 0, -tipY, tipZ);
    arr.needsUpdate = true;
  };
  updateStringGeometry(0);

  return {
    root,
    arcLine,
    arcMarker,
    triggerRecoil: () => {
      recoilOffset = 0.09;
    },
    getReleaseTransform: (camera, outOrigin, outDir) => {
      computeConvergedLaunch(camera, outOrigin, outDir);
    },
    update: ({
      dt,
      elapsed,
      drawRatio,
      holdDuration,
      physics,
      camera,
      windVec,
      isDrawing,
      hasNockedArrow,
      groundFn,
    }) => {
      recoilOffset = THREE.MathUtils.damp(recoilOffset, 0, 14, dt);

      // Flex bow limbs progressively with draw tension
      upperPivot.rotation.x = drawRatio * 0.3;
      lowerPivot.rotation.x = -drawRatio * 0.3;
      updateStringGeometry(drawRatio);

      // Pull nocked arrow backward cleanly with string
      nockedArrow.visible = hasNockedArrow;
      nockedArrow.position.z = 0.05 + drawRatio * 0.33;

      // Subtle breathing & Realistic hold fatigue sway
      const fatigue = physics === 'realistic' && holdDuration > 2.4 ? Math.min(1, (holdDuration - 2.4) * 0.35) : 0;
      const swayAmp = 0.004 + fatigue * 0.014;
      const swayX = Math.sin(elapsed * 2.1) * swayAmp;
      const swayY = Math.cos(elapsed * 3.3) * swayAmp * 0.7;

      // Bring bow closer to eye-line as you draw
      const targetX = THREE.MathUtils.lerp(0.28, 0.14, drawRatio) + swayX;
      const targetY = THREE.MathUtils.lerp(-0.19, -0.11, drawRatio) + swayY;
      const targetZ = THREE.MathUtils.lerp(-0.56, -0.45, drawRatio) + recoilOffset;

      root.position.x = THREE.MathUtils.damp(root.position.x, targetX, 14, dt);
      root.position.y = THREE.MathUtils.damp(root.position.y, targetY, 14, dt);
      root.position.z = THREE.MathUtils.damp(root.position.z, targetZ, 14, dt);
      root.rotation.z = THREE.MathUtils.damp(root.rotation.z, THREE.MathUtils.lerp(0.18, 0.05, drawRatio), 12, dt);

      // Flutter miniature wind ribbon
      const windMag = windVec.length();
      windRibbon.rotation.z = -0.35 - Math.min(0.9, windMag * 0.12) + Math.sin(elapsed * (6 + windMag * 2)) * 0.15;

      // Arcade Glowing 3D Parabolic Trajectory Ribbon (zero allocations per frame)
      if (physics === 'arcade' && isDrawing && drawRatio > 0.06) {
        const profile = getBallisticProfile('arcade');
        const speed = THREE.MathUtils.lerp(profile.minSpeed, profile.maxSpeed, Math.max(0.15, drawRatio));

        computeConvergedLaunch(camera, _tmpOrigin, _tmpDir);
        _tmpPos.copy(_tmpOrigin);
        _tmpVel.copy(_tmpDir).multiplyScalar(speed);

        const posAttr = arcGeo.attributes.position as THREE.BufferAttribute;
        const simDt = 0.065;
        let landed = false;
        let hitX = _tmpPos.x;
        let hitY = _tmpPos.y;
        let hitZ = _tmpPos.z;

        for (let i = 0; i < ARC_STEPS; i++) {
          posAttr.setXYZ(i, _tmpPos.x, _tmpPos.y, _tmpPos.z);
          if (!landed) {
            _tmpVel.y += profile.gravity * simDt;
            _tmpVel.x += windVec.x * profile.windScale * simDt;
            _tmpVel.z += windVec.z * profile.windScale * simDt;
            _tmpPos.addScaledVector(_tmpVel, simDt);
            const gy = groundFn(_tmpPos.x, _tmpPos.z);
            if (_tmpPos.y <= gy + 0.08) {
              _tmpPos.y = gy + 0.08;
              hitX = _tmpPos.x;
              hitY = gy + 0.12;
              hitZ = _tmpPos.z;
              landed = true;
            }
          }
        }
        posAttr.needsUpdate = true;
        arcLine.visible = true;
        arcMarker.visible = landed;
        if (landed) {
          arcMarker.position.set(hitX, hitY, hitZ);
          arcMarker.rotation.z = elapsed * 1.4;
        }
      } else {
        arcLine.visible = false;
        arcMarker.visible = false;
      }
    },
    dispose: () => {
      scene.remove(arcLine, arcMarker);
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      root.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) geos.add((obj as THREE.Mesh).geometry);
        const m = (obj as THREE.Mesh).material;
        if (Array.isArray(m)) m.forEach((mm) => mats.add(mm));
        else if (m) mats.add(m);
      });
      geos.add(arcGeo);
      geos.add(markerGeo);
      mats.add(arcMat);
      mats.add(markerMat);
      geos.forEach((g) => g.dispose());
      mats.forEach((m) => m.dispose());
    },
  };
}
