import { hasGoals, solved } from "./patience";
import { faces, random, shuffle, type Random } from "./cards";
import { lowest, referee } from "./rules";
import type { Action, Card, Pile, PileDef, Preset, Seat, State, View } from "./types";

/** Something that can't be done, with why. Shown to the player. */
export class Refused extends Error { }
export const refuse = (why: string): never => { throw new Refused(why); };

/** Of a face up stack this many are shown, enough to see four in a row. */
const SHOWN = 4;

export function newTable(preset: Preset, decks = preset.decks): State {
    return {
        rev: 0, preset, decks, strict: !!preset.rules, phase: "wait", turn: null, starter: null,
        seats: [], piles: [], last: null, out: [], note: { n: 0, text: "" }, count: 0,
    };
}

/** Sits someone down, or back in their old seat. */
export function sit(state: State, who: { key: string; name: string; peer: string }): Seat {
    let seat = state.seats.find(other => other.key === who.key);
    if (seat) Object.assign(seat, { name: who.name, peer: who.peer, here: true });
    else
    {
        seat = { ...who, id: `s${++state.count}`, here: true, ready: false, dealt: false };
        state.seats.push(seat);
    }
    return seat;
}

// ------------------------------------------------------------------ finding things

export const defOf = (state: Pick<State, "preset">, pile: Pick<Pile, "def">): PileDef => state.preset.piles.find(def => def.id === pile.def)!;
export const pileId = (def: string, seat?: string) => seat ? `${seat}:${def}` : def;

export function pileOf(state: State, id: string): Pile {
    return state.piles.find(pile => pile.id === id) ?? refuse("That pile isn't there");
}

export function say(state: State, text: string) {
    state.note = { n: state.note.n + 1, text };
}

export const seatName = (state: State, id: string | null) => state.seats.find(seat => seat.id === id)?.name ?? "Someone";

/** Dealt in, and not out yet. */
export const playing = (state: State) => state.seats.filter(seat => seat.dealt && !state.out.includes(seat.id));

export function nextSeat(state: State, from: string | null): string | null {
    const all = state.seats;
    const start = all.findIndex(seat => seat.id === from);
    const active = new Set(playing(state).map(seat => seat.id));
    for (let i = 1; i <= all.length; i++)
    {
        const seat = all[(start + i + all.length) % all.length];
        if (active.has(seat.id)) return seat.id;
    }
    return null;
}

/** Moves cards, in the order given, to the top. */
export function put(state: State, cards: Card[], to: Pile, up?: boolean) {
    const ids = new Set(cards.map(card => card.id));
    for (const pile of state.piles) if (pile.cards.some(card => ids.has(card.id))) pile.cards = pile.cards.filter(card => !ids.has(card.id));
    const lands = defOf(state, to).lands;
    for (const card of cards)
    {
        card.up = up ?? (lands ? lands === "up" : card.up);
        to.cards.push(card);
    }
}

/** The cards a move is about, and where they lie. */
export function pick(state: State, action: Extract<Action, { type: "move" }>): { card: Card; pile: Pile }[] {
    if (Array.isArray(action.cards))
    {
        const wanted = [...new Set(action.cards)];
        return wanted.map(id => {
            for (const pile of state.piles)
            {
                const card = pile.cards.find(other => other.id === id);
                if (card) return { card, pile };
            }
            return refuse("That card just moved");
        });
    }
    const pile = pileOf(state, String(action.from));
    const count = Math.max(1, Math.floor(Number(action.count) || 1));
    return pile.cards.slice(-count).map(card => ({ card, pile }));
}

// ------------------------------------------------------------------ doing things

/** New ids too: nobody can follow a card through a shuffle. */
function mix(state: State, pile: Pile, rnd: Random) {
    pile.cards = shuffle(pile.cards, rnd).map(card => ({ ...card, id: `c${++state.count}`, up: false }));
}

