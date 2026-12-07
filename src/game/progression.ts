import { CHARACTER_SKINS, JUMP_TRAILS } from './cosmetics';
import type { MapId, MapRecord, MedalThresholds, MedalTier, PlayerProgression } from './types';

const STORAGE_KEY = 'skyblock_obby_progression_v1';

const VALID_SKIN_IDS = new Set(CHARACTER_SKINS.map((s) => s.id));
const VALID_TRAIL_IDS = new Set(JUMP_TRAILS.map((t) => t.id));
const VALID_MEDALS = new Set<MedalTier>(['gold', 'silver', 'bronze']);

function createDefaultProgression(): PlayerProgression {
  return {
    coins: 0,
    unlockedSkins: ['cobalt-runner'],
    equippedSkin: 'cobalt-runner',
    unlockedTrails: ['none'],
    equippedTrail: 'none',
    records: {
      'sky-islands': { bestTime: null, bestMedal: null },
      'candy-rush': { bestTime: null, bestMedal: null },
      'neon-tower': { bestTime: null, bestMedal: null },
    },
  };
}

function sanitizeMapRecord(raw: unknown): MapRecord {
  if (!raw || typeof raw !== 'object') {
    return { bestTime: null, bestMedal: null };
  }
  const rec = raw as Partial<MapRecord>;
  const bestTime =
    typeof rec.bestTime === 'number' && Number.isFinite(rec.bestTime) && rec.bestTime > 0
      ? Number(rec.bestTime.toFixed(3))
      : null;
  const bestMedal =
    typeof rec.bestMedal === 'string' && VALID_MEDALS.has(rec.bestMedal as MedalTier)
      ? (rec.bestMedal as MedalTier)
      : null;
  return { bestTime, bestMedal };
}

function sanitizeProgression(raw: unknown): PlayerProgression | null {
  if (!raw || typeof raw !== 'object') return null;
  const parsed = raw as Partial<PlayerProgression>;

  const coins =
    typeof parsed.coins === 'number' && Number.isFinite(parsed.coins) && parsed.coins >= 0
      ? Math.floor(parsed.coins)
      : 0;

  const unlockedSkinsSet = new Set<string>(['cobalt-runner']);
  if (Array.isArray(parsed.unlockedSkins)) {
    for (const id of parsed.unlockedSkins) {
      if (typeof id === 'string' && VALID_SKIN_IDS.has(id)) {
        unlockedSkinsSet.add(id);
      }
    }
  }
  const unlockedSkins = Array.from(unlockedSkinsSet);
  const equippedSkin =
    typeof parsed.equippedSkin === 'string' && unlockedSkinsSet.has(parsed.equippedSkin)
      ? parsed.equippedSkin
      : 'cobalt-runner';

  const unlockedTrailsSet = new Set<string>(['none']);
  if (Array.isArray(parsed.unlockedTrails)) {
    for (const id of parsed.unlockedTrails) {
      if (typeof id === 'string' && VALID_TRAIL_IDS.has(id)) {
        unlockedTrailsSet.add(id);
      }
    }
  }
  const unlockedTrails = Array.from(unlockedTrailsSet);
  const equippedTrail =
    typeof parsed.equippedTrail === 'string' && unlockedTrailsSet.has(parsed.equippedTrail)
      ? parsed.equippedTrail
      : 'none';

  const rawRecords =
    parsed.records && typeof parsed.records === 'object'
      ? (parsed.records as Record<string, unknown>)
      : {};

  return {
    coins,
    unlockedSkins,
    equippedSkin,
    unlockedTrails,
    equippedTrail,
    records: {
      'sky-islands': sanitizeMapRecord(rawRecords['sky-islands']),
      'candy-rush': sanitizeMapRecord(rawRecords['candy-rush']),
      'neon-tower': sanitizeMapRecord(rawRecords['neon-tower']),
    },
  };
}

export function loadProgression(): PlayerProgression {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProgression();
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeProgression(parsed) ?? createDefaultProgression();
  } catch {
    return createDefaultProgression();
  }
}

export function saveProgression(prog: PlayerProgression): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prog));
  } catch {
    // ignore storage errors
  }
}

/**
 * Encodes current PlayerProgression into a portable Base64 Save Code.
 */
