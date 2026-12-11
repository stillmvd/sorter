import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type Orientation = "portrait" | "landscape" | "square";

export type Card = {
  id: number;
  fileName: string;
  path: string;
  origin: string;
  size: number;
  takenAt: number | null;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  orientation: Orientation | null;
  frames: number;
  stage: "new" | "meta" | "frames" | "embedded" | "broken";
  error: string | null;
  status: "in_deck" | "deferred" | "placed" | "gone";
  kind: "video" | "photo";
  camera: string | null;
  takenFrom: "exif" | "name" | "file" | null;
  seriesId: number | null;
};

export type Kind = "all" | "video" | "photo";

export type SeriesView = { id: number; best: number; cards: Card[] };

export type Pile = {
  id: number;
  name: string;
  key: string | null;
  isTrash: boolean;
  count: number;
  examples: number;
};

export type Method = "key" | "hint" | "search" | "table" | "drag" | "new_pile" | "dirs";

export type MoveItem = {
  cardId: number | null;
  fileName: string;
  finalName: string | null;
  fromPath: string;
  toPath: string | null;
};

export type Move = {
  id: number;
  at: number;
  method: Method;
  pileId: number;
  pileName: string;
  isTrash: boolean;
  state: "pending" | "done" | "undoing" | "undone" | "failed";
  error: string | null;
  review: string | null;
  items: MoveItem[];
};

export type Hint = { pileId: number; score: number };

export type Hints = { enabled: boolean; ready: boolean; examples: number; hints: Hint[] };

export type DupeKind = "exact" | "same" | "trim" | "crop";

export type Place = "deck" | "pile" | "folder";

export type GroupItem = {
  path: string;
  where: Place;
  folder?: string;
  pileName: string | null;
  pileSub: string | null;
  cardId: number | null;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  bitrate: number | null;
  size: number;
  takenAt: number | null;
  best: boolean;
};

export type DupeGroup = {
  kind: DupeKind;
  confidence: number;
  trim: [number, number, number] | null;
  items: GroupItem[];
  pairs: [string, string][];
};

export type DupesScope = "off" | "deck" | "all" | "search";

export type SearchSummary = {
  piles: string[];
  deck: boolean;
  folders: string[];
  skipped: string[];
  state: "running" | "done";
  files: number;
};

export type DupeGroups = { groups: DupeGroup[]; printed: number; total: number; scope: DupesScope; search: SearchSummary | null };

export type DupesEstimate = { deck: number; table: number; piles: number; pending: number; minutes: number };

export type SearchPreview = { total: number; roots: { path: string; files: number; error?: string | null }[] };

export type DupeView = {
  path: string;
  where: Place;
  pileName: string | null;
  pileSub: string | null;
  cardId: number | null;
  kind: DupeKind;
  confidence: number;
  offsetMs: number | null;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  bitrate: number | null;
  size: number;
  takenAt: number | null;
  visual: number | null;
  audio: number | null;
  semantic: number | null;
  better: boolean;
};

export const pileLabel = (d: { pileName: string | null; pileSub: string | null }) =>
  d.pileSub ? `${d.pileName} / ${d.pileSub}` : (d.pileName ?? "");

export const placeLabel = (d: GroupItem) =>
  d.where === "pile" ? `в стопке «${pileLabel(d)}»` : d.where === "folder" ? `в папке ${d.folder ?? ""}` : "в колоде";

export type Settings = Partial<
  Record<"review_id" | "table_path" | "hints_enabled" | "theme" | "muted" | "mode" | "volume" | "kind_filter" | "series_rest" | "dupes_enabled" | "dupes_scope" | "dupe_search", string>
>;

export type KindCounts = { left: number; placed: number };

export type Developing = {
  done: number;
  total: number;
  paused: boolean;
  printed: number;
  prints: number;
  hints: boolean;
  embedded: number;
  stage: "frames" | "dupes" | "hints" | "done";
  speed: number;
  ready: boolean;
  scope: DupesScope;
  search: boolean;
};

