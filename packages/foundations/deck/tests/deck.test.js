import test from "node:test";
import assert from "node:assert/strict";
import { act, canDraw, canGuess, canTake, cleanDraft, hasGoals, nextPlace, faces, newDraft, sameGame, toPreset, fits, newTable, playable, PRESETS, rankOf, sit, viewOf } from "@cards/deck";

const preset = id => PRESETS.find(other => other.id === id);
function seeded(seed) {
    return max => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 2147483648 * max); };
}
function table(id, players, decks) {
    const state = newTable(preset(id), decks);
    const seats = Array.from({ length: players }, (_, i) => sit(state, { key: `k${i}`, name: `P${i}`, peer: `p${i}` }).id);
    return { state, seats };
}
const pile = (state, id) => state.piles.find(other => other.id === id);
const total = state => state.piles.reduce((sum, other) => sum + other.cards.length, 0);

/** A skitgubbe table mid game, with exactly these cards. */
function scene({ hands, play = [], draw = [], slots = {}, turn = 0 }) {
    let { state, seats } = table("skitgubbe", hands.length);
    state = act(state, seats[0], { type: "deal" }, { host: true });
    let n = 0;
    const cards = (list, up) => list.map(face => ({ id: `x${n++}`, face, up }));
    for (const other of state.piles) other.cards = [];
    hands.forEach((hand, i) => { pile(state, `${seats[i]}:hand`).cards = cards(hand, false); });
    for (const [key, { down = [], up = [] }] of Object.entries(slots)) pile(state, `${seats[key[0]]}:${key[1]}`).cards = [...cards(down, false), ...cards(up, true)];
    pile(state, "pile").cards = cards(play, true);
    pile(state, "draw").cards = cards(draw, false);
    state.phase = "play";
    state.turn = seats[turn];
    const id = face => state.piles.flatMap(other => other.cards).find(card => card.face === face).id;
    const go = (i, ...list) => { state = act(state, seats[i], { type: "move", to: "pile", cards: list.map(id) }); return state; };
    const does = (i, type) => { state = act(state, seats[i], { type }); return state; };
    const draws = i => { const top = pile(state, "draw").cards.at(-1); state = act(state, seats[i], { type: "move", cards: [top.id], to: `${seats[i]}:hand` }); return state; };
    const guesses = i => { state = act(state, seats[i], { type: "move", from: "draw", to: "pile" }); return state; };
    const faces = where => pile(state, where).cards.map(card => card.face);
    return { seats, go, does, draws, guesses, faces, get state() { return state; } };
}

test("deal: 3 down, 3 up, 3 in hand, the rest to draw", () => {
    let { state, seats } = table("skitgubbe", 3);
    state = act(state, seats[0], { type: "deal" }, { host: true });
    assert.equal(pile(state, "draw").cards.length, 52 - 27);
    assert.deepEqual(pile(state, `${seats[1]}:a`).cards.map(card => card.up), [false, true]);
    assert.equal(new Set(state.piles.flatMap(other => other.cards.map(card => card.face))).size, 52);
    assert.throws(() => act(state, seats[1], { type: "deal" }), /host/);
});

test("deal: says how many decks it takes", () => {
    const { state, seats } = table("skitgubbe", 7);
    assert.throws(() => act(state, seats[0], { type: "deal" }, { host: true }), /use 2 decks/);
});

test("a view holds nothing the player shouldn't know", () => {
    let { state, seats } = table("skitgubbe", 2);
    state = act(state, seats[0], { type: "deal" }, { host: true });
    const view = viewOf(state, seats[0], seats[0]);
    const text = JSON.stringify({ ...view, preset: null });
    for (const card of pile(state, `${seats[1]}:hand`).cards) assert.ok(!text.includes(card.id));
    for (const other of view.piles) for (const card of other.cards) if (!card.up && other.id !== `${seats[0]}:hand`) assert.equal(card.face, undefined);
    assert.ok(!text.includes("k1"));
    assert.equal(view.piles.find(other => other.id === `${seats[0]}:hand`).cards.every(card => card.face), true);
});

