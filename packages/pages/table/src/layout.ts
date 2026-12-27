import { rankOf, type PileView, type Preset, type View } from "@cards/deck";

export type Box = { x: number; y: number; w: number; h: number };
/** `r` in degrees: nobody puts a card down perfectly straight. */
export type Spot = { x: number; y: number; z: number; r: number; /** The next one covers its middle. */ tight?: boolean; /** In the hand: which row, and which column of all. */ row?: number; col?: number };
export type Layout = { card: number; piles: Map<string, Box>; cards: Map<string, Spot> };

/** How crooked cards lie, at most. */
const TILT = { stack: 4.5, fan: 2.2, down: .8, hand: .9 };
/** The hand is held like a fan: the outer cards lean out and sit lower. */
const ARC = { lean: 2.4, most: 9, sink: .2 };
/** Of the same cards behind each other in a big hand this much sticks out, together at most `most`. */
const RISE = { step: .24, most: .72 };

/** Always the same for a card on a pile, another when it lands somewhere else. */
function tilt(card: string, pile: string, most: number) {
    let hash = 2166136261;
    for (const char of card + pile) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
    return ((hash >>> 8) % 2001 / 1000 - 1) * most;
}

/** Height of a card for its width. */
export const TALL = 7 / 5;
const GAP = 8;
const LABEL = 16;
/** Less than this much of a card showing can't be read or hit: the hand takes another row. */
const SHOWING = 26;
const DOWN = { closed: .14, open: .42 };

const rad = (degrees: number) => degrees * Math.PI / 180;

/** A row of the hand as an arc: how far apart, how much they lean, and the room that takes at the sides and below. */
function arc(count: number, card: number, width: number, up = 0) {
    const lean = count > 1 ? Math.min(ARC.lean, ARC.most * 2 / (count - 1)) : 0, off = (count - 1) / 2, most = rad(off * lean + TILT.hand);
    const side = GAP + Math.max(0, (card * Math.cos(most) + card * TALL * Math.sin(most) - card) / 2) + up * Math.sin(most);
    const step = count > 1 ? Math.min(card + 6, (width - side * 2 - card) / (count - 1)) : 0;
    // as on a circle, not too deep on a wide screen
    const deep = off * step * Math.tan(most / 2), flat = Math.min(1, ARC.sink * card / Math.max(1, deep));
    const corner = Math.max(0, (card * TALL * Math.cos(most) + card * Math.sin(most) - card * TALL) / 2);
    return { step, lean, below: deep * flat + corner, sink: (at: number) => Math.abs(at) * step * Math.tan(rad(Math.abs(at) * lean) / 2) * flat };
}

/** More columns than this can't be read next to each other on a phone. */
const COLUMNS = 14;

/** The same cards next to each other, or null when that doesn't help enough. */
function columns(ids: string[], hand: PileView) {
    const faces = new Map(hand.cards.map(one => [one.id, one.face])), all: string[][] = [];
    let before = "";
    for (const id of ids)
    {
        const face = faces.get(id);
        if (!face) return null;
        const rank = rankOf(face);
        if (rank === before) all[all.length - 1].push(id);
        else all.push([id]);
        before = rank;
    }
    return all.length > COLUMNS ? null : all;
}

/**
 * Where everything lies: the table's rows, my piles under them, my hand at the bottom. Cards are as big
 * as fits. Other players' piles aren't on it (see the peek).
 */
