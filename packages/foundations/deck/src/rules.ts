import { rankOf } from "./cards";
import { nextSeat, pick, pileId, pileOf, playing, put, refuse, say, seatName } from "./table";
import type { Action, Card, Face, Pile, Rank, Rules, Seat, State, View } from "./types";

/** Same or higher, or a card that goes on anything. */
export function fits(rules: Rules, top: Face | undefined, face: Face) {
    const rank = rankOf(face);
    if (!top || rules.wild.includes(rank)) return true;
    return rules.order.indexOf(rank) >= rules.order.indexOf(rankOf(top));
}

/** Best first: what removes the pile, what goes on anything, then high to low. */
export const ranking = (rules: Rules): Rank[] => [...new Set([...rules.burn, ...rules.wild, ...[...rules.order].reverse()])];

/** Of the same rank the highest suit starts. */
const FIRST = ["H", "S", "D", "C"], SIGN: Record<string, string> = { H: "♥", S: "♠", D: "♦", C: "♣" };

/** Who has the lowest card in hand, of those the highest suit: the three of hearts always starts. */
export function lowest(state: State, rules: Rules, seats: Seat[]) {
    const best = ranking(rules);
    const worth = ({ face }: Card) => best.indexOf(rankOf(face)) * 4 + 3 - FIRST.indexOf(face[0]);
    let low: { seat: string; card: Card } | null = null;
    for (const seat of seats) for (const card of pileOf(state, pileId(rules.hand, seat.id)).cards)
        if (!low || worth(card) > worth(low.card)) low = { seat: seat.id, card };
    return low && { seat: low.seat, name: rankOf(low.card.face) + SIGN[low.card.face[0]] };
}

const topOf = (pile: Pick<Pile, "cards">) => pile.cards[pile.cards.length - 1];

/** All I have left are cards nobody can go out with, and there's no pile to pick up either: only passing is left. */
export function stuck(rules: Rules, mine: { face?: Face }[], draw: number, play: number) {
    if (draw || play || !mine.length || mine.some(card => !card.face)) return false;
    const rank = rankOf(mine[0].face!);
    return rules.noExit.includes(rank) && mine.every(card => rankOf(card.face!) === rank);
}

/** Could I play this now? For showing it, the host decides. */
export function playable(view: View, face: Face): boolean {
    const rules = view.preset.rules;
    if (!rules || !view.strict || view.phase !== "play") return true;
    if (view.tried === view.me) return false;
    if (view.turn !== view.me) return view.last?.seat === view.me && view.last.rank === rankOf(face);
    const top = topOf(view.piles.find(pile => pile.id === rules.play)! as Pile);
    return fits(rules, top?.face, face);
}

