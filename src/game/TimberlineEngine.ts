import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BiomeId,
  BowPhysicsMode,
  ContractObjective,
  GameConfig,
  GameModeId,
  ShotFeedback,
  TelemetrySnapshot,
  TrophyEntry,
  WildlifeSpecies,
} from '../types/game';
import { BIOME_META } from '../types/game';
import { ArrowPool, getBallisticProfile } from './arrowPool';
import { SoundEngine } from './audio';
import { buildBiomeWorld, type WorldHandles } from './biomeBuilder';
import { createBowRig, type BowRigHandles } from './bowRig';
import { createTerrainMesh, groundHeightAt, PLAYABLE_RADIUS } from './terrain';
import { disposeWildlifeAgent, spawnWildlifeAgent, updateWildlifeAgent, type WildlifeAgent } from './wildlife';

interface EngineCallbacks {
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onTrophy: (entry: TrophyEntry) => void;
  onModeScore: (mode: GameModeId, score: number, wave: number) => void;
  onPhysicsShortcut: (next: BowPhysicsMode) => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

const CONTRACT_TEMPLATES: Array<Omit<ContractObjective, 'id' | 'currentCount'>> = [
  {
    title: 'Tag 2 Antlered Stags',
    species: 'stag',
    requireVital: false,
    minDistanceM: 0,
    targetCount: 2,
    rewardPoints: 350,
    bonusSeconds: 25,
  },
  {
    title: 'Vital Hit on a Ridge Fox',
    species: 'fox',
    requireVital: true,
    minDistanceM: 0,
    targetCount: 1,
    rewardPoints: 400,
    bonusSeconds: 25,
  },
  {
    title: 'Long-Range Hunt (> 28m)',
    species: 'any',
    requireVital: false,
    minDistanceM: 28,
    targetCount: 2,
    rewardPoints: 450,
    bonusSeconds: 30,
  },
  {
    title: 'Tag 2 Wild Boars',
    species: 'boar',
    requireVital: false,
    minDistanceM: 0,
    targetCount: 2,
    rewardPoints: 320,
    bonusSeconds: 22,
  },
  {
    title: 'Precision Vital Shot (> 20m)',
    species: 'any',
    requireVital: true,
    minDistanceM: 20,
    targetCount: 1,
    rewardPoints: 500,
    bonusSeconds: 30,
  },
  {
    title: 'Down a Soaring Ridge Hawk',
    species: 'hawk',
    requireVital: false,
    minDistanceM: 0,
    targetCount: 1,
    rewardPoints: 600,
    bonusSeconds: 35,
  },
];

const _moveForward = new THREE.Vector3();
const _moveRight = new THREE.Vector3();
const _releaseOrigin = new THREE.Vector3();
const _releaseDir = new THREE.Vector3();
const _windVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TimberlineEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envRT: THREE.WebGLRenderTarget;

  private config: GameConfig;
  private terrainMesh: THREE.Mesh | null = null;
  private world: WorldHandles | null = null;
  private bowRig: BowRigHandles;
  private arrowPool: ArrowPool;
  private sound: SoundEngine;
  private agents: WildlifeAgent[] = [];

  // Runtime loop & lifecycle
  private disposed = false;
  private frameId = 0;
  private lastTimestamp = 0;
  private elapsed = 0;
  private telemetryTimer = 0;

  // Player & Input state
  private isPlaying = false;
  private isModalPaused = false;
  private isPointerLocked = false;
  private isGameOver = false;
  private gameOverReason = '';
  private playerPos = new THREE.Vector3(0, 0, 0);
  private playerYaw = 0;
  private playerPitch = 0;
  private isCrouching = false;
  private isZooming = false;
  private keys = new Set<string>();
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activeTouchId: number | null = null;

  // Archery state
  private isDrawing = false;
  private drawRatio = 0;
  private holdDuration = 0;
  private lastCreakStep = 0;
  private nockCooldown = 0;

  // Wind & Mode Director state
  private windSpeed = 2.6;
  private windAngleRad = 0.65;
  private windTargetSpeed = 2.6;
  private windTargetAngle = 0.65;
  private windShiftTimer = 9;

  private score = 0;
  private arrowsFired = 0;
  private hits = 0;
  private vitalHits = 0;
  private streak = 0;
  private playerHealth = 100;
  private maxHealth = 100;
  private damageFlash = 0;
  private waveNumber = 1;
  private waveClearing = false;
  private waveDelayTimer = 0;
  private timeRemaining = 180;
  private contractsCompleted = 0;
  private activeContract: ContractObjective | null = null;
  private contractCursor = 0;
  private lastShot: ShotFeedback | null = null;
  private shotFeedbackSeq = 0;
  private rangeBestShot = 0;