export function exportSaveCode(): string {
  const prog = loadProgression();
  const payload = JSON.stringify({ v: 1, data: prog });
  const bytes = new TextEncoder().encode(payload);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Validates and restores PlayerProgression from a Base64 Save Code.
 */
export function importSaveCode(rawCode: string): {
  ok: boolean;
  progression: PlayerProgression;
  error?: string;
} {
  const trimmed = rawCode.trim();
  if (!trimmed) {
    return {
      ok: false,
      progression: loadProgression(),
      error: 'Paste a save code first.',
    };
  }

  try {
    const binary = atob(trimmed);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    const jsonText = new TextDecoder().decode(bytes);
    const decoded = JSON.parse(jsonText) as { v?: number; data?: unknown };

    const candidate = decoded && typeof decoded === 'object' && 'data' in decoded
      ? decoded.data
      : decoded;

    if (
      !candidate ||
      typeof candidate !== 'object' ||
      !('records' in candidate) ||
      !('coins' in candidate)
    ) {
      return {
        ok: false,
        progression: loadProgression(),
        error: 'Invalid save code format.',
      };
    }

    const sanitized = sanitizeProgression(candidate);
    if (!sanitized) {
      return {
        ok: false,
        progression: loadProgression(),
        error: 'Could not read progress from save code.',
      };
    }

    saveProgression(sanitized);
    return { ok: true, progression: sanitized };
  } catch {
    return {
      ok: false,
      progression: loadProgression(),
      error: 'Invalid save code. Please check that you copied the full code.',
    };
  }
}

export function resetAllProgression(): PlayerProgression {
  const fresh = createDefaultProgression();
  saveProgression(fresh);
  return fresh;
}

export function evaluateMedal(timeSeconds: number, thresholds: MedalThresholds): MedalTier {
  if (timeSeconds <= thresholds.goldSeconds) return 'gold';
  if (timeSeconds <= thresholds.silverSeconds) return 'silver';
  return 'bronze';
}

const MEDAL_RANK: Record<MedalTier, number> = {
  gold: 3,
  silver: 2,
  bronze: 1,
};

export function recordMapCompletion(
  mapId: MapId,
  clearTime: number,
  thresholds: MedalThresholds,
  bonusCoins: number,
): {
  progression: PlayerProgression;
  medal: MedalTier;
  isNewBest: boolean;
} {
  const prog = loadProgression();
  const medal = evaluateMedal(clearTime, thresholds);
  const existing = prog.records[mapId];

  const isNewBest = existing.bestTime === null || clearTime < existing.bestTime;
  const nextBestTime = isNewBest ? clearTime : existing.bestTime;

  const nextBestMedal =
    existing.bestMedal === null || MEDAL_RANK[medal] > MEDAL_RANK[existing.bestMedal]
      ? medal
      : existing.bestMedal;

  prog.records[mapId] = {
    bestTime: nextBestTime,
    bestMedal: nextBestMedal,
  };
  prog.coins += bonusCoins;

  saveProgression(prog);
  return { progression: prog, medal, isNewBest };
}

export function addCoinsToWallet(amount: number): PlayerProgression {
  const prog = loadProgression();
  prog.coins = Math.max(0, prog.coins + amount);
  saveProgression(prog);
  return prog;
}

export function purchaseOrEquipSkin(skinId: string): {
  progression: PlayerProgression;
  action: 'equipped' | 'unlocked' | 'insufficient';
} {
  const spec = CHARACTER_SKINS.find((s) => s.id === skinId);
  const prog = loadProgression();
  if (!spec) return { progression: prog, action: 'insufficient' };

  if (prog.unlockedSkins.includes(skinId)) {
    prog.equippedSkin = skinId;
    saveProgression(prog);
    return { progression: prog, action: 'equipped' };
  }

  if (prog.coins < spec.cost) {
    return { progression: prog, action: 'insufficient' };
  }

  prog.coins -= spec.cost;
  prog.unlockedSkins.push(skinId);
  prog.equippedSkin = skinId;
  saveProgression(prog);
  return { progression: prog, action: 'unlocked' };
}

export function purchaseOrEquipTrail(trailId: string): {
  progression: PlayerProgression;
  action: 'equipped' | 'unlocked' | 'insufficient';
} {
  const spec = JUMP_TRAILS.find((t) => t.id === trailId);
  const prog = loadProgression();
  if (!spec) return { progression: prog, action: 'insufficient' };

  if (prog.unlockedTrails.includes(trailId)) {
    prog.equippedTrail = trailId;
    saveProgression(prog);
    return { progression: prog, action: 'equipped' };
  }

  if (prog.coins < spec.cost) {
    return { progression: prog, action: 'insufficient' };
  }

  prog.coins -= spec.cost;
  prog.unlockedTrails.push(trailId);
  prog.equippedTrail = trailId;
  saveProgression(prog);
  return { progression: prog, action: 'unlocked' };
}
