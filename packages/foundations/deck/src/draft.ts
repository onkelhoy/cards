import { RANKS } from "./cards";
import type { Deal, PileDef, Preset, Rank, Rules } from "./types";

export type Role = "draw" | "play" | "gone";

/** One pile on the table, as a person would set it up. */
export type PileDraft = {
    id: string;
    name: string;
    layout: "stack" | "fan" | "down";
    /** Cards it starts with: `down` face down (or all that's left), then `up` face up on them. */
    down: number | "rest";
    up: number;
    row: number;
    lands: "up" | "down" | "same";
    /** A tap takes the top card: to my `hand`, or to another pile. */
    tap: string;
    /** Empty: a tap turns the `tap` pile over and back onto this one. */
    back: boolean;
    /** From ace to king in one suit. All of them full: done. */
    goal: boolean;
    /** What the rules use it for. */
    role: Role | "";
};

/**
 * A game as it's made and saved: plain settings, a `Preset` comes out of it with `toPreset`. It travels
 * with the table, so anything read from one goes through `cleanDraft` first.
 */
export type Draft = {
    id: string;
    name: string;
    author: string;
    about: string;
    decks: number;
    jokers: number;
    max: number;
    turns: boolean;
    ready: boolean;
    /** Cards dealt to the hand, -1: nobody has a hand. */
    hand: number;
    /** What each player has in front of them. */
    front: { piles: number; down: number; up: number };
    piles: PileDraft[];
    /** Same or higher on one pile, get rid of everything. */
    climb: { on: boolean; aceLow: boolean; wild: Rank[]; burn: Rank[]; noExit: Rank[]; row: number; hold: number };
    notes: Record<string, string>;
};

export const LIMITS = { decks: 4, jokers: 4, max: 8, hand: 13, front: 6, piles: 16, cards: 20, rows: 3, name: 24, note: 80 };
const LETTERS = "abcdef";

const pile = (id: string, name: string, more: Partial<PileDraft> = {}): PileDraft => ({ id, name, layout: "stack", down: 0, up: 0, row: 0, lands: "up", tap: "", back: false, goal: false, role: "", ...more });

const ROLES: Record<Role, PileDraft> = {
    draw: pile("draw", "Draw", { down: "rest", lands: "down", tap: "hand", role: "draw" }),
    play: pile("pile", "Pile", { role: "play" }),
    gone: pile("burnt", "Gone", { role: "gone" }),
};

export const newDraft = (): Draft => ({
    id: crypto.randomUUID(), name: "My game", author: "", about: "", decks: 1, jokers: 0, max: 8, turns: false, ready: false,
    hand: 0, front: { piles: 1, down: 0, up: 0 },
    piles: [structuredClone(ROLES.draw), pile("discard", "Discard"), pile("table", "Table", { layout: "fan", row: 1 })].map(one => ({ ...one, role: "" as const })),
    climb: { on: false, aceLow: false, wild: [], burn: [], noExit: [], row: 0, hold: 0 },
    notes: {},
});

const skitgubbe: Draft = {
    ...newDraft(), id: "skitgubbe", name: "Skitgubbe",
    about: "Same or higher, get rid of everything. Last one with cards is the skitgubbe.",
    turns: true, ready: true, hand: 3, front: { piles: 3, down: 1, up: 1 },
    piles: [ROLES.draw, ROLES.play, ROLES.gone],
    climb: { on: true, aceLow: false, wild: ["2", "10"], burn: ["10"], noExit: ["2", "10", "A"], row: 4, hold: 3 },
};

const solitaire: Draft = {
    ...newDraft(), id: "solitaire", name: "Solitaire", about: "Klondike, for one.", max: 1, hand: -1, front: { piles: 0, down: 0, up: 0 },
    piles: [
        pile("draw", "Draw", { down: "rest", lands: "same", tap: "waste", back: true }),
        pile("waste", ""),
        ...[1, 2, 3, 4].map(n => pile(`up${n}`, "", { goal: true })),
        ...[1, 2, 3, 4, 5, 6, 7].map(n => pile(`t${n}`, "", { layout: "down", row: 1, lands: "same", down: n - 1, up: 1 })),
    ],
};

