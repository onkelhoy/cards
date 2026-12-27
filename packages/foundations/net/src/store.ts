import type { State } from "@cards/deck";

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