function deal(state: State, rnd: Random) {
    const { preset } = state;
    const seats = state.seats.filter(seat => seat.here);
    const own = preset.piles.filter(def => def.owner === "player").map(def => def.id);
    const deck: Card[] = shuffle(faces(state.decks, preset.jokers), rnd).map(face => ({ id: `c${++state.count}`, face, up: false }));

    const [min, max] = preset.players;
    if (seats.length < min) refuse(`${preset.name} needs ${min} players`);
    if (seats.length > max) refuse(`${preset.name} is for ${max} at most`);
    const needed = preset.deal.reduce((sum, step) => sum + (step.count === "rest" ? 0 : step.count * (own.includes(step.to) ? seats.length : 1)), 0);
    if (needed > deck.length) refuse(`Not enough cards, use ${Math.ceil(needed / (deck.length / state.decks))} decks`);

    for (const seat of state.seats) Object.assign(seat, { ready: false, dealt: seat.here });
    state.piles = [
        ...preset.piles.filter(def => def.owner === "table").map(def => ({ id: def.id, def: def.id, owner: null, cards: [] })),
        ...seats.flatMap(seat => own.map(def => ({ id: pileId(def, seat.id), def, owner: seat.id, cards: [] }))),
    ];
    for (const step of preset.deal)
    {
        const targets = own.includes(step.to) ? seats.map(seat => pileOf(state, pileId(step.to, seat.id))) : [pileOf(state, step.to)];
        const rounds = step.count === "rest" ? Math.ceil(deck.length / targets.length) : step.count;
        for (let i = 0; i < rounds; i++) for (const target of targets)
        {
            const card = deck.pop();
            if (card) target.cards.push({ ...card, up: !!step.up });
        }
    }
    state.out = [];
    state.last = null;
    state.tried = null;
    state.starter = nextSeat(state, state.starter);
    state.phase = preset.ready ? "setup" : "play";
    state.began = preset.ready ? null : Date.now();
    state.took = null;
    state.turn = null;
    if (preset.ready) return say(state, "Arrange your cards, then press ready");
    say(state, "Dealt");
    first(state);
}

/** Whose turn is first: with rules the lowest card starts, else everyone in turn. */
function first(state: State) {
    if (!state.preset.turns) return;
    const { rules } = state.preset, here = playing(state).filter(seat => seat.here);
    const low = rules && lowest(state, rules, here.length ? here : playing(state));
    if (low) state.starter = low.seat;
    state.turn = state.starter;
    say(state, `${seatName(state, state.turn)} starts${low ? `, lowest card: ${low.rank}` : ""}`);
}

/** Everyone who's here is ready: off we go. */
export function maybeStart(state: State) {
    const seats = playing(state).filter(seat => seat.here);
    if (state.phase !== "setup" || !seats.length || !seats.every(seat => seat.ready)) return;
    state.phase = "play";
    state.began = Date.now();
    say(state, "Go!");
    first(state);
}

function remove(state: State, id: string) {
    const seat = state.seats.find(other => other.id === id) ?? refuse("They already left");
    const heap = state.piles.find(pile => pile.id === state.preset.rules?.burnt) ?? state.piles.find(pile => !pile.owner);
    const cards = state.piles.filter(pile => pile.owner === id).flatMap(pile => pile.cards);
    if (heap) put(state, cards, heap, false);
    if (state.turn === id) state.turn = nextSeat(state, id);
    if (state.starter === id) state.starter = null;
    if (state.last?.seat === id) state.last = null;
    if (state.tried === id) state.tried = null;
    state.piles = state.piles.filter(pile => pile.owner !== id);
    state.seats = state.seats.filter(other => other.id !== id);
    if (state.turn === id) state.turn = null;
    say(state, `${seat.name} left the table`);
    if (state.phase === "play" && state.preset.rules && playing(state).length < 2) state.phase = "over";
    maybeStart(state);
}

/** A plain deck of cards: anything goes that hands could do. */
function free(state: State, me: string, action: Action, rnd: Random) {
    const may = (pile: Pile, what: "take" | "put") => {
        if (defOf(state, pile)[what] === "owner" && pile.owner !== me) refuse("That's not yours");
        if (state.phase === "play" && state.turn && state.turn !== me && !pile.owner) refuse(`It's ${seatName(state, state.turn)}'s turn`);
    };
    switch (action.type)
    {
        case "move":
        {
            const picked = pick(state, action);
            const to = pileOf(state, action.to);
            if (!picked.length) refuse("Nothing there");
            for (const { pile } of picked) may(pile, "take");
            may(to, "put");
            put(state, picked.map(({ card }) => card), to, typeof action.up === "boolean" ? action.up : undefined);
            return;
        }
        case "flip":
        {
            const pile = pileOf(state, action.pile);
            may(pile, "take");
            const top = pile.cards[pile.cards.length - 1] ?? refuse("Nothing there");
            top.up = !top.up;
            return;
        }
        case "shuffle":
        {
            const pile = pileOf(state, action.pile);
            may(pile, "take");
            mix(state, pile, rnd);
            return say(state, `${seatName(state, me)} shuffled`);
        }
        case "back":
        {
            const from = pileOf(state, action.from), to = pileOf(state, action.to);
            may(from, "take");
            may(to, "put");
            return put(state, [...from.cards].reverse(), to, false);
        }
        case "pass":
            if (!state.turn) return;
            if (state.turn !== me) refuse(`It's ${seatName(state, state.turn)}'s turn`);
            state.turn = nextSeat(state, me);
            return;
    }
}