const deck: Draft = { ...newDraft(), id: "deck", name: "Just a deck", about: "A deck, a table and your hand. You make up the rules." };

// ------------------------------------------------------------------ into a game

export function toPreset(draft: Draft): Preset {
    const { front, climb } = draft;
    const hand = draft.hand >= 0;
    const slots = [...LETTERS].slice(0, front.piles);
    const piles: PileDef[] = [
        ...draft.piles.map((one): PileDef => ({
            id: one.id, name: one.name, owner: "table", layout: one.layout, row: one.row,
            ...(one.goal ? { goal: true } : {}),
            ...(one.lands === "same" ? {} : { lands: one.lands }),
            ...(one.tap && (one.tap !== "hand" || hand) ? { tap: { to: one.tap, ...(one.back && one.tap !== "hand" ? { back: true } : {}) } } : {}),
        })),
        ...slots.map((id): PileDef => ({ id, name: slots.length === 1 ? "Mine" : "", owner: "player", layout: "fan", take: "owner", lands: "up" })),
        ...(hand ? [{ id: "hand", name: "Hand", owner: "player", layout: "hand", secret: true, take: "owner", lands: "down" } satisfies PileDef] : []),
    ];
    const deal: Deal[] = [
        ...slots.map(to => ({ to, count: front.down })),
        ...slots.map(to => ({ to, count: front.up, up: true })),
        ...(hand ? [{ to: "hand", count: draft.hand }] : []),
        ...draft.piles.flatMap(one => [...(one.down === "rest" ? [] : [{ to: one.id, count: one.down }]), { to: one.id, count: one.up, up: true }]),
        ...draft.piles.filter(one => one.down === "rest").slice(0, 1).map((one): Deal => ({ to: one.id, count: "rest" })),
    ].filter(step => step.count !== 0);

    const role = (name: Role) => draft.piles.find(one => one.role === name)!.id;
    const rules: Rules | undefined = climb.on ? {
        kind: "climb", draw: role("draw"), play: role("play"), burnt: role("gone"), hand: "hand", slots,
        order: climb.aceLow ? ["A", ...RANKS.slice(0, -1)] : RANKS,
        wild: climb.wild, burn: climb.burn, noExit: climb.noExit, row: climb.row, hold: climb.hold,
    } : undefined;

    return {
        id: draft.id, name: draft.name, about: draft.about, author: draft.author, decks: draft.decks, jokers: draft.jokers,
        players: [climb.on ? 2 : 1, draft.max], turns: draft.turns || climb.on, ready: draft.ready,
        piles, deal, notes: notesOf(draft), ...(rules ? { rules } : {}), draft,
    };
}

/** What the players get to read: the rules in words, then the maker's own notes. */
function notesOf({ climb, notes, ready, front }: Draft) {
    const all: Record<string, string> = {};
    if (climb.on)
    {
        for (const rank of RANKS)
        {
            const says = [climb.wild.includes(rank) && "goes on anything", climb.burn.includes(rank) && "removes the pile, go again", climb.noExit.includes(rank) && "never your last card"].filter(Boolean);
            if (says.length) all[rank] = says.join(", ");
        }
        if (climb.row) all[`${climb.row} in a row`] = "removes the pile, go again";
        all["Who starts"] = "the lowest card in hand, hearts before spades, diamonds and clubs";
        all["Can't or won't play"] = "put the top card of the draw pile on the pile. Doesn't it fit, take the pile. Nothing left to draw: just take it";
        all["Same card"] = "add more of what you just played, until the next one plays";
        if (ready && front.piles) all["Before the start"] = "same card on same card, yours or theirs. A place with nothing face up is open to anyone, so be quick";
    }
    for (const [key, text] of Object.entries(notes)) if (text) all[key] = all[key] ? `${all[key]}, ${text}` : text;
    return all;
}

// ------------------------------------------------------------------ from someone else

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trimStart().slice(0, max);
const whole = (value: unknown, min: number, max: number) => Math.min(max, Math.max(min, Math.floor(Number(value)) || 0));
const one = <T extends string>(value: unknown, of: readonly T[]) => of.find(other => other === value) ?? of[0];
const ranks = (value: unknown) => RANKS.filter(rank => Array.isArray(value) && value.includes(rank));