/** Watches the rules of a `climb` game (see `Rules`). Throws `Refused` for what they don't allow. */
export function referee(state: State, me: string, action: Action) {
    const rules = state.preset.rules!;
    const draw = pileOf(state, rules.draw);
    const play = pileOf(state, rules.play);
    const hand = pileOf(state, pileId(rules.hand, me));
    const slots = rules.slots.map(slot => pileOf(state, pileId(slot, me)));

    /** Would I be out without these? */
    const last = (cards: Card[]) => !draw.cards.length && [hand, ...slots].every(pile => pile.cards.every(card => cards.includes(card)));
    const exits = (cards: Card[]) => last(cards) && rules.noExit.includes(rankOf(cards[0].face));
    const special = rules.noExit.join(", ");

    /** Nobody draws for you, but you can't play on with too few. */
    const short = () => hand.cards.length < rules.hold && draw.cards.length > 0;
    const full = () => { if (short()) refuse(`Draw up to ${rules.hold} cards first`); };
    const myTurn = () => {
        if (state.phase !== "play") refuse(state.phase === "over" ? "This round is over" : "Not everyone is ready");
        if (state.turn !== me) refuse(`It's ${seatName(state, state.turn)}'s turn`);
    };
    const pickup = (text: string) => {
        put(state, [...play.cards], hand);
        state.last = null;
        state.tried = null;
        state.turn = nextSeat(state, me);
        say(state, text);
    };
    const free = () => { if (state.tried === me) refuse("That didn't fit, take the pile"); };
    /** The cards lie on the pile now: does it go away, who's next, is someone done? */
    const played = (cards: Card[]) => {
        const rank = rankOf(cards[0].face);
        const name = seatName(state, me);
        let same = 0;
        while (same < play.cards.length && rankOf(play.cards[play.cards.length - 1 - same].face) === rank) same++;
        const gone = rules.burn.includes(rank) || (rules.row > 0 && same >= rules.row);

        state.last = gone ? null : { seat: me, rank };
        if (gone) put(state, [...play.cards], pileOf(state, rules.burnt));
        say(state, `${name} played ${cards.map(() => rank).join(" ")}${gone ? ", the pile is gone" : ""}`);

        // someone adding to their own card doesn't move the turn on
        const turn = state.turn;
        if (!draw.cards.length && !hand.cards.length && slots.every(slot => !slot.cards.length))
        {
            state.out.push(me);
            state.last = null;
            say(state, `${name} is out!`);
        }
        const left = playing(state);
        if (left.length < 2)
        {
            state.phase = "over";
            state.turn = null;
            if (left[0]) say(state, `${left[0].name} is the ${state.preset.name.toLowerCase()}!`);
            return;
        }
        if (gone) state.turn = state.out.includes(me) ? nextSeat(state, me) : me;
        else if (turn === me) state.turn = nextSeat(state, me);
    };

    if (action.type === "ready")
    {
        if (slots.some(slot => !topOf(slot)?.up)) refuse("Put a card on each of your three piles first");
        full();
        return;
    }
    if (action.type === "pickup")
    {
        myTurn();
        if (!play.cards.length) refuse("There's no pile to pick up");
        if (draw.cards.length && state.tried !== me) refuse("Guess first: put the top card of the draw pile on the pile");
        return pickup(`${seatName(state, me)} picked up the pile`);
    }
    if (action.type === "guess")
    {
        myTurn();
        free();
        const card = topOf(draw) ?? refuse("Nothing left to guess with");
        return attempt(card);
    }
    if (action.type === "pass")
    {
        myTurn();
        const mine = [...hand.cards, ...slots.flatMap(slot => slot.cards.map(card => card.up ? card : { ...card, face: "" }))];
        if (!stuck(rules, mine, draw.cards.length, play.cards.length)) refuse("Play, guess or pick up the pile");
        state.last = null;
        state.turn = nextSeat(state, me);
        return say(state, `${seatName(state, me)} can't go out on that and passed`);
    }
    if (action.type !== "move") return refuse("Not with the rules on");

    const picked = pick(state, action);
    const cards = picked.map(({ card }) => card);
    if (!cards.length) refuse("Nothing there");
    if (picked.some(({ pile }) => pile === draw))
    {
        if (state.phase === "over") refuse("This round is over");
        free();
        if (action.to !== hand.id && (action.to !== play.id || state.phase !== "play")) refuse("What you draw goes in your hand");
        if (cards.length > 1 || cards[0] !== topOf(draw)) refuse("One at a time, from the top");
        if (action.to === play.id)
        {
            myTurn();
            return attempt(cards[0]);
        }
        if (!short()) refuse(`You have ${rules.hold} already, put it on the pile to guess`);
        return put(state, cards, hand);
    }
    if (state.phase === "setup") return arrange();
    if (action.to !== rules.play) refuse("Cards go on the pile");
    if (state.phase !== "play") myTurn();
    free();
    if (picked.some(({ pile }) => pile !== hand && !slots.includes(pile))) refuse("That's not yours");

    // the hand first, then what lies face up in front, then the hidden ones
    if (picked.some(({ pile }) => pile !== hand))
    {
        if (draw.cards.length) refuse("Not while there are cards to draw");
        if (hand.cards.some(card => !cards.includes(card))) refuse("Your hand goes first");
    }
    const hidden = picked.filter(({ card, pile }) => pile !== hand && !card.up);
    if (hidden.length)
    {
        myTurn();
        if (cards.length > 1) refuse("One hidden card at a time");
        if (hand.cards.length) refuse("Your hand goes first");
        if (slots.some(slot => slot.cards.some(card => card.up))) refuse("The face up cards go first");
        return attempt(cards[0]);
    }

    const rank = rankOf(cards[0].face);
    if (cards.some(card => rankOf(card.face) !== rank)) refuse("Only cards of the same kind together");
    if (state.turn !== me && !(state.last?.seat === me && state.last.rank === rank)) myTurn();
    // adding to what I just played can go before drawing: that has to be quick
    if (!(state.last?.seat === me && state.last.rank === rank)) full();
    const top = topOf(play);
    if (!fits(rules, top?.face, cards[0].face)) refuse(`Needs ${rankOf(top.face)} or higher`);
    if (exits(cards)) refuse(`You can't go out on ${special}`);
    put(state, cards, play);
    played(cards);

    /** A card nobody has seen. Doesn't it fit, then it stays there for all to see until I take the pile. */
    function attempt(card: Card) {
        const exit = exits([card]);
        const ok = fits(rules, topOf(play)?.face, card.face) && !exit;
        put(state, [card], play);
        if (ok) return played([card]);
        state.last = null;
        state.tried = me;
        say(state, `${seatName(state, me)} ${exit ? `can't go out on ${rankOf(card.face)}` : `tried ${rankOf(card.face)}, it doesn't fit`}`);
    }

    /**
     * Before the start: the same cards go together, on anyone's piles. Picking up what lies in front leaves
     * that place open, and then anyone can put anything there.
     */
    function arrange() {
        const seat = state.seats.find(other => other.id === me)!;
        if (seat.ready) refuse("You already pressed ready");
        const to = pileOf(state, action.type === "move" ? action.to : "");
        if (!to.owner || (to !== hand && to.id === pileId(rules.hand, to.owner))) refuse("Put it on one of the three piles");
        if (picked.some(({ pile }) => pile !== hand && !slots.includes(pile))) refuse("That's not yours");
        if (picked.some(({ card, pile }) => pile !== hand && !card.up)) refuse("The hidden ones stay where they are");
        if (picked.some(({ pile }) => pile === to)) return;
        if (to === hand) return put(state, cards, hand);

        const kind = rankOf(cards[0].face);
        if (cards.some(card => rankOf(card.face) !== kind)) refuse("Only cards of the same kind together");
        const lying = to.cards.find(card => card.up);
        if (lying && rankOf(lying.face) !== kind) refuse(`Only another ${rankOf(lying.face)} goes there`);
        put(state, cards, to);
    }
}

const countOf = (view: View, id: string) => view.piles.find(pile => pile.id === id)?.count ?? 0;
const mayAct = (view: View) => !!view.preset.rules && view.strict && view.phase === "play" && view.turn === view.me;

/** I can put the top card of the draw pile on the pile, unseen. */
export const canGuess = (view: View) => mayAct(view) && view.tried !== view.me && countOf(view, view.preset.rules!.draw) > 0;

/** I can take the pile: always, but while there are cards to draw only after a guess that didn't fit. */
export const canTake = (view: View) => mayAct(view) && countOf(view, view.preset.rules!.play) > 0 && (view.tried === view.me || !countOf(view, view.preset.rules!.draw));

/** Too few in hand while there are cards to draw: I can take one. */
export function canDraw(view: View) {
    const { rules } = view.preset;
    if (!rules || !view.strict || view.tried === view.me || (view.phase !== "play" && view.phase !== "setup")) return false;
    const count = (id: string) => countOf(view, id);
    const me = view.seats.find(seat => seat.id === view.me);
    return !!me?.dealt && !me.out && count(rules.draw) > 0 && count(pileId(rules.hand, view.me)) < rules.hold;
}
