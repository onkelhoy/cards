import type { PileView, Preset, View } from "@cards/deck";

export type Box = { x: number; y: number; w: number; h: number };
/** `r` in degrees: nobody puts a card down perfectly straight. */
export type Spot = { x: number; y: number; z: number; r: number };
export type Layout = { card: number; piles: Map<string, Box>; cards: Map<string, Spot> };

/** How crooked cards lie, at most. */
const TILT = { stack: 4.5, fan: 2.2, down: .8, hand: .9 };
/** The hand is held like a fan: the outer cards lean out and sit lower. */
const ARC = { lean: 2.4, most: 9, sink: .012 };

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

/**
 * Where everything lies: the table's rows, my piles under them, my hand at the bottom. Cards are as big
 * as fits. Other players' piles aren't on it (see the peek).
 */
export function layout(view: View, width: number, height: number, order: (pile: PileView) => string[]): Layout {
    const { preset } = view;
    const def = (pile: PileView) => preset.piles.find(other => other.id === pile.def)!;
    const table = view.piles.filter(pile => !pile.owner);
    const mine = view.piles.filter(pile => pile.owner === view.me);
    const rows = [...new Set(table.map(pile => def(pile).row ?? 0))].sort((a, b) => a - b).map(row => table.filter(pile => (def(pile).row ?? 0) === row));
    const front = mine.filter(pile => def(pile).layout !== "hand");
    if (front.length) rows.push(front);
    const hand = mine.find(pile => def(pile).layout === "hand");

    const piles = new Map<string, Box>(), cards = new Map<string, Spot>();
    const heights = (card: number) => rows.map(row => LABEL + card * TALL + (row.some(pile => def(pile).layout === "down") ? card * 2.6 : 0));
    const handRows = (card: number) => hand ? Math.max(1, Math.ceil((hand.count - 1) * SHOWING / Math.max(1, width - GAP * 2 - card))) : 0;
    const handHeight = (card: number) => hand ? card * TALL + (handRows(card) - 1) * card * .75 + GAP * 2 : 0;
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
        const count = handRows(card), ids = order(hand), per = Math.ceil(ids.length / count) || 1;
        const h = card * TALL + (count - 1) * card * .75, top = height - h - GAP;
        piles.set(hand.id, { x: GAP, y: top, w: width - GAP * 2, h });
        ids.forEach((id, n) => {
            const row = Math.floor(n / per), inRow = Math.min(per, ids.length - row * per);
            const step = inRow > 1 ? Math.min(card + 6, (width - GAP * 2 - card) / (inRow - 1)) : 0;
            const start = (width - card - step * (inRow - 1)) / 2;
            const off = n % per - (inRow - 1) / 2, lean = Math.min(ARC.lean, ARC.most * 2 / Math.max(1, inRow - 1));
            cards.set(id, {
                x: start + step * (n % per),
                y: top + row * card * .75 + off * off * lean * ARC.sink * card * .25,
                z: 1000 + n,
                r: off * lean + tilt(id, "", TILT.hand),
            });
        });
    }
    return { card, piles, cards };
}

export const pileName = (preset: Preset, def: string) => preset.piles.find(other => other.id === def)?.name ?? "";