test("same or higher, 2 and 10 on anything", () => {
    const { rules } = preset("skitgubbe");
    assert.ok(fits(rules, "S7", "H7") && fits(rules, "S7", "HA") && fits(rules, "SA", "H2") && fits(rules, "SA", "H10") && fits(rules, "S2", "H3"));
    assert.ok(!fits(rules, "S7", "H6"));
    const s = scene({ hands: [["S5", "H9", "D3"], ["S8", "S9", "SJ"]], play: ["C7"] });
    assert.throws(() => s.go(0, "S5"), /Needs 7/);
    assert.throws(() => s.go(1, "S8"), /turn/);
    s.go(0, "H9");
    assert.equal(s.state.turn, s.seats[1]);
});

test("several of the same at once, never mixed", () => {
    const s = scene({ hands: [["S5", "H5", "D3"], ["S8", "S9", "SJ"]] });
    assert.throws(() => s.go(0, "S5", "D3"), /same kind/);
    s.go(0, "S5", "H5");
    assert.deepEqual(s.faces("pile"), ["S5", "H5"]);
});

test("10 removes the pile and the same player goes again", () => {
    const s = scene({ hands: [["S10", "H5", "D3"], ["S8"]], play: ["CA"] });
    s.go(0, "S10");
    assert.deepEqual(s.faces("pile"), []);
    assert.equal(s.state.turn, s.seats[0]);
});

test("four in a row removes it, over two players, but only where it fits", () => {
    const s = scene({ hands: [["S4", "H4", "D9"], ["C4", "D4", "SK"]], play: ["C3"] });
    s.go(0, "S4", "H4");
    s.go(1, "C4", "D4");
    assert.deepEqual(s.faces("pile"), []);
    assert.equal(s.state.turn, s.seats[1]);
    const no = scene({ hands: [["S4", "H4", "D4", "C4"], ["SK"]], play: ["C7"] });
    assert.throws(() => no.go(0, "S4", "H4", "D4", "C4"), /Needs 7/);
});

test("fast: add the same card just drawn, until the next one played", () => {
    const s = scene({ hands: [["S4", "H8", "D9"], ["C5", "D6", "SK"]], draw: ["C9", "H4"] });
    s.go(0, "S4");
    assert.equal(s.faces(`${s.seats[0]}:hand`).length, 2, "nobody draws for me");
    s.draws(0);
    assert.ok(s.faces(`${s.seats[0]}:hand`).includes("H4"));
    assert.throws(() => s.draws(0), /already/);
    s.go(0, "H4");
    assert.equal(s.state.turn, s.seats[1]);
    assert.throws(() => s.go(0, "H8"), /turn/);
    const late = scene({ hands: [["S4", "H8", "D9"], ["C5", "D6", "SK"]], draw: ["C9", "H4"] });
    late.go(0, "S4");
    late.draws(0);
    late.go(1, "C5");
    assert.throws(() => late.go(0, "H4"), /turn|Needs|moved/);
});

test("the last of the hand, then the same card face up in front, if fast", () => {
    const s = scene({ hands: [["S4"], ["C5", "D6"]], slots: { "0a": { down: ["S3"], up: ["H4"] }, "0b": { down: ["D3"], up: ["DK"] } } });
    s.go(0, "S4");
    s.go(0, "H4");
    assert.deepEqual(s.faces("pile"), ["S4", "H4"]);
    assert.equal(s.state.turn, s.seats[1]);
});

test("hand, then face up, then hidden", () => {
    const slots = { "0a": { down: ["S9"], up: ["H4"] }, "0b": { down: ["D3"] } };
    const s = scene({ hands: [["S4"], ["C5"]], slots });
    assert.throws(() => s.go(0, "H4"), /hand/);
    const t = scene({ hands: [[], ["C5"]], slots });
    assert.throws(() => t.go(0, "S9"), /face up/);
    const u = scene({ hands: [["S4"], ["C5"]], slots, draw: ["CK"] });
    assert.throws(() => u.go(0, "S4", "H4"), /draw/);
});