export type AppState = {
  cacheDir: string;
  developing: Developing;
  settings: Settings;
  deck: { total: number; left: number; placed: number; byKind: { video: KindCounts; photo: KindCounts } };
  piles: Pile[];
  missing: ("table" | "deck")[];
  review: string | null;
};

export type RootView = {
  path: string;
  name: string;
  dirs: number;
  video: number;
  photo: number;
  online: boolean;
  reading: number | null;
};

export type TableView = { path: string; name: string; piles: number; online: boolean };

export type RootError = { path: string; code: string; message: string; reviewId: number | null };

export type Merged = { path: string; name: string; reviewId: number; label: string };

export type Draft = { roots: RootView[]; table: TableView | null; errors: RootError[]; merged: Merged[] };

export type ReviewView = {
  id: number;
  label: string;
  roots: RootView[];
  table: string;
  left: number;
  total: number;
  openedAt: number;
  next: Card | null;
  online: boolean;
  gone: string | null;
  empty: number;
};

export type Home = { draft: Draft; reviews: ReviewView[]; tidy: ReviewView[]; last: number | null };

export type AppError = { code: string; message: string };

export function errorText(e: unknown): string {
  if (e && typeof e === "object" && "message" in e) return String((e as AppError).message);
  return String(e);
}

export const media = (path: string) => convertFileSrc(path, "media");

export const isPhotoPath = (path: string) => /\.(jpe?g|png|webp|gif|nef|nrw|arw)$/i.test(path);
export const isRawPath = (path: string) => /\.(nef|nrw|arw)$/i.test(path);

export const frameSrc = (cacheDir: string, card: Card, i: number) =>
  `${media([cacheDir, card.id, `${i}.jpg`].join("\\"))}?s=${card.stage}${card.frames}`;

export const onCards = (fn: (cards: Card[]) => void) => listen<Card[]>("develop://cards", (e) => fn(e.payload));
export const mergeCards = (list: Card[], fresh: Card[]) => {
  const byId = new Map(fresh.map((c) => [c.id, c]));
  return list.some((c) => byId.has(c.id)) ? list.map((c) => (byId.has(c.id) ? { ...c, ...byId.get(c.id) } : c)) : list;
};
export const onDeckChanged = (fn: (d: { added: Card[]; gone: number[] }) => void) =>
  listen<{ added: Card[]; gone: number[] }>("deck://changed", (e) => fn(e.payload));
export const onPilesChanged = (fn: (p: Pile[]) => void) => listen<Pile[]>("piles://changed", (e) => fn(e.payload));
export const onHintsChanged = (fn: () => void) => listen("hints://changed", () => fn());
export const onReading = (fn: (r: { path: string; found: number }) => void) =>
  listen<{ path: string; found: number }>("deck://reading", (e) => fn(e.payload));
export const onRoots = (fn: () => void) => listen("deck://roots", () => fn());
export const onSeries = (fn: () => void) => listen("deck://series", () => fn());
export const onDupesChanged = (fn: () => void) => listen("dupes://changed", () => fn());
export const onOpenFolder = (fn: (path: string) => void) => listen<string>("open://folder", (e) => fn(e.payload));
export const onProgress = (fn: (p: Developing) => void) => listen<Developing>("develop://progress", (e) => fn(e.payload));

