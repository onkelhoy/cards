import type { Draft } from "./draft";

/** `S` spades, `H` hearts, `D` diamonds, `C` clubs, then the rank: `S10`, `HA`. Jokers are `X`. */
export type Face = string;
export type Rank = "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "10" | "J" | "Q" | "K" | "A" | "X";

/** A card on the table. The id says nothing about the face, and is replaced on every shuffle. */
export type Card = { id: string; face: Face; up: boolean };

export type PileDef = {
    /** Goes from ace to king in one suit, the game is done when all of these are. */
    goal?: boolean;
    id: string;
    name: string;
    /** One on the table, or one for each player. */
    owner: "table" | "player";
    /** `stack`: on top of each other · `fan`: side by side · `down`: each a bit lower · `hand`: the player's hand. */
    layout: "stack" | "fan" | "down" | "hand";
    /** The owner sees its face down cards. */
    secret?: boolean;
    /** Who may take from it and put on it. Default everyone. */
    take?: "all" | "owner";
    put?: "all" | "owner";
    /** How a card lands. Default: as it was. */
    lands?: "up" | "down";
    /** Table piles are laid out in rows. */
    row?: number;
    /** What a tap does: moves its top card there. Empty: `back` turns that pile over and back onto this one. */
    tap?: { to: string; back?: boolean };
};

/** Cards off the shuffled deck, in order. `rest` is all that's left. */
export type Deal = { to: string; count: number | "rest"; up?: boolean };

/** Rules the game keeps an eye on: play same or higher on one pile, get rid of everything. */
export type Rules = {
    kind: "climb";
    draw: string;
    play: string;
    burnt: string;
    hand: string;
    slots: string[];
    /** Low to high. */
    order: Rank[];
    /** Can be played on anything. */
    wild: Rank[];
    /** Removes the pile, same player again. */
    burn: Rank[];
    /** This many of a rank in a row removes the pile too. 0: off. */
    row: number;
    /** Nobody gets rid of their last cards with these. */
    noExit: Rank[];
    /** Cards in hand while there are cards to draw. */
    hold: number;
};

export type Preset = {
    id: string;
    name: string;
    author?: string;
    about?: string;
    decks: number;
    jokers?: number;
    players: [number, number];
    /** Players take turns. */
    turns: boolean;
    /** Everyone arranges their cards and presses ready first. */
    ready: boolean;
    piles: PileDef[];
    deal: Deal[];
    /** What cards mean, shown to the players. */
    notes?: Record<string, string>;
    rules?: Rules;
    /** What it was made from, to save or change it. */
    draft?: Draft;
};

export type Seat = {
    id: string;
    name: string;
    /** Proves it's them again. Only the host and its backup know it. */
    key: string;
    /** Their network id now. */
    peer: string;
    here: boolean;
    ready: boolean;
    /** Dealt in. Someone who comes late waits for the next deal. */
    dealt: boolean;
};

export type Pile = { id: string; def: string; owner: string | null; cards: Card[] };
export type Phase = "wait" | "setup" | "play" | "over";

/** The whole table. Only the host and its backup have this. */
export type State = {
    rev: number;
    preset: Preset;
    decks: number;
    /** The rules are watched. Off: a plain deck, everything goes. */
    strict: boolean;
    phase: Phase;
    turn: string | null;
    /** Who started, the next deal starts with the next one. */
    starter: string | null;
    seats: Seat[];
    piles: Pile[];
    /** Who played last and what: until the next one plays they can add more of the same. */
    last: { seat: string; rank: string } | null;
    /** Whose card didn't fit: it lies on the pile, and all they can do is take that. */
    tried?: string | null;
    /** Who got rid of their cards, in order. */
    out: string[];
    note: { n: number; text: string };
    count: number;
    /** When play started, and how long it took once it's over (ms). */
    began?: number | null;
    took?: number | null;
};

export type Action =
    | { type: "move"; to: string; cards?: string[]; from?: string; count?: number; up?: boolean }
    | { type: "flip"; pile: string }
    | { type: "shuffle"; pile: string }
    | { type: "back"; from: string; to: string }
    | { type: "ready"; ready: boolean }
    | { type: "pass" }
    | { type: "guess" }
    | { type: "pickup" }
    /** Without rules only the players know who won. */
    | { type: "won" }
    // the host's
    | { type: "deal" }
    | { type: "turn"; seat: string }
    | { type: "strict"; on: boolean }
    | { type: "remove"; seat: string }
    | { type: "setup"; preset: Preset; decks: number };

export type CardView = { id: string; up: boolean; face?: Face };
export type PileView = { id: string; def: string; owner: string | null; count: number; cards: CardView[] };
export type SeatView = Omit<Seat, "key" | "peer"> & { out: number };

/** What one player gets to know. */
export type View = Pick<State, "rev" | "preset" | "decks" | "strict" | "phase" | "turn" | "last" | "tried" | "note"> & {
    me: string;
    host: string;
    /** How long it's been played (ms). It stands still when it's over. */
    clock: number | null;
    seats: SeatView[];
    piles: PileView[];
};