test("a hidden card that doesn't fit: pick up everything", () => {
    const s = scene({ hands: [[], ["C5"]], play: ["C8"], slots: { "0a": { down: ["S3"] }, "0b": { down: ["DQ"] } } });
    s.go(0, "S3");
    assert.deepEqual(s.faces("pile"), ["C8", "S3"], "it lies there for all to see");
    assert.equal(s.state.turn, s.seats[0]);
    assert.throws(() => s.go(0, "DQ"), /take the pile/);
    s.does(0, "pickup");
    assert.deepEqual(s.faces(`${s.seats[0]}:hand`), ["C8", "S3"]);
    assert.equal(s.state.turn, s.seats[1]);
});

test("guess from the draw pile", () => {
    const good = scene({ hands: [["S3", "S4", "S5"], ["C5"]], play: ["C8"], draw: ["H3", "DQ"] });
    good.does(0, "guess");
    assert.deepEqual(good.faces("pile"), ["C8", "DQ"]);
    const bad = scene({ hands: [["S3", "S4", "S5"], ["C5"]], play: ["C8"], draw: ["DQ", "H3"] });
    assert.throws(() => bad.does(0, "pickup"), /Guess first/);
    assert.equal(canTake(viewOf(bad.state, bad.seats[0], bad.seats[0])), false);
    bad.guesses(0);
    assert.deepEqual(bad.faces("pile"), ["C8", "H3"]);
    assert.equal(bad.state.turn, bad.seats[0]);
    const view = viewOf(bad.state, bad.seats[0], bad.seats[0]);
    assert.equal(canGuess(view), false);
    assert.equal(canTake(view), true);
    assert.equal(canTake(viewOf(bad.state, bad.seats[1], bad.seats[0])), false);
    for (const again of [() => bad.guesses(0), () => bad.does(0, "guess"), () => bad.go(0, "S5"), () => bad.draws(0)]) assert.throws(again, /take the pile/);
    bad.does(0, "pickup");
    assert.equal(bad.faces(`${bad.seats[0]}:hand`).length, 5);
    assert.equal(bad.state.turn, bad.seats[1]);
    assert.equal(canTake(viewOf(bad.state, bad.seats[1], bad.seats[0])), false, "nothing there");
});

test("guessing by hand: the top card, on my turn", () => {
    const s = scene({ hands: [["S9", "S4", "S5"], ["C5"]], play: ["C8"], draw: ["H3", "DQ"] });
    assert.throws(() => s.guesses(1), /turn/);
    assert.throws(() => s.go(0, "H3"), /top/);
    s.guesses(0);
    assert.deepEqual(s.faces("pile"), ["C8", "DQ"]);
    assert.equal(s.state.turn, s.seats[1]);
});

test("nothing left to draw: the pile can be taken, also when I could play", () => {
    const s = scene({ hands: [["S9", "SK"], ["C5"]], play: ["C8"] });
    s.does(0, "pickup");
    assert.deepEqual(s.faces(`${s.seats[0]}:hand`), ["S9", "SK", "C8"]);
    assert.equal(s.state.turn, s.seats[1]);
});

test("the host moves the turn on after a wrong guess: nobody is stuck", () => {
    const s = scene({ hands: [["S3", "S4", "S5"], ["C5", "C6", "C9"]], play: ["C8"], draw: ["DQ", "H3"] });
    s.guesses(0);
    const state = act(s.state, s.seats[0], { type: "turn", seat: s.seats[1] }, { host: true });
    assert.equal(state.tried, null);
});

test("the last one with cards is the skitgubbe", () => {
    const s = scene({ hands: [["S4"], ["C5"], ["C6"]] });
    s.go(0, "S4");
    assert.equal(s.state.phase, "play");
    s.go(1, "C5");
    assert.equal(s.state.phase, "over");
    assert.match(s.state.note.text, /P2 is the skitgubbe/);
});

