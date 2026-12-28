import { cleanDraft, PRESETS, sameGame, type Draft, type State } from "@cards/deck";

/** Things kept for a reload. Private mode or a full storage only means they aren't. */
function read<T>(storage: () => Storage, key: string): T | null {
    try { return JSON.parse(storage().getItem(key) ?? "null") as T | null; }
    catch { return null; }
}
function write(storage: () => Storage, key: string, value: unknown) {
    try
    {
        if (value === null) storage().removeItem(key);
        else storage().setItem(key, JSON.stringify(value));
    }
    catch { /* fine */ }
}
const tab = () => sessionStorage;
const device = () => localStorage;

export const saveName = (name: string) => write(device, "cards:name", name);

const BOBS = ["Bob", "Bobirino", "Bobby", "McBob", "Bobbiruny", "Bobster", "Bobzilla", "Sir Bob", "Bobinator", "Bobcat", "Bobsled", "Von Bob", "Bobalicious", "Kebob", "Bobbington"];

/** What I call myself. Until I say so I'm some Bob, and stay that Bob. (A browser can't tell what a phone is called.) */
export function loadName(): string {
    const kept = String(read<string>(device, "cards:name") ?? "").trim();
    if (kept && kept !== "null") return kept;
    const name = BOBS[Math.floor(Math.random() * BOBS.length)];
    saveName(name);
    return name;
}

/** This tab's own secret: the host knows us by it after a reload. */
export function myKey() {
    const kept = read<string>(tab, "cards:key");
    if (kept) return kept;
    const key = crypto.randomUUID();
    write(tab, "cards:key", key);
    return key;
}

/** The table I hold: `code` is null when I play alone. */
export type Saved = { code: string | null; state: State };
export const loadTable = () => read<Saved>(tab, "cards:table");
export const saveTable = (saved: Saved | null) => write(tab, "cards:table", saved);

/** The code of the table I sit at, to go back to. */
export const loadSeat = () => read<string>(tab, "cards:seat");
export const saveSeat = (code: string | null) => write(tab, "cards:seat", code);

// ------------------------------------------------------------------ my games

/** `mine`: I made it, else it came from a table I played at. */
export type Kept = { draft: Draft; mine: boolean };
const GAMES = "cards:games";

export function loadGames(): Kept[] {
    const saved = read<unknown[]>(device, GAMES);
    return (Array.isArray(saved) ? saved : []).flatMap(entry => {
        const { draft, mine } = (entry ?? {}) as Partial<Kept>;
        const clean = cleanDraft(draft);
        return clean ? [{ draft: clean, mine: !!mine }] : [];
    });
}

export function saveGame(draft: Draft, mine = true) {
    const games = loadGames(), at = games.findIndex(other => other.draft.id === draft.id);
    if (at < 0) games.push({ draft, mine });
    else games[at] = { draft, mine };
    write(device, GAMES, games);
    // another game now, its times don't count any more
    if (mine) write(device, BEST, Object.fromEntries(Object.entries(times()).filter(([key]) => !key.startsWith(draft.id))));
}

export const removeGame = (id: string) => write(device, GAMES, loadGames().filter(other => other.draft.id !== id));

/**
 * Keeps the game of a table I play at. One I have already under any name is left alone, a newer version
 * of the same one replaces it, and a different one with a name I use becomes "Ada's Skitgubbe".
 */
export function receiveGame(raw: unknown) {
    const draft = cleanDraft(raw);
    if (!draft) return;
    const games = loadGames(), all = [...PRESETS.map(preset => preset.draft!), ...games.map(other => other.draft)];
    if (all.some(other => sameGame(other, draft))) return;
    const old = games.find(other => other.draft.id === draft.id);
    if (old?.mine || PRESETS.some(preset => preset.id === draft.id)) return;
    if (all.some(other => other.id !== draft.id && other.name.toLowerCase() === draft.name.toLowerCase()) && draft.author) draft.name = `${draft.author}'s ${draft.name}`.slice(0, 40);
    saveGame(draft, false);
}

// ------------------------------------------------------------------ best times

const BEST = "cards:best";
const times = () => {
    const kept = read<Record<string, number>>(device, BEST);
    return kept && typeof kept === "object" ? kept : {};
};
const timeKey = (game: string, decks: number) => `${game} ${decks}`;

export const bestTime = (game: string, decks: number): number | null => Number(times()[timeKey(game, decks)]) || null;

/** Keeps it when it's the fastest. `before` is what there was to beat. */
export function saveTime(game: string, decks: number, ms: number) {
    const before = bestTime(game, decks);
    if (!before || ms < before) write(device, BEST, { ...times(), [timeKey(game, decks)]: ms });
    return before;
}
