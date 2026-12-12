export type BiomeId = 'autumn' | 'winter';
export type GameModeId = 'freeroam' | 'contracts' | 'waves' | 'range';
export type BowPhysicsMode = 'realistic' | 'arcade';
export type WildlifeSpecies = 'stag' | 'fox' | 'boar' | 'wolf' | 'bear' | 'hawk';
export type HitZone = 'vital' | 'body' | 'bullseye' | 'inner' | 'outer';

export interface GameConfig {
  biome: BiomeId;
  mode: GameModeId;
  physics: BowPhysicsMode;
  muted: boolean;
  snapTurnDeg: number;
}

export interface ContractObjective {
  id: string;
  title: string;
  species: WildlifeSpecies | 'any';
  requireVital: boolean;
  minDistanceM: number;
  targetCount: number;
  currentCount: number;
  rewardPoints: number;
  bonusSeconds: number;
}

export interface ShotFeedback {
  id: number;
  label: string;
  detail: string;
  points: number;
  isVital: boolean;
  timestamp: number;
}

export interface TrophyEntry {
  id: string;
  species: string;
  distanceM: number;
  hitZone: HitZone;
  points: number;
  biome: BiomeId;
  mode: GameModeId;
  physics: BowPhysicsMode;
  timestamp: number;
}

export interface LedgerState {
  bestScores: Record<GameModeId, number>;
  longestShotMeters: number;
  totalVitalHits: number;
  totalHits: number;
  bestWave: number;
  trophies: TrophyEntry[];
}

export interface TelemetrySnapshot {
  isPlaying: boolean;
  isPointerLocked: boolean;
  isGameOver: boolean;
  gameOverReason: string;
  score: number;
  arrowsFired: number;
  hits: number;
  vitalHits: number;
  streak: number;
  drawPercent: number;
  isCrouching: boolean;
  windSpeed: number; // m/s
  windAngleDeg: number; // degrees relative to world north
  playerYawDeg: number;
  playerHealth: number;
  maxHealth: number;
  waveNumber: number;
  predatorsRemaining: number;
  timeRemaining: number;
  contractsCompleted: number;
  activeContract: ContractObjective | null;
  lastShot: ShotFeedback | null;
  damageFlash: number; // 0..1
  rangeBestShot: number;
}

export const BIOME_META: Record<
  BiomeId,
  {
    name: string;
    subtitle: string;
    accentHex: string;
    windRange: [number, number];
    elevationLabel: string;
  }
> = {
  autumn: {
    name: 'Golden Autumn Pine',
    subtitle: 'Sunlit ochre canopy, meandering creek bed & sheltered timber clearings',
    accentHex: '#D97706',
    windRange: [1.2, 4.8],
    elevationLabel: '1,240m Valley',
  },
  winter: {
    name: 'Misty Alpine Ridge',
    subtitle: 'Snowbound granite peaks, frosted spruces & brisk high-altitude gusts',
    accentHex: '#38BDF8',
    windRange: [3.0, 8.2],
    elevationLabel: '2,680m Ridge',
  },
};

export const MODE_META: Record<
  GameModeId,
  {
    name: string;
    shortName: string;
    description: string;
  }
> = {
  freeroam: {
    name: 'Free-Roam Stalk & Hunt',
    shortName: 'Free-Roam',
    description: 'Explore the biome freely, stalk grazing herds downwind, and log trophy shots.',
  },
  contracts: {
    name: 'Timed Hunting Contracts',
    shortName: 'Contracts',
    description: 'Complete rolling distance and vital-hit bounties before the 3-minute clock expires.',
  },
  waves: {
    name: 'Predator Defense Waves',
    shortName: 'Predator Waves',
    description: 'Hold the ridge overlook against escalating packs of timber wolves and alpine bears.',
  },
  range: {
    name: 'Archery Range',
    shortName: 'Archery Range',
    description: 'Calibrate your draw on 15m/30m/50m bullseye bales and moving rail wildlife targets.',
  },
};

export const PHYSICS_META: Record<
  BowPhysicsMode,
  {
    name: string;
    shortName: string;
    description: string;
  }
> = {
  realistic: {
    name: 'Realistic Ballistics',
    shortName: 'Realistic',
    description: 'Full gravity drop, live wind drift, progressive limb draw tension, and hold sway.',
  },
  arcade: {
    name: 'Arcade Fast-Draw',
    shortName: 'Arcade',
    description: 'Rapid draw speed, high arrow velocity, and a glowing real-time 3D aim arc.',
  },
};

export const LEDGER_STORAGE_KEY = 'timberline_vr_ledger_v1';
export const CONFIG_STORAGE_KEY = 'timberline_vr_config_v1';

const VALID_BIOMES: readonly BiomeId[] = ['autumn', 'winter'];
const VALID_MODES: readonly GameModeId[] = ['freeroam', 'contracts', 'waves', 'range'];
const VALID_PHYSICS: readonly BowPhysicsMode[] = ['realistic', 'arcade'];
const VALID_HIT_ZONES: readonly HitZone[] = ['vital', 'body', 'bullseye', 'inner', 'outer'];
const VALID_SNAP_DEGS: readonly number[] = [15, 30, 45, 60];