export function layout(view: View, width: number, height: number, order: (pile: PileView) => string[]): Layout {
    const { preset } = view;
    const def = (pile: PileView) => preset.piles.find(other => other.id === pile.def)!;
    // what's gone is out of the game, nobody needs to see it
    const table = view.piles.filter(pile => !pile.owner && !(view.strict && pile.id === preset.rules?.burnt));
    const mine = view.piles.filter(pile => pile.owner === view.me);
    const rows = [...new Set(table.map(pile => def(pile).row ?? 0))].sort((a, b) => a - b).map(row => table.filter(pile => (def(pile).row ?? 0) === row));
    const front = mine.filter(pile => def(pile).layout !== "hand");
    if (front.length) rows.push(front);
    const hand = mine.find(pile => def(pile).layout === "hand");

    const piles = new Map<string, Box>(), cards = new Map<string, Spot>();
    const heights = (card: number) => rows.map(row => LABEL + card * TALL + (row.some(pile => def(pile).layout === "down") ? card * 2.6 : 0));
    const ids = hand ? order(hand) : [], same = hand ? columns(ids, hand) : null;
    /** The hand's rows of columns: side by side when that fits, else the same cards behind each other, else more rows. */
    const held = (card: number): string[][][] => {
        const count = Math.max(1, Math.ceil((ids.length - 1) * SHOWING / Math.max(1, width - GAP * 4 - card)));
        if (count > 1 && same) return [same];
        const per = Math.ceil(ids.length / count) || 1;
        return Array.from({ length: count }, (_, row) => ids.slice(row * per, (row + 1) * per).map(id => [id]));
    };
    const rise = (column: string[], card: number) => column.length > 1 ? Math.min(RISE.step, RISE.most / (column.length - 1)) * card : 0;
    const handSize = (card: number) => {
        const rows = held(card);
        const up = Math.max(0, ...rows[0].map(column => rise(column, card) * (column.length - 1)));
        return { rows, up, h: up + card * TALL + (rows.length - 1) * card * .75 + Math.max(...rows.map(row => arc(row.length, card, width, up).below)) };
    };
    const handHeight = (card: number) => hand ? handSize(card).h + GAP * 2 : 0;
    const tall = (card: number) => heights(card).reduce((sum, h) => sum + h + GAP, GAP) + handHeight(card);

    const widest = Math.max(1, ...rows.map(row => row.length));
    let card = Math.min(116, (width - GAP * (widest + 1)) / Math.max(widest, 4.5));
    while (card > 30 && tall(card) > height) card -= 1;
    card = Math.floor(card);

    const spare = Math.max(0, (height - tall(card)) / (rows.length + 1));
    let y = GAP + spare / 2, z = 1;
    rows.forEach((row, i) => {
        const fans = row.filter(pile => def(pile).layout === "fan").length;
        // stacks take a card's width, fans share what's left
        const room = width - GAP * (row.length + 1) - (row.length - fans) * card;
        const fan = fans ? Math.min(room / fans, row.length === 1 ? width : card * 2.1) : 0;
        const total = (row.length - fans) * card + fans * fan + GAP * (row.length - 1);
        let x = (width - total) / 2;
        const top = y + LABEL, h = heights(card)[i] - LABEL;
        for (const pile of row)
        {
            const kind = def(pile).layout;
            const w = kind === "fan" ? fan : card;
            piles.set(pile.id, { x, y: top, w, h });
            const list = pile.cards;
            if (kind === "fan")
            {
                const step = list.length > 1 ? Math.min(card * .55, (w - card) / (list.length - 1)) : 0;
                const start = x + (w - card - step * (list.length - 1)) / 2;
                list.forEach((one, n) => cards.set(one.id, { x: start + step * n, y: top, z: z++, r: tilt(one.id, pile.id, TILT.fan) }));
            }
            else if (kind === "down")
            {
                const need = list.slice(0, -1).reduce((sum, one) => sum + card * (one.up ? DOWN.open : DOWN.closed), 0);
                const squeeze = Math.min(1, (h - card * TALL) / Math.max(1, need));
                let at = top;
                for (const one of list)
                {
                    cards.set(one.id, { x, y: at, z: z++, r: tilt(one.id, pile.id, TILT.down) });
                    at += card * (one.up ? DOWN.open : DOWN.closed) * squeeze;
                }
            }
            else list.forEach((one, n) => {
                // what lies under it peeks out, where there's room
                const lift = one.up && row.length < 5 ? (n - list.length + 1) * card * .16 : 0;
                cards.set(one.id, { x: x - lift, y: top, z: z++, r: tilt(one.id, pile.id, TILT.stack) });
            });
            x += w + GAP;
        }
        y += heights(card)[i] + GAP + spare;
    });

    if (hand)
    {
        const { rows, up, h } = handSize(card), top = height - h - GAP;
        piles.set(hand.id, { x: GAP, y: top, w: width - GAP * 2, h });
        let n = 0, col = -1;
        rows.forEach((row, at) => {
            const { step, lean, sink } = arc(row.length, card, width, up), start = (width - card - step * (row.length - 1)) / 2;
            row.forEach((column, nth) => {
                const off = nth - (row.length - 1) / 2, r = off * lean, by = rise(column, card);
                col++;
                column.forEach((id, i) => {
                    // the ones behind stick out along the way the column leans
                    const back = (column.length - 1 - i) * by;
                    cards.set(id, {
                        x: start + step * nth + Math.sin(rad(r)) * back,
                        y: top + up + at * card * .75 + sink(off) - Math.cos(rad(r)) * back,
                        z: 1000 + n++,
                        r: r + tilt(id, "", TILT.hand),
                        row: at, col,
                        tight: nth < row.length - 1 && step < card * .65,
                    });
                });
            });
        });
    }
    return { card, piles, cards };
}

export const pileName = (preset: Preset, def: string) => preset.piles.find(other => other.id === def)?.name ?? "";