/** A draft that's safe and makes sense, or null when it isn't one. Unknown things fall away. */
export function cleanDraft(raw: unknown): Draft | null {
    if (!isObject(raw) || typeof raw.id !== "string" || !raw.id) return null;
    const front = isObject(raw.front) ? raw.front : {}, climb = isObject(raw.climb) ? raw.climb : {};
    const on = !!climb.on;

    const taken = new Set(["hand", ...LETTERS]);
    const piles = (Array.isArray(raw.piles) ? raw.piles : []).filter(isObject).slice(0, LIMITS.piles).flatMap((entry): PileDraft[] => {
        const id = String(entry.id);
        if (!/^[a-z][a-z0-9]{0,11}$/.test(id) || taken.has(id)) return [];
        taken.add(id);
        return [{
            id, name: text(entry.name, LIMITS.name), layout: one(entry.layout, ["stack", "fan", "down"]),
            down: entry.down === "rest" ? "rest" : whole(entry.down, 0, LIMITS.cards), up: whole(entry.up, 0, LIMITS.cards),
            row: whole(entry.row, 0, LIMITS.rows - 1), lands: one(entry.lands, ["up", "down", "same"]),
            tap: String(entry.tap ?? ""), back: !!entry.back, goal: !on && !!entry.goal, role: on ? one(entry.role, ["", "draw", "play", "gone"]) : "",
        }];
    });
    // the rules can't do without these three
    if (on) for (const role of ["draw", "play", "gone"] as const)
    {
        const first = piles.find(other => other.role === role) ?? piles.find(other => other.id === ROLES[role].id);
        for (const other of piles) if (other.role === role && other !== first) other.role = "";
        if (first) Object.assign(first, { role, lands: ROLES[role].lands, ...(role === "draw" ? { down: "rest", up: 0 } : {}) });
        else piles.push(structuredClone(ROLES[role]));
    }
    let rest = false;
    for (const other of piles)
    {
        if (other.tap !== "hand" && (other.tap === other.id || !piles.some(target => target.id === other.tap))) other.tap = "";
        if (other.down !== "rest") continue;
        if (rest && other.role !== "draw") other.down = 0;
        rest = true;
    }
    // one pile gets what's left, and with rules that's the draw pile
    if (on) for (const other of piles) if (other.role !== "draw" && other.down === "rest") other.down = 0;

    const notes = isObject(raw.notes) ? raw.notes : {};
    return {
        id: raw.id.slice(0, 40), name: text(raw.name, LIMITS.name) || "My game", author: text(raw.author, 16), about: text(raw.about, LIMITS.note),
        decks: whole(raw.decks, 1, LIMITS.decks), jokers: on ? 0 : whole(raw.jokers, 0, LIMITS.jokers), max: whole(raw.max, on ? 2 : 1, LIMITS.max),
        turns: on || !!raw.turns, ready: !!raw.ready,
        hand: whole(raw.hand, on ? 1 : -1, LIMITS.hand),
        front: { piles: whole(front.piles, 0, LIMITS.front), down: whole(front.down, 0, 5), up: whole(front.up, 0, 5) },
        piles,
        climb: {
            on, aceLow: !!climb.aceLow, wild: ranks(climb.wild), burn: ranks(climb.burn), noExit: ranks(climb.noExit),
            row: whole(climb.row, 0, 8), hold: whole(climb.hold, 0, LIMITS.hand),
        },
        notes: Object.fromEntries(RANKS.map(rank => [rank, text(notes[rank], LIMITS.note)]).filter(([, note]) => note)),
    };
}

/** Two games that play the same have the same one, whatever they're called. */
export function sameGame(a: Draft, b: Draft) {
    const bare = ({ id, name, author, about, ...rest }: Draft) => JSON.stringify(rest);
    return bare(a) === bare(b);
}

// last: it needs everything above
export const PRESETS: Preset[] = [skitgubbe, solitaire, deck].map(draft => toPreset(cleanDraft(draft)!));
