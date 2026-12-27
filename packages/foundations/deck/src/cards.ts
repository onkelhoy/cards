import type { Card, Face, Rank } from "./types";

export const SUITS = ["S", "H", "D", "C"] as const;
export const RANKS: Rank[] = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];

/** A whole number from 0 up to, not including, `max`. */
export type Random = (max: number) => number;

/** Fair and not guessable. */
export const random: Random = max => {
    const limit = Math.floor(2 ** 32 / max) * max;
    const box = new Uint32Array(1);
    do crypto.getRandomValues(box); while (box[0] >= limit);
    return box[0] % max;
};

export const rankOf = (face: Face) => (face[0] === "X" ? "X" : face.slice(1)) as Rank;

export function faces(decks: number, jokers = 0): Face[] {
    const one = [...SUITS.flatMap(suit => RANKS.map(rank => suit + rank)), ...Array<Face>(jokers).fill("X")];
    return Array.from({ length: decks }, () => one).flat();
}

export function shuffle<T>(list: T[], rnd: Random = random): T[] {
    for (let i = list.length - 1; i > 0; i--)
    {
        const j = rnd(i + 1);
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

const NAMES: Record<string, string> = { S: "spades", H: "hearts", D: "diamonds", C: "clubs", J: "jack", Q: "queen", K: "king", A: "ace" };

/** For screen readers: "10 of hearts". */
export function nameOf(card: Pick<Card, "up"> & { face?: Face }) {
    if (!card.face) return "face down card";
    if (card.face === "X") return "joker";
    const rank = rankOf(card.face);
    return `${NAMES[rank] ?? rank} of ${NAMES[card.face[0]]}`;
}