test("before the start: same on same, an open place takes anything from anyone", () => {
    const s = scene({ hands: [["S4", "H9", "DK"], ["C5", "C6", "H8"]], draw: ["D2", "D3", "D5"], slots: { "0a": { down: ["C2"], up: ["C7"] }, "1a": { down: ["C3"], up: ["H4"] } } });
    let state = s.state;
    state.phase = "setup";
    const [me, other] = s.seats;
    const id = face => state.piles.flatMap(pile => pile.cards).find(card => card.face === face).id;
    const move = (who, face, to) => { state = act(state, who, { type: "move", cards: [id(face)], to }); };
    const faces = where => pile(state, where).cards.map(card => card.face);
    move(me, "S4", `${other}:a`);
    assert.equal(faces(`${me}:hand`).length, 2);
    assert.throws(() => act(state, me, { type: "ready", ready: true }), /each|Draw/);
    assert.throws(() => move(me, "D2", `${me}:hand`), /top/);
    move(me, "D5", `${me}:hand`);
    assert.equal(faces(`${me}:hand`).length, 3);
    assert.throws(() => move(me, "H9", `${other}:a`), /another 4/);
    assert.throws(() => move(me, "DK", `${me}:a`), /another 7/);
    assert.throws(() => move(me, "C2", `${me}:hand`), /hidden/);
    move(me, "C7", `${me}:hand`);
    assert.throws(() => act(state, me, { type: "ready", ready: true }), /each/);
    move(other, "H8", `${me}:a`);
    assert.deepEqual(faces(`${me}:a`), ["C2", "H8"]);
    assert.throws(() => move(me, "DK", `${me}:a`), /another 8/);
});

test("the lowest card starts, 2 and 10 are high", () => {
    const start = (...hands) => {
        const s = scene({ hands, slots: Object.fromEntries(hands.flatMap((_, i) => ["a", "b", "c"].map(slot => [`${i}${slot}`, { down: ["C3"], up: ["C3"] }]))) });
        let state = s.state;
        Object.assign(state, { phase: "setup", turn: null, starter: s.seats[0] });
        for (const seat of s.seats) state = act(state, seat, { type: "ready", ready: true });
        assert.equal(state.phase, "play");
        return [s.seats.indexOf(state.turn), state.note.text];
    };
    assert.deepEqual(start(["S5", "H2", "DK"], ["S4", "HA", "DA"]), [1, "P1 starts, lowest card: 4♠"]);
    assert.equal(start(["S2", "H10", "DA"], ["C2", "D10", "DK"])[0], 1);
    assert.deepEqual(start(["S3", "D4", "C4"], ["C3", "H4", "DA"], ["H3", "HA", "DK"]), [2, "P2 starts, lowest card: 3♥"]);
    assert.equal(start(["C3", "H4", "D5"], ["D3", "S9", "H9"])[0], 1);
    assert.equal(start(["D3", "H4", "D5"], ["S3", "S9", "H9"])[0], 1);
});

test("you draw yourself, and have to before playing on", () => {
    const s = scene({ hands: [["S4", "H8", "D9"], ["C5", "D6", "SK"]], draw: ["C9", "H7", "H4"] });
    s.go(0, "S4");
    s.go(1, "C5");
    assert.throws(() => s.go(0, "H8"), /Draw up to 3/);
    s.draws(0);
    s.go(0, "H8");
    assert.equal(s.state.out.length, 0);
});

test("never out on a 2, 10 or ace", () => {
    const s = scene({ hands: [["SA"], ["C5"]], play: ["C8"] });
    assert.throws(() => s.go(0, "SA"), /go out/);
    s.does(0, "pickup");
    const hidden = scene({ hands: [[], ["C5"]], play: ["C8"], slots: { "0a": { down: ["S10"] } } });
    hidden.go(0, "S10");
    hidden.does(0, "pickup");
    assert.deepEqual(hidden.faces(`${hidden.seats[0]}:hand`), ["C8", "S10"]);
    const alone = scene({ hands: [["SA", "HA"], ["C5", "C6"]] });
    assert.throws(() => alone.go(0, "SA", "HA"), /go out/);
    const none = scene({ hands: [["SA"], ["C5", "C6"]] });
    none.does(0, "pass");
    assert.equal(none.state.turn, none.seats[1]);
    assert.throws(() => none.does(1, "pass"), /Play/);
    const more = scene({ hands: [["SA"], ["C5"]], slots: { "0a": { down: ["S3"] } } });
    more.go(0, "SA");
});

