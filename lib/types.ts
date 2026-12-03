export type GameProps = {
  paused: boolean;
  onScore: (score: number) => void;
  onProgress: (label: string) => void;
  onRestart: () => void;
};

export type Track = "high" | "low" | "label";

export type ResetMode = "round" | "story" | "run" | "keep";

export type CategoryId =
  | "arcade"
  | "puzzle"
  | "story"
  | "cards"
  | "tycoon"
  | "collect"
  | "mission";

export type GameMeta = {
  slug: string;
  name: string;
  emoji: string;
  category: CategoryId;
  track: Track;
  scroll: boolean;
  reset: ResetMode;
  hint: string;
};
