export type MapId = 'sky-islands' | 'candy-rush' | 'neon-tower';

export type PlatformMaterialKind = 'grass' | 'wood' | 'candy' | 'neon';

export type BlockKind = 'start' | 'standard' | 'checkpoint' | 'finish';

export type MedalTier = 'gold' | 'silver' | 'bronze';

export interface MedalThresholds {
  goldSeconds: number;
  silverSeconds: number;
}

export interface CoinSpec {
  id: string;
  x: number;
  y: number;
  z: number;
}

export interface BouncePadSpec {
  offsetX: number;
  offsetZ: number;
  halfSize: number;
  launchVelocity: number;
}

export interface SpeedPadSpec {
  offsetX: number;
  offsetZ: number;
  halfWidth: number;
  halfDepth: number;
  durationSeconds: number;
  speedMultiplier: number;
}

export interface MovingPlatformSpec {
  axis: 'x' | 'z';
  range: number;
  speed: number;
  phase?: number;
}

export interface PlatformBlock {
  id: number;
  label: string;
  kind: BlockKind;
  materialKind: PlatformMaterialKind;
  accentColor?: number;
  trimColor?: number;
  checkpointNumber?: number;
  bouncePad?: BouncePadSpec;
  speedPad?: SpeedPadSpec;
  moving?: MovingPlatformSpec;
  disappearAfter?: number;
  x: number;
  topY: number;
  z: number;
  width: number;
  height: number;
  depth: number;
}

export interface MapTheme {
  skyColor: number;
  fogColor: number;
  fogDensity: number;
  hemiSkyColor: number;
  hemiGroundColor: number;
  hemiIntensity: number;
  sunColor: number;
  sunIntensity: number;
  rimColor: number;
  rimIntensity: number;
  cloudColor: number;
  sceneryTopColor: number;
  sceneryBaseColor: number;
  isDark: boolean;
}

export interface MapDefinition {
  id: MapId;
  title: string;
  displayName: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  tagline: string;
  features: string;
  totalCheckpoints: number;
  medals: MedalThresholds;
  completionBonusCoins: number;
  theme: MapTheme;
  blocks: PlatformBlock[];
  coins: CoinSpec[];
}

export interface CharacterSkinSpec {
  id: string;
  name: string;
  cost: number;
  jacketColor: number;
  accentColor: number;
  capColor: number;
  pantsColor: number;
  shoeColor: number;
  visorColor: number;
  swatchHex: [string, string, string];
}

export interface JumpTrailSpec {
  id: string;
  name: string;
  cost: number;
  primaryColor: number;
  secondaryColor: number;
  swatchHex: [string, string];
}

export interface MapRecord {
  bestTime: number | null;
  bestMedal: MedalTier | null;
}

export interface PlayerProgression {
  coins: number;
  unlockedSkins: string[];
  equippedSkin: string;
  unlockedTrails: string[];
  equippedTrail: string;
  records: Record<MapId, MapRecord>;
}

export interface PhysicsConstants {
  moveSpeed: number;
  groundAccel: number;
  groundDecel: number;
  airAccel: number;
  gravity: number;
  jumpVelocity: number;
  coyoteTimeMs: number;
  jumpBufferMs: number;
  playerHalfWidth: number;
  playerHeight: number;
  fallDropOffset: number;
}

export interface InputState {
  moveX: number;
  moveY: number;
  jumpJustPressed: boolean;
  jumpHeld: boolean;
}

export interface GameHudSnapshot {
  mapId: MapId;
  mapName: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  checkpointNumber: number;
  totalCheckpoints: number;
  elapsedSeconds: number;
  falls: number;
  speedBoostActive: boolean;
  totalCoins: number;
  runCoinsCollected: number;
  runTotalCoins: number;
  completed: boolean;
  completionTime: number | null;
  awardedMedal: MedalTier | null;
  bonusCoinsAwarded: number;
  isNewBest: boolean;
  bestTime: number | null;
  goldSeconds: number;
  silverSeconds: number;
  checkpointBanner: string | null;
}