test("rules off: a plain deck, turns only if wanted", () => {
    let { state, seats } = table("deck", 2);
    state = act(state, seats[0], { type: "deal" }, { host: true });
    state = act(state, seats[1], { type: "move", from: "draw", count: 2, to: `${seats[1]}:hand` });
    assert.equal(pile(state, `${seats[1]}:hand`).cards.length, 2);
    const theirs = pile(state, `${seats[1]}:hand`).cards[0].id;
    assert.throws(() => act(state, seats[0], { type: "move", cards: [theirs], to: "table" }), /not yours/);
    const ids = pile(state, "draw").cards.map(card => card.id);
    state = act(state, seats[0], { type: "shuffle", pile: "draw" });
    assert.ok(pile(state, "draw").cards.every(card => !ids.includes(card.id)));
    assert.equal(total(state), 52);
});

test("solitaire deals and turns the waste back over", () => {
    let { state, seats } = table("solitaire", 1);
    state = act(state, seats[0], { type: "deal" }, { host: true });
    assert.equal(pile(state, "t7").cards.length, 7);
    const first = pile(state, "draw").cards.map(card => card.face);
    while (pile(state, "draw").cards.length) state = act(state, seats[0], { type: "move", from: "draw", to: "waste" });
    state = act(state, seats[0], { type: "back", from: "waste", to: "draw" });
    assert.deepEqual(pile(state, "draw").cards.map(card => card.face), first);
});

test("whole games: bots get to an end and no card is ever lost", () => {
    let ended = 0;
    for (let seed = 1; seed <= 60; seed++)
    {
        const rnd = seeded(seed), players = 2 + seed % 5, decks = players > 5 || seed % 3 === 0 ? 2 : 1;
        let { state, seats } = table("skitgubbe", players, decks);
        state = act(state, seats[0], { type: "deal" }, { host: true, rnd });
        for (const seat of seats) state = act(state, seat, { type: "ready", ready: true });
        for (let step = 0; step < 4000 && state.phase === "play"; step++)
        {
            const me = state.turn;
            assert.ok(me, "someone's turn");
            let view = viewOf(state, me, me);
            for (; canDraw(view); view = viewOf(state, me, me)) state = act(state, me, { type: "move", from: "draw", to: `${me}:hand` });
            const mine = view.piles.filter(other => other.owner === me);
            const hand = mine.find(other => other.def === "hand").cards;
            const up = mine.filter(other => other.def !== "hand").flatMap(other => other.cards.filter(card => card.up));
            const down = mine.filter(other => other.def !== "hand").flatMap(other => other.cards.filter(card => !card.up));
            const from = hand.length ? hand : up.length ? up : down.slice(0, 1);
            assert.ok(from.length || view.tried === me, "whoever's turn it is has cards, or a pile to take");
            const fit = from.filter(card => !card.face || playable(view, card.face));
            const lead = fit.sort((a, b) => a.face && b.face ? faces(1).indexOf(a.face) % 13 - faces(1).indexOf(b.face) % 13 : 0)[0];
            const action = lead
                ? { type: "move", to: "pile", cards: lead.face ? fit.filter(card => rankOf(card.face) === rankOf(lead.face)).map(card => card.id) : [lead.id] }
                : { type: canGuess(view) ? "guess" : "pickup" };
            const tries = [action, ...hand.length ? [{ type: "pickup" }, { type: "pass" }, ...hand.map(card => ({ type: "move", to: "pile", cards: [card.id] }))] : [{ type: "pickup" }, { type: "pass" }]];
            let done = false;
            for (const next of tries) if (!done) try { state = act(state, me, next, { rnd }); done = true; } catch { /* the next one */ }
            assert.ok(done, "there's always something to do");
            assert.equal(total(state), 52 * decks);
        }
        if (state.phase === "over") ended++;
    }
    assert.ok(ended > 50, `only ${ended} of 60 ended`);
});

