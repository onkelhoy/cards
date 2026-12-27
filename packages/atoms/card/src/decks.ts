export type DeckName = "pixel" | "bath" | "folk";
export const DECKS: { id: DeckName; name: string }[] = [{ id: "pixel", name: "Pixel" }, { id: "bath", name: "Bath" }, { id: "folk", name: "Folk" }];

const KEY = "cards:deck", CHANGED = "cd-deck";
const known = (id: unknown): id is DeckName => DECKS.some(deck => deck.id === id);
let now: DeckName = "pixel";
try
{
    const kept = localStorage.getItem(KEY);
    if (known(kept)) now = kept;
}
catch { /* private mode */ }

/** The deck I look at. Everyone picks their own, it changes nothing for the others. */
export const deckName = () => now;

export function setDeck(id: DeckName) {
    if (!known(id) || id === now) return;
    now = id;
    try { localStorage.setItem(KEY, id); }
    catch { /* private mode */ }
    window.dispatchEvent(new Event(CHANGED));
}

export const nextDeck = () => DECKS[(DECKS.findIndex(deck => deck.id === now) + 1) % DECKS.length];

export function onDeck(changed: () => void) {
    window.addEventListener(CHANGED, changed);
    return () => window.removeEventListener(CHANGED, changed);
}