  constructor(container: HTMLElement, initialConfig: GameConfig, callbacks: EngineCallbacks) {
    this.container = container;
    this.config = { ...initialConfig };
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      68,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.08,
      300,
    );
    this.scene.add(this.camera);

    // Mandatory studio PBR environment map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    pmrem.dispose();

    this.sound = new SoundEngine();
    this.sound.setMuted(this.config.muted);

    this.bowRig = createBowRig(this.scene);
    this.camera.add(this.bowRig.root);
    this.bowRig.root.visible = false;

    this.arrowPool = new ArrowPool(this.scene);

    this.rebuildWorld(this.config.biome, this.config.mode);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.lastTimestamp = performance.now();
    this.pushTelemetry();
    this.scheduleNextFrame();
  }

  public updateConfig(next: GameConfig): void {
    const worldChanged = next.biome !== this.config.biome || next.mode !== this.config.mode;
    this.config = { ...next };
    this.sound.setMuted(next.muted);

    if (worldChanged) {
      this.isGameOver = false;
      this.gameOverReason = '';
      this.resetSessionCounters();
      this.rebuildWorld(next.biome, next.mode);
    }
    this.pushTelemetry();
  }

  public setModalPaused(paused: boolean): void {
    this.isModalPaused = paused;
    if (paused) {
      this.keys.clear();
      this.isDrawing = false;
      this.isZooming = false;
      this.isDraggingLook = false;
      this.activeTouchId = null;
      this.drawRatio = 0;
      this.holdDuration = 0;
      this.bowRig.arcLine.visible = false;
      this.bowRig.arcMarker.visible = false;
      this.exitPointerLockSafe();
    }
    this.pushTelemetry();
  }

  public startSession(): void {
    this.sound.unlock();
    this.isModalPaused = false;
    this.isPlaying = true;
    this.isGameOver = false;
    this.gameOverReason = '';
    this.bowRig.root.visible = true;
    this.resetSessionCounters();
    this.positionPlayerAtSpawn();
    this.spawnModeEntities();
    this.requestPointerLockSafe();
    this.pushTelemetry();
  }

  public pauseToMenu(): void {
    this.isPlaying = false;
    this.isDrawing = false;
    this.isZooming = false;
    this.isDraggingLook = false;
    this.keys.clear();
    this.drawRatio = 0;
    this.bowRig.root.visible = false;
    this.bowRig.arcLine.visible = false;
    this.bowRig.arcMarker.visible = false;
    this.exitPointerLockSafe();
    this.pushTelemetry();
  }

  public resumeSession(): void {
    if (this.isGameOver) {
      this.startSession();
      return;
    }
    this.sound.unlock();
    this.isModalPaused = false;
    this.isPlaying = true;
    this.bowRig.root.visible = true;
    this.requestPointerLockSafe();
    this.pushTelemetry();
  }

  public clearArrows(): void {
    this.arrowPool.clearAll();
  }

  private resetSessionCounters(): void {
    this.score = 0;
    this.arrowsFired = 0;
    this.hits = 0;
    this.vitalHits = 0;
    this.streak = 0;
    this.playerHealth = this.maxHealth;
    this.damageFlash = 0;
    this.waveNumber = 1;
    this.waveClearing = false;
    this.waveDelayTimer = 0;
    this.timeRemaining = 180;
    this.contractsCompleted = 0;
    this.activeContract = null;
    this.lastShot = null;
    this.rangeBestShot = 0;
    this.isDrawing = false;
    this.isZooming = false;
    this.drawRatio = 0;
    this.holdDuration = 0;
    this.arrowPool.clearAll();
  }

  private positionPlayerAtSpawn(): void {
    if (this.config.mode === 'range') {
      this.playerPos.set(0, 0, -0.8);
      this.playerYaw = 0;
      this.playerPitch = -0.02;
    } else if (this.config.mode === 'waves') {
      this.playerPos.set(0, 0, 0);
      this.playerYaw = 0;
      this.playerPitch = -0.05;
    } else {
      this.playerPos.set(0, 0, 4);
      this.playerYaw = 0;
      this.playerPitch = -0.02;
    }
    this.playerPos.y = groundHeightAt(this.playerPos.x, this.playerPos.z, this.config.biome, this.config.mode);
  }

  private rebuildWorld(biome: BiomeId, mode: GameModeId): void {
    // Always detach all pooled arrows BEFORE removing/disposing agents or range targets
    this.arrowPool.clearAll();
    this.clearAgents();

    if (this.terrainMesh) {
      this.scene.remove(this.terrainMesh);
      this.terrainMesh.geometry.dispose();
      (this.terrainMesh.material as THREE.Material).dispose();
      this.terrainMesh = null;
    }
    if (this.world) {
      this.world.dispose();
      this.world = null;
    }

    this.terrainMesh = createTerrainMesh(biome, mode);
    this.scene.add(this.terrainMesh);
    this.world = buildBiomeWorld(this.scene, biome, mode, this.isSoftwareGl);

    const [minW, maxW] = BIOME_META[biome].windRange;
    this.windSpeed = minW + (maxW - minW) * 0.45;
    this.windTargetSpeed = this.windSpeed;
    this.windAngleRad = biome === 'winter' ? 1.15 : 0.6;
    this.windTargetAngle = this.windAngleRad;

    this.positionPlayerAtSpawn();
    // Spawn scenic background wildlife even while on the launch overlay
    this.spawnModeEntities();
  }

  private clearAgents(): void {
    for (const a of this.agents) {
      this.arrowPool.detachFrom(a.group);
      this.scene.remove(a.group);
      disposeWildlifeAgent(a);
    }
    this.agents = [];
  }

  private spawnModeEntities(): void {
    this.clearAgents();

    if (this.config.mode === 'range') {
      // One scenic soaring hawk high above the archery range for atmosphere
      const hawk = spawnWildlifeAgent('hawk', this.config.biome, this.config.mode, 12, -32, false);
      this.scene.add(hawk.group);
      this.agents.push(hawk);
      return;
    }

    if (this.config.mode === 'waves') {
      this.spawnPredatorWave(this.waveNumber);
      return;
    }

    // Free-Roam & Timed Contracts populate a vibrant wildlife herd
    const roster: WildlifeSpecies[] = ['stag', 'stag', 'stag', 'stag', 'fox', 'fox', 'fox', 'boar', 'boar', 'boar', 'hawk'];
    for (const species of roster) {
      this.spawnRandomWildlife(species);
    }

    if (this.config.mode === 'contracts') {
      this.assignNextContract();
    }
  }

  private spawnRandomWildlife(species: WildlifeSpecies): void {
    const angle = Math.random() * Math.PI * 2;
    const dist = species === 'hawk' ? 24 : 20 + Math.random() * (PLAYABLE_RADIUS - 28);
    const sx = Math.cos(angle) * dist;
    const sz = Math.sin(angle) * dist;
    const agent = spawnWildlifeAgent(species, this.config.biome, this.config.mode, sx, sz, false);
    this.scene.add(agent.group);
    this.agents.push(agent);
  }

  private spawnPredatorWave(wave: number): void {
    const wolfCount = 2 + wave;
    const bearCount = wave >= 2 ? Math.floor(wave / 2) : 0;

    for (let i = 0; i < wolfCount; i++) {
      const a = (i / Math.max(1, wolfCount)) * Math.PI * 2 + Math.random() * 0.6;
      const dist = 34 + Math.random() * 18;
      const wolf = spawnWildlifeAgent('wolf', this.config.biome, 'waves', Math.cos(a) * dist, Math.sin(a) * dist, true);
      this.scene.add(wolf.group);
      this.agents.push(wolf);
    }
    for (let i = 0; i < bearCount; i++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 42 + Math.random() * 14;
      const bear = spawnWildlifeAgent('bear', this.config.biome, 'waves', Math.cos(a) * dist, Math.sin(a) * dist, true);
      this.scene.add(bear.group);
      this.agents.push(bear);
    }
  }

  private assignNextContract(): void {
    const tpl = CONTRACT_TEMPLATES[this.contractCursor % CONTRACT_TEMPLATES.length];
    this.contractCursor++;
    this.activeContract = {
      ...tpl,
      id: `contract_${this.contractCursor}`,
      currentCount: 0,
    };
  }

  private handlePlayerBite = (damage: number, speciesName: string): void => {
    if (!this.isPlaying || this.isGameOver) return;
    this.playerHealth = Math.max(0, this.playerHealth - damage);
    this.damageFlash = 0.85;
    this.streak = 0;
    this.sound.playDamage();
    this.setShotFeedback(`${speciesName} Strike`, `-${damage} HP`, 0, false);

    if (this.playerHealth <= 0) {
      this.isGameOver = true;
      this.gameOverReason = `Overwhelmed on Wave ${this.waveNumber}`;
      this.exitPointerLockSafe();
      this.callbacks.onModeScore(this.config.mode, this.score, this.waveNumber);
    }
    this.pushTelemetry();
  };

  private setShotFeedback(label: string, detail: string, points: number, isVital: boolean): void {
    this.lastShot = {
      id: ++this.shotFeedbackSeq,
      label,
      detail,
      points,
      isVital,
      timestamp: Date.now(),
    };
  }

  private releaseArrow(): void {
    if (!this.isDrawing || this.drawRatio < 0.08) {
      this.isDrawing = false;
      this.drawRatio = 0;
      this.holdDuration = 0;
      return;
    }

    this.bowRig.getReleaseTransform(this.camera, _releaseOrigin, _releaseDir);

    // Subtle realistic fatigue spread if held too long
    if (this.config.physics === 'realistic' && this.holdDuration > 2.6) {
      const spread = Math.min(0.025, (this.holdDuration - 2.6) * 0.008);
      _releaseDir.x += (Math.random() - 0.5) * spread;
      _releaseDir.y += (Math.random() - 0.5) * spread;
      _releaseDir.normalize();
    }

    this.arrowPool.spawn(_releaseOrigin, _releaseDir, this.drawRatio, this.config.physics);
    this.sound.playRelease(this.drawRatio);
    this.bowRig.triggerRecoil();

    this.arrowsFired++;
    this.isDrawing = false;
    this.drawRatio = 0;
    this.holdDuration = 0;
    this.lastCreakStep = 0;
    this.nockCooldown = this.config.physics === 'arcade' ? 0.16 : 0.34;
    this.pushTelemetry();
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTimestamp) / 1000));
    this.lastTimestamp = now;
    this.elapsed += dt;

    this.updateWind(dt);
    this.updateWorldAnimations(dt);

    if (this.isPlaying && !this.isGameOver) {
      if (!this.isModalPaused) {
        this.updateActivePlay(dt);
      }
    } else {
      // Gentle scenic camera panorama over the live 3D biome behind the launch overlay
      const orbitAngle = this.elapsed * 0.085;
      const ox = Math.sin(orbitAngle) * 20;
      const oz = Math.cos(orbitAngle) * 20 + 6;
      const oy = groundHeightAt(ox, oz, this.config.biome, this.config.mode) + 6.2;
      this.camera.position.set(ox, oy, oz);
      this.camera.lookAt(0, groundHeightAt(0, -14, this.config.biome, this.config.mode) + 1.8, -14);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 64, 5, dt);
      this.camera.updateProjectionMatrix();

      for (const agent of this.agents) {
        updateWildlifeAgent(agent, dt, this.camera.position, true, this.config.biome, this.config.mode, () => {});
      }
    }

    this.renderer.render(this.scene, this.camera);

    this.telemetryTimer += dt;
    if (this.telemetryTimer >= 0.08) {
      this.telemetryTimer = 0;
      this.pushTelemetry();
    }

    this.scheduleNextFrame();
  }

  private updateWind(dt: number): void {
    this.windShiftTimer -= dt;
    if (this.windShiftTimer <= 0) {
      this.windShiftTimer = 8 + Math.random() * 10;
      const [minW, maxW] = BIOME_META[this.config.biome].windRange;
      this.windTargetSpeed = minW + Math.random() * (maxW - minW);
      this.windTargetAngle = this.windAngleRad + (Math.random() - 0.5) * 1.3;
    }
    this.windSpeed = THREE.MathUtils.damp(this.windSpeed, this.windTargetSpeed, 0.8, dt);
    this.windAngleRad = THREE.MathUtils.damp(this.windAngleRad, this.windTargetAngle, 0.8, dt);
    _windVec.set(Math.sin(this.windAngleRad) * this.windSpeed, 0, Math.cos(this.windAngleRad) * this.windSpeed);
    this.sound.updateWind(this.windSpeed);
  }

  private updateWorldAnimations(dt: number): void {
    if (!this.world) return;

    // Flutter wind flags aligned to live wind vector
    for (let i = 0; i < this.world.windFlags.length; i++) {
      const flag = this.world.windFlags[i];
      flag.rotation.y = this.windAngleRad + Math.sin(this.elapsed * (4.5 + this.windSpeed) + i) * 0.18;
    }

    // Move Archery Range motorized rail wildlife silhouettes
    for (const target of this.world.rangeTargets) {
      if (target.isMoving) {
        target.group.position.x =
          target.baseX + Math.sin(this.elapsed * target.speed + target.phase) * target.travelHalfWidth;
      }
    }

    // Drift autumn golden leaves / alpine snowfall particles
    const posAttr = this.world.ambientParticles.geometry.attributes.position as THREE.BufferAttribute;
    const vel = this.world.particleVelocities;
    const count = posAttr.count;
    const cx = this.isPlaying ? this.playerPos.x : 0;
    const cz = this.isPlaying ? this.playerPos.z : 0;
    for (let i = 0; i < count; i++) {
      let px = posAttr.getX(i) + (vel[i * 3] + _windVec.x * 0.32) * dt;
      let py = posAttr.getY(i) + vel[i * 3 + 1] * dt;
      let pz = posAttr.getZ(i) + (vel[i * 3 + 2] + _windVec.z * 0.32) * dt;

      if (py < -1.5 || Math.abs(px - cx) > 48 || Math.abs(pz - cz) > 48) {
        px = cx + (Math.random() - 0.5) * 76;
        py = 14 + Math.random() * 14;
        pz = cz + (Math.random() - 0.5) * 76;
      }
      posAttr.setXYZ(i, px, py, pz);
    }
    posAttr.needsUpdate = true;
  }

  private updateActivePlay(dt: number): void {
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.2);
    }
    if (this.nockCooldown > 0) {
      this.nockCooldown = Math.max(0, this.nockCooldown - dt);
    }

    // 1. Locomotion (WASD / Arrow keys)
    const forwardIn = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const rightIn = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);

    const isSprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && !this.isCrouching && !this.isDrawing;
    const moveSpeed = this.isCrouching ? 2.8 : isSprinting ? 7.8 : this.isDrawing ? 3.2 : 5.1;

    if (forwardIn !== 0 || rightIn !== 0) {
      _moveForward.set(-Math.sin(this.playerYaw), 0, -Math.cos(this.playerYaw));
      _moveRight.set(Math.cos(this.playerYaw), 0, -Math.sin(this.playerYaw));
      const nx = this.playerPos.x + (_moveForward.x * forwardIn + _moveRight.x * rightIn) * moveSpeed * dt;
      const nz = this.playerPos.z + (_moveForward.z * forwardIn + _moveRight.z * rightIn) * moveSpeed * dt;

      // Range mode confines player to the shooting deck area; other modes use full natural mountain rim
      let canMove = true;
      if (this.config.mode === 'range') {
        if (Math.abs(nx) > 8.5 || nz < -2.1 || nz > 6.5) canMove = false;
      } else {
        if (Math.hypot(nx, nz) > PLAYABLE_RADIUS - 3.5) canMove = false;
      }

      if (canMove && this.world) {
        for (const tree of this.world.treeColliders) {
          if (Math.hypot(nx - tree.x, nz - tree.z) < tree.r + 0.45) {
            canMove = false;
            break;
          }
        }
      }

      if (canMove) {
        this.playerPos.x = nx;
        this.playerPos.z = nz;
      }
    }

    const groundY = groundHeightAt(this.playerPos.x, this.playerPos.z, this.config.biome, this.config.mode);
    const targetEye = groundY + (this.isCrouching ? 1.08 : 1.68);
    this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, targetEye, 12, dt);

    this.camera.position.copy(this.playerPos);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.playerYaw;
    this.camera.rotation.x = this.playerPitch;

    // 2. Bow Drawing & Dynamic FOV Focus
    const profile = getBallisticProfile(this.config.physics);
    if (this.isDrawing && this.nockCooldown <= 0) {
      this.drawRatio = Math.min(1, this.drawRatio + dt / profile.drawTimeSeconds);
      this.holdDuration += dt;
      const step = Math.floor(this.drawRatio * 4);
      if (step > this.lastCreakStep && step <= 4) {
        this.lastCreakStep = step;
        this.sound.playDrawCreak(this.drawRatio);
      }
    } else if (!this.isDrawing) {
      this.drawRatio = THREE.MathUtils.damp(this.drawRatio, 0, 18, dt);
      this.holdDuration = 0;
    }

    const targetFov = this.isZooming ? 46 : THREE.MathUtils.lerp(68, 57, this.drawRatio);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 10, dt);
    this.camera.updateProjectionMatrix();

    this.bowRig.update({
      dt,
      elapsed: this.elapsed,
      drawRatio: this.drawRatio,
      holdDuration: this.holdDuration,
      physics: this.config.physics,
      camera: this.camera,
      windVec: _windVec,
      isDrawing: this.isDrawing,
      hasNockedArrow: this.nockCooldown <= 0,
      groundFn: (x, z) => groundHeightAt(x, z, this.config.biome, this.config.mode),
    });

    // 3. Timed Contracts countdown
    if (this.config.mode === 'contracts') {
      this.timeRemaining = Math.max(0, this.timeRemaining - dt);
      if (this.timeRemaining <= 0) {
        this.isGameOver = true;
        this.gameOverReason = `Time Expired · ${this.contractsCompleted} Contracts Completed`;
        this.exitPointerLockSafe();
        this.callbacks.onModeScore('contracts', this.score, 0);
        this.pushTelemetry();
        return;
      }
    }

    // 4. Update Wildlife & Predator Wave transitions
    let activePredators = 0;
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const agent = this.agents[i];
      updateWildlifeAgent(
        agent,
        dt,
        this.playerPos,
        this.isCrouching,
        this.config.biome,
        this.config.mode,
        this.handlePlayerBite,
      );

      if (agent.isPredator && agent.state !== 'downed') {
        activePredators++;
      }

      // Clean up downed animals after 5s, detaching lodged arrows and disposing GPU resources
      if (agent.state === 'downed' && agent.downedTimer > 5.0) {
        const sp = agent.species;
        this.arrowPool.detachFrom(agent.group);
        this.scene.remove(agent.group);
        disposeWildlifeAgent(agent);
        this.agents.splice(i, 1);
        if (this.config.mode === 'freeroam' || this.config.mode === 'contracts') {
          this.spawnRandomWildlife(sp);
        }
      }
    }

    if (this.config.mode === 'waves' && activePredators === 0) {
      if (!this.waveClearing) {
        this.waveClearing = true;
        this.waveDelayTimer = 3.0;
        this.sound.playContractComplete();
        this.playerHealth = Math.min(this.maxHealth, this.playerHealth + 25);
        this.score += this.waveNumber * 200;
        this.setShotFeedback(`Wave ${this.waveNumber} Cleared`, '+25 HP · Next wave incoming', this.waveNumber * 200, true);
        this.callbacks.onModeScore('waves', this.score, this.waveNumber);
      } else {
        this.waveDelayTimer -= dt;
        if (this.waveDelayTimer <= 0) {
          this.waveClearing = false;
          this.waveNumber++;
          this.spawnPredatorWave(this.waveNumber);
          this.pushTelemetry();
        }
      }
    }

    // 5. Update Pooled Arrows & Resolve Hits
    this.arrowPool.update(
      dt,
      _windVec,
      (x, z) => groundHeightAt(x, z, this.config.biome, this.config.mode),
      this.agents,
      this.world ? this.world.rangeTargets : [],
      (hit) => {
        if (hit.kind === 'terrain') {
          this.sound.playThud();
          this.streak = 0;
          return;
        }

        if (hit.kind === 'range' && hit.rangeTarget) {
          const isBull = hit.hitZone === 'bullseye';
          const distBonus = Math.round(hit.distanceM * 1.5);
          const pts = (hit.ringPoints ?? 40) + distBonus + (hit.rangeTarget.isMoving ? 60 : 0);
          this.hits++;
          if (isBull) this.vitalHits++;
          this.streak++;
          this.score += pts;
          this.rangeBestShot = Math.max(this.rangeBestShot, pts);
          this.sound.playHit(isBull);

          const zoneTitle = isBull ? 'Bullseye!' : hit.hitZone === 'inner' ? 'Inner Ring' : 'Target Hit';
          this.setShotFeedback(zoneTitle, `${hit.rangeTarget.label} · ${hit.distanceM}m`, pts, isBull);

          this.callbacks.onTrophy({
            id: `trophy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            species: hit.rangeTarget.label,
            distanceM: hit.distanceM,
            hitZone: hit.hitZone ?? 'outer',
            points: pts,
            biome: this.config.biome,
            mode: 'range',
            physics: this.config.physics,
            timestamp: Date.now(),
          });
          this.callbacks.onModeScore('range', this.score, 0);
          this.pushTelemetry();
          return;
        }

        if (hit.kind === 'wildlife' && hit.agent) {
          const agent = hit.agent;
          const isVital = hit.hitZone === 'vital';
          const dmg = isVital ? 140 : 65;
          agent.hp -= dmg;
          this.hits++;
          if (isVital) this.vitalHits++;
          this.streak++;
          this.sound.playHit(isVital);

          if (agent.hp <= 0) {
            agent.state = 'downed';
            agent.downedTimer = 0;
            const distBonus = Math.round(hit.distanceM * 3);
            const vitalMult = isVital ? 1.75 : 1.0;
            const streakBonus = Math.min(200, (this.streak - 1) * 35);
            const pts = Math.round((agent.basePoints + distBonus) * vitalMult + streakBonus);
            this.score += pts;

            this.setShotFeedback(
              isVital ? `Vital Takedown · ${agent.displayName}` : `${agent.displayName} Tagged`,
              `${hit.distanceM}m · ${this.streak > 1 ? `${this.streak}x Streak` : 'Clean Shot'}`,
              pts,
              isVital,
            );

            this.callbacks.onTrophy({
              id: `trophy_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
              species: agent.displayName,
              distanceM: hit.distanceM,
              hitZone: isVital ? 'vital' : 'body',
              points: pts,
              biome: this.config.biome,
              mode: this.config.mode,
              physics: this.config.physics,
              timestamp: Date.now(),
            });
            this.callbacks.onModeScore(this.config.mode, this.score, this.config.mode === 'waves' ? this.waveNumber : 0);

            // Check active Timed Contract progress
            if (this.config.mode === 'contracts' && this.activeContract) {
              const c = this.activeContract;
              const speciesOk = c.species === 'any' || c.species === agent.species;
              const vitalOk = !c.requireVital || isVital;
              const distOk = hit.distanceM >= c.minDistanceM;
              if (speciesOk && vitalOk && distOk) {
                c.currentCount++;
                if (c.currentCount >= c.targetCount) {
                  this.contractsCompleted++;
                  this.score += c.rewardPoints;
                  this.timeRemaining += c.bonusSeconds;
                  this.sound.playContractComplete();
                  this.setShotFeedback(
                    `Contract Complete!`,
                    `+${c.rewardPoints} pts · +${c.bonusSeconds}s bonus`,
                    c.rewardPoints,
                    true,
                  );
                  this.assignNextContract();
                }
              }
            }
          } else {
            // Wounded: predators keep charging, prey flees immediately
            if (!agent.isPredator) {
              agent.state = 'flee';
              agent.stateTimer = 7;
            }
            const pts = 45;
            this.score += pts;
            this.setShotFeedback(`Wounded ${agent.displayName}`, `${hit.distanceM}m · Follow up!`, pts, false);
          }
          this.pushTelemetry();
        }
      },
    );
  }

  private pushTelemetry(): void {
    const predatorsRemaining =
      this.config.mode === 'waves' ? this.agents.filter((a) => a.isPredator && a.state !== 'downed').length : 0;

    this.callbacks.onTelemetry({
      isPlaying: this.isPlaying,
      isPointerLocked: this.isPointerLocked,
      isGameOver: this.isGameOver,
      gameOverReason: this.gameOverReason,
      score: this.score,
      arrowsFired: this.arrowsFired,
      hits: this.hits,
      vitalHits: this.vitalHits,
      streak: this.streak,
      drawPercent: Math.round(this.drawRatio * 100),
      isCrouching: this.isCrouching,
      windSpeed: Number(this.windSpeed.toFixed(1)),
      windAngleDeg: Math.round(((this.windAngleRad * 180) / Math.PI + 360) % 360),
      playerYawDeg: Math.round(((this.playerYaw * 180) / Math.PI + 360) % 360),
      playerHealth: this.playerHealth,
      maxHealth: this.maxHealth,
      waveNumber: this.waveNumber,
      predatorsRemaining,
      timeRemaining: Math.ceil(this.timeRemaining),
      contractsCompleted: this.contractsCompleted,
      activeContract: this.activeContract ? { ...this.activeContract } : null,
      lastShot: this.lastShot,
      damageFlash: this.damageFlash,
      rangeBestShot: this.rangeBestShot,
    });
  }

  private requestPointerLockSafe(): void {
    try {
      const el = this.renderer.domElement;
      if (el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      }
    } catch {
      // Fallback drag-look works automatically
    }
  }

  private exitPointerLockSafe(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // Ignore
    }
  }

  // Event listeners
  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = (): void => {
    this.isPointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.pushTelemetry();
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (!this.isPlaying || this.isGameOver || this.isModalPaused) return;
    if (e.target !== this.renderer.domElement) return;
    this.sound.unlock();

    if (e.button === 0) {
      if (!this.isPointerLocked) {
        this.requestPointerLockSafe();
        this.isDraggingLook = true;
        this.lastPointerX = e.clientX;
        this.lastPointerY = e.clientY;
      }
      this.isDrawing = true;
    } else if (e.button === 2) {
      this.isZooming = true;
    }
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 0) {
      this.isDraggingLook = false;
      if (this.isPlaying && !this.isModalPaused && this.isDrawing) {
        this.releaseArrow();
      }
    } else if (e.button === 2) {
      this.isZooming = false;
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.isPlaying || this.isGameOver || this.isModalPaused) return;
    const sensitivity = this.isZooming ? 0.0014 : 0.0022;
    if (this.isPointerLocked) {
      this.playerYaw -= e.movementX * sensitivity;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - e.movementY * sensitivity, -1.15, 1.15);
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.playerYaw -= dx * 0.0032;
      this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * 0.0032, -1.15, 1.15);
    }
  };

  private onTouchStart = (e: TouchEvent): void => {
    if (!this.isPlaying || this.isGameOver || this.isModalPaused) return;
    if (e.target !== this.renderer.domElement) return;
    if (e.changedTouches.length === 0) return;
    this.sound.unlock();
    const touch = e.changedTouches[0];
    this.activeTouchId = touch.identifier;
    this.lastPointerX = touch.clientX;
    this.lastPointerY = touch.clientY;
    this.isDrawing = true;
  };

  private onTouchMove = (e: TouchEvent): void => {
    if (this.activeTouchId === null || !this.isPlaying || this.isGameOver || this.isModalPaused) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const touch = e.changedTouches[i];
      if (touch.identifier === this.activeTouchId) {
        const dx = touch.clientX - this.lastPointerX;
        const dy = touch.clientY - this.lastPointerY;
        this.lastPointerX = touch.clientX;
        this.lastPointerY = touch.clientY;
        this.playerYaw -= dx * 0.0042;
        this.playerPitch = THREE.MathUtils.clamp(this.playerPitch - dy * 0.0042, -1.15, 1.15);
        break;
      }
    }
  };

  private onTouchEnd = (e: TouchEvent): void => {
    if (this.activeTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === this.activeTouchId) {
        this.activeTouchId = null;
        if (this.isPlaying && !this.isModalPaused && this.isDrawing) {
          this.releaseArrow();
        }
        break;
      }
    }
  };

  private onBlur = (): void => {
    this.keys.clear();
    this.isDrawing = false;
    this.isZooming = false;
    this.isDraggingLook = false;
    this.activeTouchId = null;
    this.drawRatio = 0;
    this.holdDuration = 0;
  };

  private onContextMenu = (e: MouseEvent): void => {
    if (e.target === this.renderer.domElement) {
      e.preventDefault();
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) {
      return;
    }
    if (!this.isPlaying || this.isGameOver || this.isModalPaused) return;
    this.keys.add(e.code);

    if (e.code === 'KeyC') {
      this.isCrouching = !this.isCrouching;
      this.pushTelemetry();
    } else if (e.code === 'KeyB') {
      const next: BowPhysicsMode = this.config.physics === 'realistic' ? 'arcade' : 'realistic';
      this.config.physics = next;
      this.callbacks.onPhysicsShortcut(next);
      this.pushTelemetry();
    } else if (e.code === 'KeyR') {
      this.clearArrows();
    } else if (e.code === 'Space' && !this.isDrawing) {
      e.preventDefault();
      this.sound.unlock();
      this.isDrawing = true;
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    if (e.code === 'Space' && this.isPlaying && !this.isModalPaused && this.isDrawing) {
      this.releaseArrow();
    }
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost?.();
  };

  private onContextRestored = (): void => {
    this.callbacks.onContextRestored?.();
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    window.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('touchstart', this.onTouchStart, { passive: true });
    this.renderer.domElement.addEventListener('touchmove', this.onTouchMove, { passive: true });
    this.renderer.domElement.addEventListener('touchend', this.onTouchEnd, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.exitPointerLockSafe();

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    window.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('touchstart', this.onTouchStart);
    this.renderer.domElement.removeEventListener('touchmove', this.onTouchMove);
    this.renderer.domElement.removeEventListener('touchend', this.onTouchEnd);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.arrowPool.dispose();
    this.clearAgents();
    this.bowRig.dispose();
    this.world?.dispose();
    if (this.terrainMesh) {
      this.terrainMesh.geometry.dispose();
      (this.terrainMesh.material as THREE.Material).dispose();
    }
    this.envRT.dispose();
    this.sound.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
