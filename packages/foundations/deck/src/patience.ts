import { RANKS, rankOf } from "./cards";
import type { CardView, Face, PileView, Preset, State, View } from "./types";

// Solitaire and what's like it: `goal` piles go from ace to king in one suit, columns go down in
// alternating colours. Nothing is refused, this only knows what a tap means and when it's done.

const height = (face: Face) => (RANKS.indexOf(rankOf(face) as never) + 1) % RANKS.length;
const red = (face: Face) => face[0] === "H" || face[0] === "D";
const topOf = (pile: PileView): CardView | undefined => pile.cards[pile.cards.length - 1];
const isGoal = (preset: Preset, pile: { def: string }) => !!preset.piles.find(def => def.id === pile.def)?.goal;

export const hasGoals = (preset: Preset) => !preset.rules && preset.piles.some(def => def.goal);

/** Every goal has its whole suit. */
export function solved(state: State) {
    const goals = state.piles.filter(pile => isGoal(state.preset, pile));
    return goals.length > 0 && goals.every(({ cards }) => cards.length === RANKS.length
        && cards.every((card, n) => card.up && card.face !== "X" && height(card.face) === n && card.face[0] === cards[0].face[0]));
}

/**
 * Where a tapped card goes: up to its goal, else on the next column it fits. From a goal it goes back
 * to `came`, the pile it came from, or to a column it fits. A card that came from anything but a column
 * stays up. Null: nowhere.
 */
export function nextPlace(view: View, id: string, came?: string): { cards: string[]; to: string } | null {
    const from = view.piles.find(pile => pile.cards.some(card => card.id === id));
    if (!from) return null;
    const run = from.cards.slice(from.cards.findIndex(card => card.id === id));
    if (run.some(card => !card.up || !card.face || card.face === "X")) return null;
    const faces = run.map(card => card.face!), lead = faces[0];
    const under = (low: Face, high: Face) => high !== "X" && red(low) !== red(high) && height(low) + 1 === height(high);
    if (faces.some((face, n) => n > 0 && !under(face, faces[n - 1]))) return null;

    const isColumn = (pile: PileView) => view.preset.piles.find(def => def.id === pile.def)?.layout === "down";
    const cards = run.map(card => card.id);
    const columns = view.piles.filter(isColumn);
    const fits = (pile: PileView) => {
        const top = topOf(pile);
        return top ? !!top.face && under(lead, top.face) : height(lead) === RANKS.length - 1;
    };

    if (isGoal(view.preset, from))
    {
        const home = came ? view.piles.find(pile => pile.id === came) : undefined;
        if (home && !isColumn(home)) return null;
        // where it lay before, also on a card that's still face down
        const back = home && (!home.count || !topOf(home)!.up || fits(home)) ? home : columns.find(fits);
        return back ? { cards, to: back.id } : null;
    }
    if (run.length === 1)
    {
        const goal = view.piles.find(pile => {
            if (!isGoal(view.preset, pile)) return false;
            const top = topOf(pile);
            return top ? !!top.face && top.face[0] === lead[0] && top.face !== "X" && height(top.face) + 1 === height(lead) : height(lead) === 0;
        });
        if (goal) return { cards, to: goal.id };
    }
    // to the right first, so tapping again tries the one after
    const at = columns.indexOf(from), round = [...columns.slice(at + 1), ...columns.slice(0, Math.max(0, at))];
    // a king that's at the bottom already has nothing to win from another empty place
    const settled = at >= 0 && run.length === from.count;
    const to = round.find(pile => pile.count && fits(pile)) ?? (settled ? undefined : round.find(pile => !pile.count && fits(pile)));
    return to ? { cards, to: to.id } : null;
}
