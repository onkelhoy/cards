import { rankOf } from "./cards";
import { nextSeat, pick, pileId, pileOf, playing, put, refuse, say, seatName } from "./table";
import type { Action, Card, Face, Pile, Rules, State, View } from "./types";

/** Same or higher, or a card that goes on anything. */
export function fits(rules: Rules, top: Face | undefined, face: Face) {
    const rank = rankOf(face);
    if (!top || rules.wild.includes(rank)) return true;
    return rules.order.indexOf(rank) >= rules.order.indexOf(rankOf(top));
}

const topOf = (pile: Pick<Pile, "cards">) => pile.cards[pile.cards.length - 1];

/** Could I play this now? For showing it, the host decides. */
export function playable(view: View, face: Face): boolean {
    const rules = view.preset.rules;
    if (!rules || !view.strict || view.phase !== "play") return true;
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

    const refill = () => {
        while (hand.cards.length < rules.hold && draw.cards.length) put(state, [topOf(draw)], hand);
    };
    const myTurn = () => {
        if (state.phase !== "play") refuse(state.phase === "over" ? "This round is over" : "Not everyone is ready");
        if (state.turn !== me) refuse(`It's ${seatName(state, state.turn)}'s turn`);
    };
    const pickup = (text: string) => {
        put(state, [...play.cards], hand);
        state.last = null;
        state.turn = nextSeat(state, me);
        say(state, text);
    };
    /** The cards lie on the pile now: does it go away, who's next, is someone done? */
    const played = (cards: Card[]) => {
        const rank = rankOf(cards[0].face);
        const name = seatName(state, me);
        let same = 0;
        while (same < play.cards.length && rankOf(play.cards[play.cards.length - 1 - same].face) === rank) same++;
        const gone = rules.burn.includes(rank) || (rules.row > 0 && same >= rules.row);

        refill();
        state.last = gone ? null : { seat: me, rank };
        if (gone) put(state, [...play.cards], pileOf(state, rules.burnt));
        say(state, `${name} played ${cards.map(() => rank).join(" ")}${gone ? ", the pile is gone" : ""}`);

        // someone adding to their own card doesn't move the turn on
        const turn = state.turn;
        if (!hand.cards.length && slots.every(slot => !slot.cards.length))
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
        return;
    }
    if (action.type === "pickup")
    {
        myTurn();
        if (!play.cards.length) refuse("There's no pile to pick up");
        return pickup(`${seatName(state, me)} picked up the pile`);
    }
    if (action.type === "guess")
    {
        myTurn();
        const card = topOf(draw) ?? refuse("Nothing left to guess with");
        return attempt(card);
    }
    if (action.type !== "move") return refuse("Not with the rules on");

    const picked = pick(state, action);
    const cards = picked.map(({ card }) => card);
    if (!cards.length) refuse("Nothing there");
    if (state.phase === "setup") return arrange();
    if (action.to !== rules.play) refuse("Cards go on the pile");
    if (state.phase !== "play") myTurn();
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
    const top = topOf(play);
    if (!fits(rules, top?.face, cards[0].face)) refuse(`Needs ${rankOf(top.face)} or higher`);
    put(state, cards, play);
    played(cards);

    /** A card nobody has seen: it fits, or the pile is yours. */
    function attempt(card: Card) {
        const ok = fits(rules, topOf(play)?.face, card.face);
        put(state, [card], play);
        if (ok) return played([card]);
        pickup(`${seatName(state, me)} tried a ${rankOf(card.face)} and picked up the pile`);
    }

    /** Before the start: group the same cards on anyone's piles, swap your own, always `hold` in hand. */
    function arrange() {
        const seat = state.seats.find(other => other.id === me)!;
        if (seat.ready) refuse("You already pressed ready");
        const to = pileOf(state, action.type === "move" ? action.to : "");
        if (to === draw || !to.owner || to.id === pileId(rules.hand, to.owner)) refuse("Put it on one of the three piles");
        const kind = rankOf(cards[0].face);
        if (picked.some(({ card, pile }) => (pile !== hand && !slots.includes(pile)) || (pile !== hand && !card.up))) refuse("That's not yours to move");
        if (picked.some(({ pile }) => pile === to)) return;
        if (cards.some(card => rankOf(card.face) !== kind)) refuse("Only cards of the same kind together");

        const lying = to.cards.filter(card => card.up);
        const same = lying.length > 0 && rankOf(lying[0].face) === kind;
        if (!same)
        {
            if (to.owner !== me) refuse("Only the same card goes on someone else's");
            if (state.seats.find(other => other.id === to.owner)?.ready) refuse("They already pressed ready");
            const source = picked[0].pile;
            // a swap: what lay there goes where these came from
            if (lying.length) put(state, lying, source);
        }
        put(state, cards, to);
        refill();
    }
}
