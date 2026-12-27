import { RANKS } from "./cards";
import type { Preset } from "./types";

const skitgubbe: Preset = {
    id: "skitgubbe",
    name: "Skitgubbe",
    about: "Same or higher, get rid of everything. Last one with cards is the skitgubbe.",
    decks: 1,
    players: [2, 8],
    turns: true,
    ready: true,
    piles: [
        { id: "draw", name: "Draw", owner: "table", layout: "stack", lands: "down", row: 0, tap: { to: "hand" } },
        { id: "pile", name: "Pile", owner: "table", layout: "stack", lands: "up", row: 0 },
        { id: "burnt", name: "Gone", owner: "table", layout: "stack", lands: "down", row: 0 },
        { id: "a", name: "", owner: "player", layout: "fan", take: "owner", lands: "up" },
        { id: "b", name: "", owner: "player", layout: "fan", take: "owner", lands: "up" },
        { id: "c", name: "", owner: "player", layout: "fan", take: "owner", lands: "up" },
        { id: "hand", name: "Hand", owner: "player", layout: "hand", secret: true, take: "owner", lands: "down" },
    ],
    deal: [
        ...["a", "b", "c"].map(to => ({ to, count: 1 })),
        ...["a", "b", "c"].map(to => ({ to, count: 1, up: true })),
        { to: "hand", count: 3 },
        { to: "draw", count: "rest" },
    ],
    notes: {
        "2": "on anything, and anything goes on it",
        "10": "on anything, removes the pile, go again",
        "2, 10, A": "never your last card",
        "4 in a row": "removes the pile, go again",
        "same card": "add more of what you just played, until the next one plays",
        "before the start": "same card on same card, yours or theirs. A place with nothing face up is open to anyone, so be quick",
    },
    rules: {
        kind: "climb",
        draw: "draw",
        play: "pile",
        burnt: "burnt",
        hand: "hand",
        slots: ["a", "b", "c"],
        order: RANKS,
        wild: ["2", "10"],
        burn: ["10"],
        noExit: ["2", "10", "A"],
        row: 4,
        hold: 3,
    },
};

const solitaire: Preset = {
    id: "solitaire",
    name: "Solitaire",
    about: "Klondike, for one.",
    decks: 1,
    players: [1, 1],
    turns: false,
    ready: false,
    piles: [
        { id: "draw", name: "Draw", owner: "table", layout: "stack", row: 0, tap: { to: "waste", back: true } },
        { id: "waste", name: "", owner: "table", layout: "stack", lands: "up", row: 0 },
        ...["1", "2", "3", "4"].map(n => ({ id: `up${n}`, name: "", owner: "table" as const, layout: "stack" as const, lands: "up" as const, row: 0 })),
        ...["1", "2", "3", "4", "5", "6", "7"].map(n => ({ id: `t${n}`, name: "", owner: "table" as const, layout: "down" as const, row: 1 })),
    ],
    deal: [
        ...[1, 2, 3, 4, 5, 6, 7].flatMap(n => [{ to: `t${n}`, count: n - 1 }, { to: `t${n}`, count: 1, up: true }]),
        { to: "draw", count: "rest" },
    ],
};

const plain: Preset = {
    id: "deck",
    name: "Just a deck",
    about: "A deck, a table and your hand. You make up the rules.",
    decks: 1,
    players: [1, 8],
    turns: false,
    ready: false,
    piles: [
        { id: "draw", name: "Draw", owner: "table", layout: "stack", lands: "down", row: 0, tap: { to: "hand" } },
        { id: "discard", name: "Discard", owner: "table", layout: "stack", lands: "up", row: 0 },
        { id: "table", name: "Table", owner: "table", layout: "fan", lands: "up", row: 1 },
        { id: "front", name: "Mine", owner: "player", layout: "fan", take: "owner", lands: "up" },
        { id: "hand", name: "Hand", owner: "player", layout: "hand", secret: true, take: "owner", lands: "down" },
    ],
    deal: [{ to: "draw", count: "rest" }],
};

export const PRESETS: Preset[] = [skitgubbe, solitaire, plain];