test("drafts: junk is refused or made whole, and always deals", () => {
    for (const junk of [null, 5, "x", [], {}, { id: 5 }]) assert.equal(cleanDraft(junk), null);
    const odd = cleanDraft({ id: "x", name: "<b>hi</b>", decks: 99, hand: "7", front: { piles: 50, up: -3 }, climb: { on: true, wild: ["2", "nope"], burn: "10" }, piles: [{ id: "hand" }, { id: "p1", tap: "p1", down: "rest" }, { id: "p1" }, null], notes: { K: "drink", evil: "x" } });
    assert.equal(odd.decks, 4);
    assert.deepEqual(odd.climb.wild, ["2"]);
    assert.deepEqual(odd.piles.map(one => one.role), ["", "draw", "play", "gone"]);
    assert.deepEqual(odd.notes, { K: "drink" });
    assert.deepEqual(cleanDraft(odd), odd);
    let state = newTable(toPreset(odd));
    const seats = [0, 1].map(i => sit(state, { key: `k${i}`, name: `P${i}`, peer: `p${i}` }).id);
    state = act(state, seats[0], { type: "deal" }, { host: true });
    assert.equal(total(state), 52 * 4);
});

test("drafts: the same game under another name is the same game", () => {
    const { draft } = preset("skitgubbe");
    assert.ok(sameGame(draft, { ...draft, id: "other", name: "Vändtia", author: "Ada" }));
    assert.ok(!sameGame(draft, { ...draft, hand: 4 }) && !sameGame(newDraft(), draft));
});

/** A solitaire with exactly these cards. */
function patience(piles) {
    let { state, seats: [me] } = table("solitaire", 1);
    state = act(state, me, { type: "deal" }, { host: true });
    let n = 0;
    for (const other of state.piles) other.cards = (piles[other.id] ?? []).map(face => ({ id: `y${n++}`, face: face.replace("-", ""), up: !face.startsWith("-") }));
    const id = face => state.piles.flatMap(other => other.cards).find(card => card.face === face).id;
    const tap = (face, came) => nextPlace(viewOf(state, me, me), id(face), came)?.to ?? null;
    const go = (face, to) => state = act(state, me, { type: "move", to, cards: [id(face)] });
    return { tap, go, get state() { return state; } };
}

test("solitaire: a tap knows where a card goes", () => {
    const { tap, go } = patience({ t1: ["SA"], t2: ["-D9", "S2"], t3: ["H3"], t4: ["CK"], t5: ["DQ", "CJ"], t7: ["H2"], waste: ["D3"] });
    assert.equal(tap("SA"), "up1", "an ace goes to an empty goal");
    go("SA", "up1");
    assert.equal(tap("S2"), "up1", "a two on its ace");
    assert.equal(tap("H2"), null, "not on another suit's ace");
    go("S2", "up1");
    assert.equal(tap("S2", "t2"), "t2", "back to where it came from, onto the face down one");
    assert.equal(tap("S2"), "t3", "or on what it fits when that's not known");
    assert.equal(tap("S2", "waste"), null, "from the pile it stays up");
    assert.equal(tap("SA", "t1"), null, "only the top one comes back");
    assert.equal(tap("DQ"), "t4", "a run goes together");
    assert.equal(tap("CK"), null, "a king at the bottom stays");
});

test("solitaire: done when every suit is up, with the time it took", () => {
    const suit = (s, cut = 0) => ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"].slice(0, 13 - cut).map(r => s + r);
    const game = patience({ up1: suit("S"), up2: suit("H"), up3: suit("C"), up4: suit("D", 1), t1: ["DK"] });
    assert.equal(game.state.phase, "play");
    assert.equal(game.tap("DK"), "up4");
    game.go("DK", "up4");
    assert.equal(game.state.phase, "over");
    assert.equal(typeof game.state.took, "number");
    assert.throws(() => game.go("DK", "t1"), /over/);
    assert.ok(hasGoals(preset("solitaire")) && !hasGoals(preset("skitgubbe")));
});

test("a plain deck: whoever says so won, not with the rules on", () => {
    let { state, seats } = table("deck", 2);
    state = act(state, seats[0], { type: "deal" }, { host: true });
    state = act(state, seats[1], { type: "won" });
    assert.deepEqual([state.phase, state.out], ["over", [seats[1]]]);
    const game = scene({ hands: [["S3"], ["S4"]] });
    assert.throws(() => game.does(0, "won"));
});
