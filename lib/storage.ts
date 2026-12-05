export type SaveData = {
  v: 1;
  muted: boolean;
  haptics: boolean;
  scores: Record<string, number>;
  labels: Record<string, string>;
  blobs: Record<string, unknown>;
};

export const liveSettings = {
  muted: false,
  haptics: true,
};

const KEY = "film-pocket-v1";

function notify() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("film-pocket"));
}

const EMPTY: SaveData = { v: 1, muted: false, haptics: true, scores: {}, labels: {}, blobs: {} };

let cachedRaw: string | null | undefined;
let cachedSave: SaveData = EMPTY;

function parseSave(raw: string | null): SaveData {
  if (!raw) return EMPTY;
  try {
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    return {
      v: 1,
      muted: Boolean(parsed.muted),
      haptics: parsed.haptics !== false,
      scores: parsed.scores && typeof parsed.scores === "object" ? parsed.scores : {},
      labels: parsed.labels && typeof parsed.labels === "object" ? parsed.labels : {},
      blobs: parsed.blobs && typeof parsed.blobs === "object" ? parsed.blobs : {},
    };
  } catch {
    return EMPTY;
  }
}

function remember(data: SaveData) {
  liveSettings.muted = data.muted;
  liveSettings.haptics = data.haptics;
}

export function loadSave(): SaveData {
  if (typeof window === "undefined") return EMPTY;
  const raw = window.localStorage.getItem(KEY);
  if (cachedRaw !== undefined && raw === cachedRaw) return cachedSave;
  cachedRaw = raw;
  cachedSave = parseSave(raw);
  remember(cachedSave);
  return cachedSave;
}

export function getServerSave(): SaveData {
  return EMPTY;
}

export function subscribeSave(listener: () => void) {
  if (typeof window === "undefined") return () => undefined;
  const onStorage = (event: StorageEvent) => {
    if (event.key && event.key !== KEY) return;
    cachedRaw = undefined;
    listener();
  };
  window.addEventListener("film-pocket", listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("film-pocket", listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function writeSave(data: SaveData) {
  if (typeof window === "undefined") return;
  cachedSave = data;
  cachedRaw = JSON.stringify(data);
  remember(data);
  window.localStorage.setItem(KEY, cachedRaw);
  notify();
}

export function updateSave(mutator: (data: SaveData) => void) {
  const current = loadSave();
  const next: SaveData = {
    v: 1,
    muted: current.muted,
    haptics: current.haptics,
    scores: { ...current.scores },
    labels: { ...current.labels },
    blobs: { ...current.blobs },
  };
  mutator(next);
  writeSave(next);
  return next;
}

export function recordScore(slug: string, score: number, mode: "high" | "low") {
  if (!Number.isFinite(score)) return;
  const prev = loadSave().scores[slug];
  const better =
    mode === "high" ? prev == null || score > prev : score > 0 && (prev == null || score < prev);
  if (!better) return;
  updateSave((data) => {
    data.scores[slug] = score;
  });
}

export function recordLabel(slug: string, label: string) {
  if (loadSave().labels[slug] === label) return;
  updateSave((data) => {
    data.labels[slug] = label;
  });
}

export function readBlob<T>(slug: string): T | null {
  const value = loadSave().blobs[slug];
  if (value == null || typeof value !== "object") return null;
  return value as T;
}

export function writeBlob(slug: string, value: unknown) {
  updateSave((data) => {
    data.blobs[slug] = value;
  });
}

export function resetStoredGame(slug: string) {
  if (slug === "story") {
    updateSave((data) => {
      const prev = data.blobs.story as { endings?: string[] } | undefined;
      data.blobs.story = {
        nodeId: "alley",
        flags: [],
        endings: prev?.endings ?? [],
      };
    });
    return;
  }
  if (slug === "d20-dungeon") {
    updateSave((data) => {
      const prev = data.blobs["d20-dungeon"] as { endings?: string[] } | undefined;
      data.blobs["d20-dungeon"] = {
        v: 2,
        run: null,
        endings: Array.isArray(prev?.endings) ? prev.endings : [],
      };
    });
    return;
  }
  if (slug === "battler" || slug === "poker" || slug === "mahjong" || slug === "blackjack" || slug === "gostop") {
    updateSave((data) => {
      delete data.blobs[slug];
    });
  }
}

export function formatRecord(
  slug: string,
  track: "high" | "low" | "label",
  save: SaveData | null,
  ready: boolean,
) {
  if (!ready || !save) return "기록 확인 중";
  if (track === "label") return save.labels[slug] ?? "아직 없음";
  const score = save.scores[slug];
  if (score == null) return "아직 없음";
  if (slug === "mines") return `최고 ${score.toFixed(1)}초`;
  if (slug === "battler" || slug === "d20-dungeon") return `최고 ${score}층`;
  if (track === "low") return `최고 ${score}`;
  return `최고 ${Math.floor(score).toLocaleString("ko-KR")}`;
}