function clampNonNegativeInt(val: unknown, max = 9_999_999): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(max, Math.floor(val)));
}

function isBiomeId(v: unknown): v is BiomeId {
  return typeof v === 'string' && (VALID_BIOMES as readonly string[]).includes(v);
}

function isGameModeId(v: unknown): v is GameModeId {
  return typeof v === 'string' && (VALID_MODES as readonly string[]).includes(v);
}

function isBowPhysicsMode(v: unknown): v is BowPhysicsMode {
  return typeof v === 'string' && (VALID_PHYSICS as readonly string[]).includes(v);
}

function isHitZone(v: unknown): v is HitZone {
  return typeof v === 'string' && (VALID_HIT_ZONES as readonly string[]).includes(v);
}

export function createDefaultConfig(): GameConfig {
  return {
    biome: 'autumn',
    mode: 'freeroam',
    physics: 'realistic',
    muted: false,
    snapTurnDeg: 30,
  };
}

export function sanitizeConfig(raw: unknown): GameConfig {
  const defaults = createDefaultConfig();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<Record<keyof GameConfig, unknown>>;
  const snapCandidate = typeof obj.snapTurnDeg === 'number' && Number.isFinite(obj.snapTurnDeg) ? Math.round(obj.snapTurnDeg) : 30;
  const snapTurnDeg = VALID_SNAP_DEGS.includes(snapCandidate) ? snapCandidate : 30;

  return {
    biome: isBiomeId(obj.biome) ? obj.biome : defaults.biome,
    mode: isGameModeId(obj.mode) ? obj.mode : defaults.mode,
    physics: isBowPhysicsMode(obj.physics) ? obj.physics : defaults.physics,
    muted: Boolean(obj.muted),
    snapTurnDeg,
  };
}

export function createDefaultLedger(): LedgerState {
  return {
    bestScores: {
      freeroam: 0,
      contracts: 0,
      waves: 0,
      range: 0,
    },
    longestShotMeters: 0,
    totalVitalHits: 0,
    totalHits: 0,
    bestWave: 0,
    trophies: [],
  };
}

function sanitizeTrophyEntry(raw: unknown, idx: number): TrophyEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<Record<keyof TrophyEntry, unknown>>;
  if (typeof obj.species !== 'string' || obj.species.trim().length === 0) return null;

  return {
    id: typeof obj.id === 'string' && obj.id.length > 0 ? obj.id.slice(0, 64) : `trophy-${idx}-${Date.now()}`,
    species: obj.species.trim().slice(0, 48),
    distanceM: clampNonNegativeInt(obj.distanceM, 500),
    hitZone: isHitZone(obj.hitZone) ? obj.hitZone : 'body',
    points: clampNonNegativeInt(obj.points, 100_000),
    biome: isBiomeId(obj.biome) ? obj.biome : 'autumn',
    mode: isGameModeId(obj.mode) ? obj.mode : 'freeroam',
    physics: isBowPhysicsMode(obj.physics) ? obj.physics : 'realistic',
    timestamp: clampNonNegativeInt(obj.timestamp, Number.MAX_SAFE_INTEGER) || Date.now(),
  };
}

export function sanitizeLedger(raw: unknown): LedgerState {
  const defaults = createDefaultLedger();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Partial<Record<keyof LedgerState, unknown>>;
  const scoresRaw = obj.bestScores && typeof obj.bestScores === 'object' ? (obj.bestScores as Record<string, unknown>) : {};

  const trophies: TrophyEntry[] = [];
  if (Array.isArray(obj.trophies)) {
    for (let i = 0; i < Math.min(obj.trophies.length, 40); i++) {
      const clean = sanitizeTrophyEntry(obj.trophies[i], i);
      if (clean) trophies.push(clean);
    }
  }

  return {
    bestScores: {
      freeroam: clampNonNegativeInt(scoresRaw.freeroam),
      contracts: clampNonNegativeInt(scoresRaw.contracts),
      waves: clampNonNegativeInt(scoresRaw.waves),
      range: clampNonNegativeInt(scoresRaw.range),
    },
    longestShotMeters: clampNonNegativeInt(obj.longestShotMeters, 500),
    totalVitalHits: clampNonNegativeInt(obj.totalVitalHits),
    totalHits: clampNonNegativeInt(obj.totalHits),
    bestWave: clampNonNegativeInt(obj.bestWave, 999),
    trophies,
  };
}

export function loadLedger(): LedgerState {
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    if (!raw) return createDefaultLedger();
    return sanitizeLedger(JSON.parse(raw));
  } catch {
    return createDefaultLedger();
  }
}

export function saveLedger(ledger: LedgerState): void {
  try {
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(sanitizeLedger(ledger)));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export function loadConfig(): GameConfig {
  try {
    const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
    if (!raw) return createDefaultConfig();
    return sanitizeConfig(JSON.parse(raw));
  } catch {
    return createDefaultConfig();
  }
}

export function saveConfig(config: GameConfig): void {
  try {
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(sanitizeConfig(config)));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}