/**
 * Does what a player asked, on a copy. Throws `Refused` when it can't be done.
 * Everything here can come from another machine, so nothing in it is trusted.
 */
export function act(before: State, me: string, action: Action, { host = false, rnd = random as Random } = {}): State {
    const state = step(before, me, action, host, rnd);
    if (state.phase === "over" && before.phase !== "over") state.took = state.began ? Date.now() - state.began : null;
    return state;
}

function step(before: State, me: string, action: Action, host: boolean, rnd: Random): State {
    const state = structuredClone(before);
    state.rev++;
    const seat = state.seats.find(other => other.id === me) ?? refuse("You're not at the table");

    switch (action.type)
    {
        case "deal": case "turn": case "strict": case "remove": case "setup":
            if (!host) refuse("Only the host can do that");
    }
    switch (action.type)
    {
        case "deal": deal(state, rnd); return state;
        case "remove": remove(state, action.seat); return state;
        case "turn":
            if (state.phase !== "play") refuse("The game isn't running");
            if (!playing(state).some(other => other.id === action.seat)) refuse("They're not playing");
            state.turn = action.seat;
            state.last = null;
            state.tried = null;
            say(state, `${seatName(state, action.seat)}'s turn`);
            return state;
        case "strict":
            state.strict = action.on && !!state.preset.rules;
            state.tried = null;
            say(state, state.strict ? "Rules on" : "Rules off, anything goes");
            return state;
        case "setup":
            state.preset = action.preset;
            state.decks = Math.min(8, Math.max(1, Math.floor(action.decks) || 1));
            state.strict = !!action.preset.rules;
            Object.assign(state, { phase: "wait", piles: [], turn: null, starter: null, last: null, tried: null, out: [], began: null, took: null });
            for (const other of state.seats) Object.assign(other, { ready: false, dealt: false });
            return state;
    }

    if (state.phase === "wait") refuse("Not dealt yet");
    if (!seat.dealt) refuse("You're in from the next deal");
    if (action.type === "ready")
    {
        if (state.phase !== "setup") return state;
        if (action.ready && state.strict) referee(state, me, action);
        seat.ready = !!action.ready;
        maybeStart(state);
    }
    else if (state.strict && state.preset.rules) referee(state, me, action);
    else
    {
        if (state.phase === "over") refuse("This round is over");
        const won = action.type === "won";
        if (won && state.phase !== "play") refuse("The game isn't running");
        if (!won) free(state, me, action, rnd);
        if (won || (hasGoals(state.preset) && solved(state)))
        {
            Object.assign(state, { phase: "over", turn: null, last: null, out: [me] });
            say(state, `${seat.name} ${won ? "won" : "did it"}!`);
        }
    }
    return state;
}

// ------------------------------------------------------------------ seeing things

/** What a player may know: the rest never leaves the host (and its backup). */
export function viewOf(state: State, me: string, host: string): View {
    const { rev, preset, decks, strict, phase, turn, last, tried, note } = state;
    return {
        rev, preset, decks, strict, phase, turn, last, tried, note, me, host,
        clock: state.took ?? (state.began ? Date.now() - state.began : null),
        seats: state.seats.map(({ key, peer, ...seat }) => ({ ...seat, out: state.out.indexOf(seat.id) + 1 })),
        piles: state.piles.map(pile => {
            const def = defOf(state, pile);
            const mine = pile.owner === me;
            const hidden = !!def.secret && !mine;
            const cards = hidden ? pile.cards.filter(card => card.up) : def.layout === "stack" ? pile.cards.slice(-SHOWN) : pile.cards;
            return {
                id: pile.id, def: pile.def, owner: pile.owner, count: pile.cards.length,
                cards: cards.map(card => card.up || (def.secret && mine) ? { ...card } : { id: card.id, up: false }),
            };
        }),
    };
}
