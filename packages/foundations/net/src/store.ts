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

export const loadName = () => String(read<string>(device, "cards:name") ?? "");
export const saveName = (name: string) => write(device, "cards:name", name);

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