export const ipc = {
  getState: () => invoke<AppState>("get_state"),
  takeIncoming: () => invoke<string | null>("take_incoming"),
  home: () => invoke<Home>("home"),
  addRoots: (paths: string[]) => invoke<Draft>("add_roots", { paths }),
  removeRoot: (path: string) => invoke<Draft>("remove_root", { path }),
  setDraftTable: (path: string) => invoke<Draft>("set_draft_table", { path }),
  stopReading: () => invoke<void>("stop_reading"),
  startReview: () => invoke<ReviewView>("start_review"),
  openReview: (id: number) => invoke<ReviewView>("open_review", { id }),
  dropReview: (id: number) => invoke<void>("drop_review", { id }),
  restoreReview: (id: number) => invoke<void>("restore_review", { id }),
  keepDirs: (id: number) => invoke<void>("keep_dirs", { id }),
  tidyReview: (id: number) => invoke<number>("tidy_review", { id }),
  relocateRoot: (id: number, old: string, path: string) => invoke<Home>("relocate_root", { id, old, path }),
  closeReview: () => invoke<void>("close_review"),
  recheck: () => invoke<Home>("recheck"),
  setSetting: (key: string, value: string) => invoke<void>("set_setting_cmd", { key, value }),
  deckWindow: (from: number, count: number, kind: Kind = "all") => invoke<Card[]>("deck_window", { from, count, kind }),
  deckSeries: () => invoke<SeriesView[]>("deck_series"),
  placeSeries: (seriesId: number, keep: number[], pileId: number, rest: "trash" | "keep", method: Method) =>
    invoke<{ move: Move; piles: Pile[] }>("place_series", { seriesId, keep, pileId, rest, method }),
  splitSeries: (seriesId: number) => invoke<Card[]>("split_series", { seriesId }),
  place: (cardIds: number[], pileId: number, method: Method) =>
    invoke<{ move: Move; piles: Pile[] }>("place", { cardIds, pileId, method }),
  defer: (cardId: number) => invoke<void>("defer", { cardId }),
  undoLast: () => invoke<{ move: Move | null; cards: Card[]; piles: Pile[] }>("undo_last"),
  undoMove: (moveId: number) => invoke<{ move: Move | null; cards: Card[]; piles: Pile[] }>("undo_move", { moveId }),
  undoSince: (since: number) => invoke<{ undone: number; failed: string[] }>("undo_since", { since }),
  journal: (before: number | null, limit: number) => invoke<Move[]>("journal", { before, limit }),
  cacheInfo: () => invoke<{ bytes: number; cards: number }>("cache_info"),
  clearCache: () => invoke<number>("clear_cache"),
  journalStats: () => invoke<{ moves: number; cards: number; hinted: number }>("journal_stats"),
  createPile: (name: string) => invoke<Pile[]>("create_pile", { name }),
  renamePile: (pileId: number, name: string) => invoke<Pile[]>("rename_pile", { pileId, name }),
  setPileKey: (pileId: number, key: string | null) => invoke<Pile[]>("set_pile_key", { pileId, key }),
  removePile: (pileId: number) => invoke<Pile[]>("remove_pile", { pileId }),
  hints: (cardIds: number[]) => invoke<Hints>("hints", { cardIds }),
  dupesFor: (cardId: number) => invoke<DupeView[]>("dupes_for", { cardId }),
  dismissDupe: (a: string, b: string) => invoke<void>("dismiss_dupe", { a, b }),
  dupeGroups: () => invoke<DupeGroups>("dupe_groups"),
  playable: (cardId: number) => invoke<string>("playable", { cardId }),
  trashCopies: (paths: string[]) => invoke<{ move: Move; piles: Pile[] }>("trash_copies", { paths }),
  emptyDirs: () => invoke<string[]>("empty_dirs"),
  trashDirs: (paths: string[]) => invoke<{ move: Move; piles: Pile[] }>("trash_dirs", { paths }),
  replaceCopy: (cardId: number, worsePath: string) =>
    invoke<{ move: Move; piles: Pile[] }>("replace_copy", { cardId, worsePath }),
  developControl: (pause: boolean) => invoke<void>("develop_control", { pause }),
  dupesEstimate: (scope: "deck" | "all") => invoke<DupesEstimate>("dupes_estimate", { scope }),
  searchPreview: (piles: string[], deck: boolean, folders: string[]) =>
    invoke<SearchPreview>("search_preview", { piles, deck, folders }),
  searchStart: (piles: string[], deck: boolean, folders: string[]) => invoke<void>("search_start", { piles, deck, folders }),
  searchClear: () => invoke<void>("search_clear"),
};
