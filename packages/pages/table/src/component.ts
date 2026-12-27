import { CustomElement } from "@papit/web-component";
import { canDraw, canGuess, canTake, hasGoals, nameOf, nextPlace, pileId, playable, ranking, rankOf, RANKS, stuck, SUITS, type Action, type CardView, type PileDef, type PileView, type View } from "@cards/deck";
import "@cards/card";
import { DECKS, deckName, nextDeck, setDeck, type Card } from "@cards/card";
import "@cards/share";
import type { Share } from "@cards/share";
import "@papit/dialog";
import "@papit/switch";

import { layout, pileName, TALL, type Layout } from "./layout";
import sheet from "./style.css" with { type: "css" };

type Dialog = HTMLElement & { showModal(): void; close(): void };
type Drag = {
    ids: string[];
    pointer: number;
    /** Where the finger went down, and is. */
    x: number; y: number; dx: number; dy: number;
    on: boolean;
    /** The one under the finger, and the pile it's from. */
    lead: string; home: string;
    /** Where every card lay. */
    lay: Layout["cards"];
    /** The same cards of mine lying there: I take them all, or just this one and the others one by one. */
    all: string[];
    single: boolean;
    /** Been away from its pile. */
    left: boolean;
    /** Where each card is now: they follow the finger, the ones behind a little later. */
    at: Map<string, { x: number; y: number; r: number }>;
    /** The one I'm over, about to come along. */
    over?: string;
    timer?: ReturnType<typeof setTimeout>;
    /** Moving it in my hand: how it was, how the others lie without it, and how it would be now. */
    before?: string[]; rest?: Layout["cards"]; order?: string[];
};

const RAIN = 48;
const time = (ms: number) => {
    const seconds = Math.floor(ms / 1000), minutes = Math.floor(seconds / 60);
    return `${minutes >= 60 ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}` : minutes}:${String(seconds % 60).padStart(2, "0")}`;
};

const DRAG_FROM = 8;
/** Holding still this long takes one instead of all, and this long over another takes that too. */
const ONE_MS = 380, MORE_MS = 110;
const DOUBLE_MS = 350;
const NOPE_MS = 2500;
/** How much of the way to the finger a card goes each frame, and how much less each one behind it. */
const FOLLOW = .42, TRAIL = .8;
/** Between the cards held, so each can be seen. */
const SPREAD = 16;
const LEAN_MOST = 14;
/** Between cards on their way at the same time. */
const STAGGER = 28;
/** However many there are, the last one leaves within this. */
const STAGGER_MOST = 400;
const stagger = (nth: number) => Math.round(STAGGER_MOST * (1 - Math.exp(-nth * STAGGER / STAGGER_MOST)));
/** A card put down waits this long there for the host's answer. */
const HOLD_MS = 900;
/** How long a pile that goes away stays to be seen. */
const BURN_MS = 1100;

/**
 * The table. Set `view` (and `invite`), it shows it and says what the player wants.
 *
 * Tap cards to pick them up and a pile to put them there, or drag them, or double tap to play. Of several the
 * same a tap takes one, a drag or double tap all. Hold still (or bring them back) for one, go over the others for more.
 * Cards keep their element between views, so they glide from pile to pile.
 *
 * @element cd-table
 * @fires act `CustomEvent<Action>` @fires leave `CustomEvent`
 */
export class Table extends CustomElement {
    static sheet = sheet;

    private _view: View | null = null;
    private _invite: { code: string; link: string } | null = null;
    private spots: Layout | null = null;
    private cards = new Map<string, Card>();
    private piles = new Map<string, HTMLButtonElement>();
    private picked = new Set<string>();
    private drag: Drag | null = null;
    private tapped = { id: "", at: 0 };
    /** My hand the way I put it. Null: in order. */
    private arranged: string[] | null = null;
    private peeking: string | null = null;
    /** Put down, not answered yet: they stay where they were let go. */
    private held = new Set<string>();
    private heldTimer: ReturnType<typeof setTimeout> | undefined;
    private frame = 0;
    /** Cards per pile the last time, to see where a new one came from. */
    private counts = new Map<string, number>();
    /** The fastest so far (ms), for games against the clock. */
    best: number | null = null;
    /** Where the cards on the goals came from. */
    private came = new Map<string, string>();
    /** The clock of the last view, and when that was. */
    private clock = { ms: 0, at: 0 };
    private tick: ReturnType<typeof setInterval> | undefined;
    /** The win screen was put away to look at the table. */
    private looked = false;
    private nopeTimer: ReturnType<typeof setTimeout> | undefined;
    private resize = new ResizeObserver(() => this.paint());

    get view() { return this._view; }
    set view(view: View | null) {
        for (const id of this.held)
        {
            const before = this.holder(id)?.id;
            if (view?.piles.find(pile => pile.cards.some(card => card.id === id))?.id !== before) this.held.delete(id);
        }
        if (view) this.remember(view);
        this._view = view;
        this.paint();
        this.finish();
    }

    private remember(view: View) {
        for (const pile of view.piles)
        {
            if (!view.preset.piles.find(def => def.id === pile.def)?.goal) continue;
            for (const card of pile.cards)
            {
                const before = this.holder(card.id);
                if (before && before.id !== pile.id) this.came.set(card.id, before.id);
            }
        }
        this.clock = { ms: view.clock ?? 0, at: performance.now() };
    }

    get invite() { return this._invite; }
    set invite(invite: { code: string; link: string } | null) {
        this._invite = invite;
        for (const share of this.shadowRoot?.querySelectorAll<Share>("cd-share") ?? [])
        {
            share.hidden = !invite;
            if (!invite) continue;
            share.link = invite.link;
            share.code = invite.code;
        }
    }

    /** Says why something can't be done. */
    nope(text: string) {
        const note = this.$(".note");
        note.textContent = text;
        note.classList.add("nope");
        clearTimeout(this.nopeTimer);
        this.nopeTimer = setTimeout(() => { note.classList.remove("nope"); this.paint(); }, NOPE_MS);
        this.drag = null;
        this.held.clear();
        this.paint();
        buzz([20, 40, 20]);
    }

    // the markup never changes, `paint` fills it
    render() {
        return `
            <header>
                <button class="menu" aria-label="Menu"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg></button>
                <div class="seats"></div>
                <p class="note" role="status"></p>
                <span class="clock" aria-hidden="true" hidden></span>
                <slot name="talk"></slot>
            </header>
            <div class="board">
            </div>
            <div class="win" hidden></div>
            <div class="bar"></div>
            <pap-dialog class="menu-sheet" header="Table" close-outside-click>
                <div class="sheet"><cd-share no-scan hidden></cd-share><div class="sheet actions"></div><dl class="notes"></dl></div>
            </pap-dialog>
            <pap-dialog class="peek-sheet" close-outside-click>
                <div class="sheet"><div class="peek"></div><div class="sheet hosting"></div></div>
            </pap-dialog>`;
    }

    firstRender() {
        super.firstRender();
        const board = this.$(".board");
        this.resize.observe(board);
        board.addEventListener("pointerdown", this.handleDown);
        board.addEventListener("pointermove", this.handleMove);
        board.addEventListener("pointerup", this.handleUp);
        board.addEventListener("pointercancel", this.handleCancel);
        board.addEventListener("keydown", this.handleKey);
        this.$(".menu").addEventListener("click", () => { this.paintMenu(); this.$<Dialog>(".menu-sheet").showModal(); });
        this.invite = this._invite;
        this.paint();
    }

    disconnectedCallback() {
        super.disconnectedCallback?.();
        this.resize.disconnect();
        cancelAnimationFrame(this.frame);
        clearTimeout(this.heldTimer);
        clearTimeout(this.nopeTimer);
        clearInterval(this.tick);
        this.tick = undefined;
    }

    private $<T extends HTMLElement = HTMLElement>(selector: string) { return this.shadowRoot!.querySelector<T>(selector)!; }

    private act(action: Action) {
        this.dispatchEvent(new CustomEvent("act", { detail: action }));
    }

    // ------------------------------------------------------------------ reading the view

    private def(pile: Pick<PileView, "def">): PileDef { return this._view!.preset.piles.find(def => def.id === pile.def)!; }
    private pile(id: string) { return this._view?.piles.find(pile => pile.id === id); }
    private holder(card: string) { return this._view?.piles.find(pile => pile.cards.some(other => other.id === card)); }
    private get rules() { return this._view?.strict ? this._view.preset.rules : undefined; }
    private get me() { return this._view?.seats.find(seat => seat.id === this._view!.me); }
    private get hosting() { return !!this._view && this._view.me === this._view.host; }
    private get myTurn() { return !!this._view?.turn && this._view.turn === this._view.me; }

    /** The hand in order. With rules the best first: what removes the pile, what goes on anything, then high to low. */
    private inOrder(pile: PileView) {
        const rules = this._view?.preset.rules;
        const order = rules ? ranking(rules) : RANKS;
        const worth = (card: CardView) => card.face ? order.indexOf(rankOf(card.face)) * 4 + SUITS.indexOf(card.face[0] as typeof SUITS[number]) : -1;
        return [...pile.cards].sort((a, b) => worth(a) - worth(b)).map(card => card.id);
    }

    /** The hand as I put it, new cards on the right. In order as long as I didn't touch it. */
    private order = (pile: PileView) => {
        const ids = pile.cards.map(card => card.id), mine = (this.drag?.order ?? this.arranged)?.filter(id => ids.includes(id));
        return mine?.length ? [...mine, ...ids.filter(id => !mine.includes(id))] : this.inOrder(pile);
    };

    private get hand() { return this._view?.piles.find(pile => pile.owner === this._view!.me && this.def(pile).layout === "hand"); }

    /** The hand with what I'm dragging where I hold it: between the cards as they'd lie without it. */
    private between(drag: Drag, hand: PileView) {
        const board = this.$(".board"), before = drag.before ??= this.order(hand);
        const rest = before.filter(id => !drag.ids.includes(id));
        const spots = drag.rest ??= layout(this._view!, board.clientWidth, board.clientHeight, () => rest).cards;
        const from = drag.lay.get(drag.lead)!, x = from.x + drag.dx, y = from.y + drag.dy;
        // the last of each column is the one in front
        const fronts = rest.filter((id, n) => spots.get(id)!.col !== spots.get(rest[n + 1])?.col);
        const away = (row: number) => { const all = fronts.filter(id => spots.get(id)!.row === row); return Math.abs(all.reduce((sum, id) => sum + spots.get(id)!.y, 0) / all.length - y); };
        const row = [...new Set(fronts.map(id => spots.get(id)!.row!))].sort((a, b) => away(a) - away(b))[0];
        const after = fronts.filter(id => { const spot = spots.get(id)!; return spot.row! < row || (spot.row === row && spot.x < x); }).pop();
        const at = after ? rest.indexOf(after) + 1 : 0;
        return [...rest.slice(0, at), ...before.filter(id => drag.ids.includes(id)), ...rest.slice(at)];
    }

    /** Something I can pick up: my own, or an open pile's. */
    /** I have too few cards, and this is where I take one. */
    private drawing(pile: PileView) { return pile.id === this.rules?.draw && canDraw(this._view!); }
    private draw = () => {
        const { rules } = this;
        if (!rules) return;
        buzz(8);
        this.act({ type: "move", from: rules.draw, to: pileId(rules.hand, this._view!.me) });
    };

    private guessing(pile: PileView) { return pile.id === this.rules?.draw && canGuess(this._view!); }
    private taking(pile: PileView) { return pile.id === this.rules?.play && canTake(this._view!); }
    private take = () => {
        buzz(8);
        this.act({ type: "pickup" });
    };

    /** What I can still add to the cards I just played, until the next one plays. */
    private more(): string[] {
        const view = this._view!, { rules } = this;
        if (!rules || view.phase !== "play" || view.last?.seat !== view.me || view.turn === view.me) return [];
        const mine = view.piles.filter(pile => pile.owner === view.me), hand = mine.find(pile => pile.def === rules.hand);
        const same = (cards: CardView[]) => cards.filter(card => card.face && rankOf(card.face) === view.last!.rank).map(card => card.id);
        // what lies in front only counts when the hand and the draw pile are done
        const rest = hand?.count || this.pile(rules.draw)?.count ? [] : same(mine.flatMap(pile => pile.cards.filter(card => card.up)));
        const add = [...same(hand?.cards ?? []), ...rest];
        return add;
    }

    private mine(pile: PileView) {
        return pile.owner === this._view?.me || this.drawing(pile) || this.guessing(pile) || this.taking(pile) || (!pile.owner && !this.rules && this.def(pile).take !== "owner");
    }

    // ------------------------------------------------------------------ showing it

    private paint() {
        const view = this._view, board = this.shadowRoot?.querySelector<HTMLElement>(".board");
        if (!view || !board) return;
        const ids = new Set(view.piles.flatMap(pile => pile.cards.map(card => card.id)));
        for (const id of this.picked) if (!ids.has(id)) this.picked.delete(id);
        if (this.drag?.ids.some(id => !ids.has(id))) this.drag = null;

        this.paintSeats(view);
        this.paintBar(view);
        if (this.peeking) this.paintPeek();
        const note = this.$(".note");
        if (!note.classList.contains("nope"))
        {
            const drag = this.drag?.on && this.drag.all.length > 1 ? this.drag : undefined;
            note.textContent = drag ? `${drag.ids.length} of ${drag.all.length}. ${drag.single ? "Go over the others to take them too" : "Bring them back to take just one"}` : view.tried === view.me && this.myTurn ? "That doesn't fit. Drag the pile to your hand" : this.myTurn ? `Your turn. ${view.note.text}` : view.note.text;
            note.classList.toggle("mine", this.myTurn);
        }

        const { clientWidth: width, clientHeight: height } = board;
        if (!width || !height) return;
        this.spots = layout(view, width, height, this.order);
        this.style.setProperty("--cd-card", `${this.spots.card}px`);
        this.paintPiles(view, board);
        this.paintCards(view, board);
    }

    // ------------------------------------------------------------------ the clock and the end

    private showClock = () => {
        const { ms, at } = this.clock, running = this._view?.phase === "play";
        this.$(".clock").textContent = time(running ? ms + performance.now() - at : ms);
    };

    private finish() {
        const view = this._view, win = this.shadowRoot?.querySelector<HTMLElement>(".win");
        if (!win) return;
        const against = !!view && hasGoals(view.preset) && view.phase !== "wait";
        this.$(".clock").hidden = !against;
        clearInterval(this.tick);
        if (against)
        {
            this.showClock();
            if (view.phase === "play") this.tick = setInterval(this.showClock, 1000);
        }
        if (view?.phase !== "over")
        {
            win.hidden = true;
            this.looked = false;
            return;
        }
        if (this.looked) return;

        const seats = view.seats.filter(seat => seat.dealt), out = seats.filter(seat => seat.out).sort((a, b) => a.out - b.out), last = seats.filter(seat => !seat.out);
        const me = this.me, mine = me?.out ?? 0;
        const loser = !!view.preset.rules && out.length > 0 && last.length === 1;
        const lost = loser && last[0] === me;
        const title = against && out.length ? "You did it!"
            : mine === 1 ? "You won!"
            : lost ? `You're the ${view.preset.name.toLowerCase()}!`
            : mine ? `You came number ${mine}`
            : out.length ? `${out[0].name} won!` : "This round is over";

        const fresh = win.hidden, box = document.createElement("div");
        box.className = "win-box";
        const head = document.createElement("h2");
        head.textContent = title;
        box.append(head);
        if (against && view.clock)
        {
            const now = document.createElement("p"), best = document.createElement("p");
            now.className = "time";
            now.textContent = time(view.clock);
            best.textContent = !this.best ? "Your first time, now beat it" : view.clock < this.best ? `New best time! Before: ${time(this.best)}` : `Best time: ${time(this.best)}`;
            box.append(now, best);
        }
        else if (loser)
        {
            const list = document.createElement("ol");
            for (const seat of [...out, ...last])
            {
                const line = document.createElement("li");
                line.textContent = seat === me ? "You" : seat.name;
                if (seat === last[0]) line.append(`, the ${view.preset.name.toLowerCase()}`);
                list.append(line);
            }
            box.append(list);
        }
        const buttons = document.createElement("div");
        buttons.className = "win-buttons";
        if (this.hosting) buttons.append(
            button("Play again", () => this.act({ type: "deal" }), "main"),
            button("Change game", () => this.act({ type: "setup", preset: view.preset, decks: view.decks })),
        );
        buttons.append(button("See the table", () => { this.looked = true; win.hidden = true; }));
        box.append(buttons);
        win.replaceChildren(box);
        win.hidden = false;
        if (!fresh) return;
        buttons.querySelector("button")!.focus({ preventScroll: true });
        if (out.length && !lost) this.rain(win);
    }

    /** Suits all over, the way a won solitaire should feel. */
    private rain(win: HTMLElement) {
        buzz([30, 60, 30, 60, 80]);
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const { clientWidth: width, clientHeight: height } = win;
        for (let n = 0; n < RAIN; n++)
        {
            const suit = document.createElement("span");
            suit.className = n % 2 ? "suit red" : "suit";
            suit.textContent = "♠♥♣♦"[n % 4];
            win.prepend(suit);
            const side = (Math.random() - .5) * width * 1.3, peak = -height * (.25 + Math.random() * .3), spin = (Math.random() - .5) * 900;
            const size = .7 + Math.random() * 1.1;
            // up out of the middle, then down past the edge
            suit.animate([
                { transform: `translate(0, 0) rotate(0deg) scale(.2)`, easing: "cubic-bezier(.1, .7, .4, 1)" },
                { transform: `translate(${side * .55}px, ${peak}px) rotate(${spin * .4}deg) scale(${size})`, offset: .35, easing: "cubic-bezier(.5, 0, .9, .6)" },
                { transform: `translate(${side}px, ${height * .65}px) rotate(${spin}deg) scale(${size})` },
            ], { duration: 1900 + Math.random() * 1300, delay: Math.random() * 350, fill: "both" }).finished.then(() => suit.remove(), () => suit.remove());
        }
    }

    private paintPiles(view: View, board: HTMLElement) {
        const { piles } = this.spots!;
        for (const [id, element] of this.piles) if (!piles.has(id)) { element.remove(); this.piles.delete(id); }
        for (const [id, box] of piles)
        {
            const pile = this.pile(id)!, name = pileName(view.preset, pile.def);
            let element = this.piles.get(id);
            if (!element)
            {
                element = document.createElement("button");
                element.append(document.createElement("span"));
                element.dataset.pile = id;
                board.prepend(element);
                this.piles.set(id, element);
            }
            const hand = this.def(pile).layout === "hand";
            element.className = `pile${hand ? " hand" : ""}${this.def(pile).goal ? " goal" : ""}${this.drawing(pile) || (this.taking(pile) && view.tried) ? " take" : ""}`;
            Object.assign(element.style, { translate: `${box.x}px ${box.y}px`, width: `${box.w}px`, height: `${box.h}px` });
            const label = !pile.owner && this.def(pile).layout !== "down" && (name || pile.count > 1) ? `${name} ${pile.count || ""}`.trim() : pile.owner ? name : "";
            element.firstElementChild!.textContent = label;
            element.setAttribute("aria-label", `${name || "Pile"}, ${pile.count} cards`);
        }
    }

    private paintCards(view: View, board: HTMLElement) {
        const { cards: spots } = this.spots!;
        const changed = new Map(view.piles.map(pile => [pile.id, pile.count - (this.counts.get(pile.id) ?? pile.count)]));
        this.counts = new Map(view.piles.map(pile => [pile.id, pile.count]));
        const less = view.piles.filter(pile => changed.get(pile.id)! < 0), more = view.piles.filter(pile => changed.get(pile.id)! > 0);

        const burnt = more.find(pile => pile.id === this.rules?.burnt);
        if (burnt) this.burn(burnt, changed.get(burnt.id)!, less, board);

        for (const [id, element] of this.cards)
        {
            if (spots.has(id)) continue;
            this.cards.delete(id);
            // only the top of a pile is shown: this one got covered, it's still there
            if (!less.some(pile => pile.id === element.dataset.pile))
            {
                element.style.zIndex = "0";
                setTimeout(() => element.remove(), 420);
                continue;
            }
            // off to someone's hand, or under a pile
            const to = more.find(pile => pile.owner && pile.owner !== view.me) ?? more[0];
            this.gone(element, to && this.place(to, board));
        }
        let moving = 0;
        const adds = this.more();
        for (const pile of view.piles) for (const card of pile.cards)
        {
            const spot = spots.get(card.id);
            if (!spot) continue;
            const own = pile.owner === view.me, hand = this.def(pile).layout === "hand";
            let element = this.cards.get(card.id);
            const fresh = !element;
            if (!element)
            {
                element = document.createElement("cd-card") as Card;
                element.dataset.card = card.id;
                board.append(element);
                this.cards.set(card.id, element);
                // comes from where a card went missing: the draw pile, or someone's hand
                const from = less.find(other => own ? !other.owner : other.owner && other.owner !== view.me) ?? less[0] ?? view.piles.find(other => !other.owner);
                const place = from && this.place(from, board);
                // under the one that was taken: it was there all along
                if (less.includes(pile)) Object.assign(element.style, { translate: `${spot.x}px ${spot.y}px`, rotate: `${spot.r.toFixed(2)}deg` });
                else if (place) Object.assign(element.style, { translate: `${place.x}px ${place.y}px`, scale: String(place.scale) });
                void element.offsetWidth;
            }
            element.show(card.face, (card.up && pile.id !== view.preset.rules?.burnt) || (own && !!card.face));
            const picked = this.picked.has(card.id);
            element.classList.toggle("picked", picked);
            element.toggleAttribute("tight", !!spot.tight);
            element.classList.toggle("mine", this.mine(pile));
            element.classList.toggle("dim", hand && !!this.rules && view.phase === "play" && !!card.face && !playable(view, card.face));
            element.setAttribute("role", "button");
            element.setAttribute("aria-label", nameOf(card) + (picked ? ", picked" : ""));
            element.tabIndex = this.mine(pile) ? 0 : -1;
            const dragging = !!this.drag?.on && this.drag.ids.includes(card.id);
            element.classList.toggle("drag", dragging);
            element.toggleAttribute("lifted", dragging || this.held.has(card.id));
            if (dragging || this.held.has(card.id)) continue;
            element.classList.remove("give");

            const chosen = picked && (view.phase === "setup" || !!this.rules);
            element.classList.toggle("more", adds.includes(card.id));
            const raise = chosen ? 18 : 0;
            const translate = `${spot.x}px ${spot.y - raise}px`;
            if (element.style.translate !== translate && (fresh || element.dataset.pile !== pile.id))
            {
                element.style.transitionDelay = `${stagger(moving++)}ms`;
                // over the others while it travels
                element.style.zIndex = String(3000 + spot.z);
                const land = element;
                setTimeout(() => { land.style.transitionDelay = ""; if (!land.classList.contains("drag")) land.style.zIndex = String(this.spots?.cards.get(card.id)?.z ?? spot.z); }, 260 + stagger(moving));
            }
            else if (!element.style.transitionDelay) element.style.zIndex = String(spot.z);
            element.dataset.pile = pile.id;
            Object.assign(element.style, { translate, rotate: `${spot.r.toFixed(2)}deg`, scale: "" });
        }
    }

    /** The pile goes away: first everyone gets to see what was played on it. */
    private burn(pile: PileView, count: number, less: PileView[], board: HTMLElement) {
        const box = this.spots!.piles.get(this.rules!.play);
        // someone who left: their cards go face down
        const cards = pile.cards.slice(-count).filter(card => card.up);
        if (!box || !cards.length) return;
        const from = less.find(other => other.owner && other.owner !== this._view!.me) ?? less.find(other => other.id === this.rules!.draw);
        cards.forEach((card, n) => {
            let element = this.cards.get(card.id);
            if (!element)
            {
                element = document.createElement("cd-card") as Card;
                element.dataset.card = card.id;
                board.append(element);
                const place = from && this.place(from, board);
                Object.assign(element.style, place ? { translate: `${place.x}px ${place.y}px`, scale: String(place.scale) } : { translate: `${box.x}px ${box.y}px` });
                void element.offsetWidth;
            }
            this.cards.delete(card.id);
            this.held.delete(card.id);
            element.classList.remove("drag", "picked", "more", "dim", "press");
            element.classList.add("burnt");
            element.toggleAttribute("lifted", false);
            element.show(card.face, true);
            element.tabIndex = -1;
            const left = (cards.length - 1 - n) * this.spots!.card * .16;
            Object.assign(element.style, { translate: `${box.x - left}px ${box.y}px`, rotate: "0deg", scale: "", transitionDelay: "", zIndex: String(3000 + n) });
            const burning = element;
            setTimeout(() => this.gone(burning), BURN_MS);
        });
    }

    /** Where a pile is on the board: someone else's is at their name. */
    private place(pile: PileView, board: HTMLElement) {
        const card = this.spots!.card;
        const box = this.spots!.piles.get(pile.id);
        if (box) return { x: box.x + (box.w - card) / 2, y: box.y, scale: 1 };
        const seat = this.shadowRoot!.querySelector(`[data-seat="${pile.owner}"]`)?.getBoundingClientRect(), area = board.getBoundingClientRect();
        return seat ? { x: seat.x + seat.width / 2 - area.x - card / 2, y: seat.y + seat.height / 2 - area.y - card * TALL / 2, scale: .3 } : undefined;
    }

    private gone(element: HTMLElement, to?: { x: number; y: number; scale: number }) {
        element.classList.add("gone");
        element.style.zIndex = "4000";
        if (to) Object.assign(element.style, { translate: `${to.x}px ${to.y}px`, scale: String(to.scale), rotate: "0deg" });
        setTimeout(() => element.remove(), 420);
    }

    private paintSeats(view: View) {
        // me first, then the others in the order they play
        const at = view.seats.findIndex(seat => seat.id === view.me);
        const seats = [...view.seats.slice(at), ...view.seats.slice(0, at)];
        this.$(".seats").replaceChildren(...seats.map(seat => {
            const me = seat.id === view.me;
            const piles = view.piles.filter(pile => pile.owner === seat.id);
            const hand = piles.find(pile => this.def(pile).layout === "hand");
            const front = piles.filter(pile => pile !== hand && pile.count).map(pile => {
                const up = pile.cards.filter(card => card.up);
                return up.length ? up.map(card => rankOf(card.face!)).join("") : "▮";
            });
            const button = document.createElement("button");
            button.className = `seat${view.turn === seat.id ? " turn" : ""}${seat.here ? "" : " away"}`;
            button.dataset.seat = seat.id;
            const state = !seat.here ? " (away)" : seat.out ? " ✓ out" : view.phase === "setup" && seat.ready ? " ✓" : "";
            const line = document.createElement("small");
            line.textContent = [hand ? `✋ ${hand.count}` : "", front.join(" ")].filter(Boolean).join(" • ");
            button.append((me ? "You" : seat.name) + state, line);
            if (!me) button.addEventListener("click", () => this.picked.size ? this.give(seat.id) : this.peek(seat.id));
            return button;
        }));
    }

    private paintBar(view: View) {
        const buttons: [string, () => void, boolean?][] = [];
        const { rules } = this, me = this.me;
        const picked = [...this.picked];
        if (view.phase === "over")
        {
            if (this.hosting) buttons.push(["Play again", () => this.act({ type: "deal" }), true], ["Change game", () => this.act({ type: "setup", preset: view.preset, decks: view.decks })]);
        }
        else if (me?.dealt)
        {
            const drawing = canDraw(view);
            if (drawing) buttons.push(["Draw", this.draw, true]);
            if (view.phase === "setup") buttons.push([me.ready ? "Not ready" : "Ready", () => this.act({ type: "ready", ready: !me.ready }), !me.ready && !drawing]);
            if (rules && view.phase === "setup" && picked.some(id => this.holder(id)?.def !== rules.hand)) buttons.push(["Pick up", () => this.send(pileId(rules.hand, view.me))]);
            if (rules && view.phase === "play")
            {
                const pile = this.pile(rules.play), draw = this.pile(rules.draw);
                const more = this.more();
                if (more.length) buttons.push([`Add ${more.map(id => this.rank(id)).join(" ")}`, () => { this.picked = new Set(more); this.send(rules.play); }, true]);
                else if (picked.length) buttons.push([picked.length > 1 ? `Play ${picked.length}` : "Play", () => this.send(rules.play), true]);
                if (canGuess(view)) buttons.push(["Guess", () => this.act({ type: "guess" })]);
                if (canTake(view)) buttons.push(["Take the pile", this.take, !!view.tried]);
                const mine = view.piles.filter(other => other.owner === view.me).flatMap(other => other.cards);
                if (this.myTurn && stuck(rules, mine, draw?.count ?? 0, pile?.count ?? 0)) buttons.push(["Pass", () => this.act({ type: "pass" }), true]);
            }
            if (!rules)
            {
                const top = picked.length === 1 ? this.holder(picked[0]) : undefined;
                if (top && top.cards[top.cards.length - 1]?.id === picked[0]) buttons.push(["Flip", () => this.act({ type: "flip", pile: top.id })]);
                const hand = view.preset.piles.find(def => def.layout === "hand");
                if (picked.length && hand && picked.some(id => this.holder(id)?.def !== hand.id)) buttons.push(["Take", () => this.send(pileId(hand.id, view.me))]);
                const stack = view.piles.find(pile => !pile.owner && pile.count > 1);
                if (stack && !picked.length && view.preset.players[1] > 1) buttons.push(["Shuffle", () => this.act({ type: "shuffle", pile: stack.id })]);
                if (this.myTurn) buttons.push(["Done", () => this.act({ type: "pass" }), true]);
            }
            const hand = this.hand;
            if (hand && this.arranged && this.order(hand).join() !== this.inOrder(hand).join()) buttons.push(["Sort", () => { this.arranged = null; this.paint(); }]);
        }
        this.$(".bar").replaceChildren(...buttons.map(([text, run, main]) => button(text, run, main ? "main" : "")));
    }

    private paintMenu() {
        const view = this._view;
        if (!view) return;
        const close = () => this.$<Dialog>(".menu-sheet").close();
        const item = (text: string, action: Action | (() => void)) => button(text, () => { close(); typeof action === "function" ? action() : this.act(action); });
        const items: HTMLElement[] = [];
        if (this.hosting)
        {
            items.push(item("Deal again", { type: "deal" }), item("Change game", { type: "setup", preset: view.preset, decks: view.decks }));
            if (view.preset.rules)
            {
                const label = document.createElement("label"), rules = document.createElement("pap-switch") as HTMLElement & { checked?: boolean };
                label.append("Watch the rules", rules);
                rules.checked = view.strict;
                rules.addEventListener("change", () => { if (!!rules.checked !== this._view?.strict) this.act({ type: "strict", on: !!rules.checked }); });
                items.push(label);
            }
        }
        if (!this.rules && !hasGoals(view.preset) && view.phase === "play" && this.me?.dealt) items.push(item("I won!", { type: "won" }));
        items.push(item(`Cards: ${DECKS.find(deck => deck.id === deckName())!.name}, change to ${nextDeck().name}`, () => setDeck(nextDeck().id)));
        items.push(item("Leave", () => this.dispatchEvent(new CustomEvent("leave"))));
        this.$(".actions").replaceChildren(...items);
        this.$(".notes").replaceChildren(...Object.entries(view.preset.notes ?? {}).flatMap(([card, text]) => {
            const dt = document.createElement("dt"), dd = document.createElement("dd");
            dt.textContent = card;
            dd.textContent = text;
            return [dt, dd];
        }));
    }

    // ------------------------------------------------------------------ someone else's cards

    /** Hands someone the cards I hold: to the same card in front of them, else to a place that's open. */
    private give(seat: string) {
        const view = this._view!, rank = this.rank([...this.picked][0]);
        const piles = view.piles.filter(pile => pile.owner === seat && this.def(pile).layout !== "hand");
        const up = (pile: PileView) => pile.cards.find(card => card.up)?.face;
        const to = this.rules
            ? piles.find(pile => up(pile) && rankOf(up(pile)!) === rank) ?? piles.find(pile => !up(pile))
            : piles.length === 1 ? piles[0] : undefined;
        if (to && !(this.rules && view.phase !== "setup")) return this.send(to.id);
        if (!this.rules) return this.peek(seat);
        this.picked.clear();
        const name = view.seats.find(other => other.id === seat)?.name;
        this.nope(view.phase === "setup" ? `${name} has no ${rank} face up` : "Only before the game starts");
    }

    private peek(seat: string) {
        this.peeking = seat;
        this.paintPeek();
        const dialog = this.$<Dialog>(".peek-sheet");
        dialog.showModal();
    }

    private paintPeek() {
        const view = this._view, seat = view?.seats.find(other => other.id === this.peeking);
        const dialog = this.$<Dialog>(".peek-sheet");
        if (!view || !seat) { this.peeking = null; return dialog.close(); }
        const done = () => { this.peeking = null; dialog.close(); };
        dialog.setAttribute("header", seat.name);
        this.$(".peek").replaceChildren(...view.piles.filter(pile => pile.owner === seat.id && this.def(pile).layout !== "hand").map(pile => {
            const element = button("", () => { if (this.picked.size) { this.send(pile.id); done(); } });
            element.setAttribute("aria-label", pile.cards.map(nameOf).join(", ") || "empty");
            element.append(...pile.cards.map(card => {
                const one = document.createElement("cd-card") as Card;
                one.show(card.face, card.up);
                return one;
            }));
            return element;
        }));
        const hosting: HTMLElement[] = [];
        if (this.picked.size) hosting.push(Object.assign(document.createElement("span"), { textContent: "Tap a pile to put your cards there" }));
        if (this.hosting)
        {
            if (view.phase === "play" && view.preset.turns && seat.dealt && !seat.out) hosting.push(button("Give the turn", () => { done(); this.act({ type: "turn", seat: seat.id }); }));
            if (!seat.here) hosting.push(button("Remove from the table", () => { done(); this.act({ type: "remove", seat: seat.id }); }));
        }
        this.$(".hosting").replaceChildren(...hosting);
    }

    // ------------------------------------------------------------------ hands on the cards

    /** Puts what's picked on a pile. */
    private send(to: string) {
        // in the order they lie, not the order they were tapped
        const order = this._view!.piles.flatMap(pile => pile.cards.map(card => card.id));
        const cards = [...this.picked].sort((a, b) => order.indexOf(a) - order.indexOf(b));
        this.picked.clear();
        if (!cards.length) return this.paint();
        const taking = this.holder(cards[0])?.id === this.rules?.play;
        // the pile only goes to me
        if (taking && this.pile(to)?.owner !== this._view!.me) return this.paint();
        for (const id of cards) this.held.add(id);
        clearTimeout(this.heldTimer);
        this.heldTimer = setTimeout(() => { this.held.clear(); this.paint(); }, HOLD_MS);
        buzz(8);
        this.act(taking ? { type: "pickup" } : { type: "move", cards, to });
        this.paint();
    }

    /** The cards that come along: with rules the whole group in front, in a column everything on top. */
    private along(id: string, pile: PileView): string[] {
        const at = pile.cards.findIndex(card => card.id === id), card = pile.cards[at];
        if (pile.id === this.rules?.draw) return pile.cards.slice(-1).map(other => other.id);
        if (this.def(pile).layout === "down" && card.up) return pile.cards.slice(at).map(other => other.id);
        if (this.rules && this.def(pile).layout !== "hand" && card.up)
        {
            const up = pile.cards.filter(other => other.up).map(other => other.id);
            // before the start one stays behind: an empty place is open to anyone
            const stays = this._view!.phase === "setup" ? up.find(other => other !== id) : undefined;
            return up.filter(other => other !== stays);
        }
        return [id];
    }

    private tapCard(id: string) {
        const pile = this.holder(id);
        if (!pile || !this._view) return;
        const def = this.def(pile), { rules } = this, view = this._view;
        const twice = this.tapped.id === id && performance.now() - this.tapped.at < DOUBLE_MS;
        this.tapped = { id, at: performance.now() };

        if (this.drawing(pile)) return this.draw();
        if (this.guessing(pile) || this.taking(pile)) return this.tapPile(pile.id);

        if (twice && rules && view.phase === "play" && this.mine(pile))
        {
            // like dragging: all of the same
            [...this.along(id, pile), ...this.same(id, pile)].forEach(other => this.picked.add(other));
            return this.send(rules.play);
        }
        // something in my fingers and this isn't more of it: put it here
        const elsewhere = this.picked.size && ![...this.picked].some(other => this.holder(other) === pile);
        if (elsewhere && !(rules && view.phase === "play" && pile.owner)) return this.tapPile(pile.id);
        if (def.tap || !this.mine(pile)) return this.tapPile(pile.id);

        const card = pile.cards.find(other => other.id === id)!;
        const top = pile.cards[pile.cards.length - 1] === card;
        if (!rules && !card.face && top && !pile.owner) return this.act({ type: "flip", pile: pile.id });

        // against the clock a tap plays the card: up, to the next column, or back down
        if (hasGoals(view.preset) && card.face)
        {
            if (twice || view.phase !== "play") return;
            const next = nextPlace(view, id, this.came.get(id));
            if (!next) return this.shake(id);
            this.picked = new Set(next.cards);
            return this.send(next.to);
        }

        const had = this.picked.has(id);
        // while arranging they're put back one by one
        const group = had && view.phase === "setup" ? [id] : this.along(id, pile);
        // with rules only the same rank goes together
        if (!had && rules && [...this.picked].some(other => this.rank(other) !== this.rank(id))) this.picked.clear();
        if (!had && !rules && def.layout === "down") this.picked.clear();
        for (const other of group) had ? this.picked.delete(other) : this.picked.add(other);
        this.paint();
    }

    /** Nowhere to go. */
    private shake(id: string) {
        buzz(20);
        this.cards.get(id)?.animate([0, -5, 5, -3, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 260 });
    }

    private rank(id: string) {
        const face = this.holder(id)?.cards.find(card => card.id === id)?.face;
        return face ? rankOf(face) : "";
    }

    private tapPile(id: string) {
        const pile = this.pile(id), view = this._view;
        if (!pile || !view) return;
        if (this.drawing(pile)) return this.draw();
        if (this.guessing(pile)) return this.nope("Drag it onto the pile to guess");
        if (this.taking(pile) && view.tried) return this.take();
        if (this.picked.size) return this.send(id);
        const tap = this.def(pile).tap;
        if (!tap || this.rules) return;
        const own = view.preset.piles.find(def => def.id === tap.to)?.owner === "player";
        const to = own ? pileId(tap.to, view.me) : tap.to;
        if (pile.count) this.act({ type: "move", from: id, to });
        else if (tap.back) this.act({ type: "back", from: to, to: id });
    }

    private handleDown = (event: PointerEvent) => {
        if (event.button || this.drag) return;
        const id = (event.target as HTMLElement).closest<HTMLElement>("cd-card")?.dataset.card;
        const pile = id ? this.holder(id) : undefined;
        if (!id || !pile || !this.mine(pile)) return;
        const all = this.same(id, pile), stays = this._view!.phase === "setup" && this.def(pile).layout !== "hand";
        // in front one stays behind before the start: an empty place is open to anyone
        const ids = this.picked.has(id) ? [...this.picked] : all.length > 1 && !stays ? all : this.along(id, pile);
        const drag: Drag = {
            ids, pointer: event.pointerId, x: event.clientX, y: event.clientY, dx: 0, dy: 0, on: false,
            lead: id, home: pile.id, lay: this.spots!.cards, all, single: ids.length < 2, left: false, at: new Map(),
        };
        this.drag = drag;
        for (const other of ids) this.cards.get(other)?.classList.add("press");
        if (all.length < 2) return;
        drag.timer = setTimeout(() => {
            if (this.drag !== drag || drag.on) return;
            this.$(".board").setPointerCapture(drag.pointer);
            this.one(drag);
            this.lift(drag);
            this.paint();
        }, ONE_MS);
    };

    /** The same cards of mine lying there, this one too. */
    private same(id: string, pile: PileView) {
        const view = this._view!, hand = this.def(pile).layout === "hand", rank = this.rank(id);
        if (!this.rules || pile.owner !== view.me || !rank || !(view.phase === "setup" || view.phase === "play")) return [];
        const all = pile.cards.filter(card => card.face && (hand || card.up) && rankOf(card.face) === rank).map(card => card.id);
        return all.includes(id) ? all : [];
    }

    /** Just the one under the finger, the others go back. */
    private one(drag: Drag) {
        drag.single = true;
        for (const id of drag.ids) if (id !== drag.lead) this.cards.get(id)?.classList.remove("press");
        this.carry(drag, [drag.lead]);
        this.picked.clear();
    }

    private carry(drag: Drag, ids: string[]) {
        drag.ids = ids;
        // the others lie differently now
        drag.rest = undefined;
        drag.order = undefined;
        buzz(12);
    }

    /** The card that shows at the finger, as they lay when I started. */
    private showing(drag: Drag, event: PointerEvent) {
        const board = this.$(".board").getBoundingClientRect(), card = this.spots!.card;
        const x = event.clientX - board.x, y = event.clientY - board.y;
        let best: string | undefined, top = -1;
        for (const { id } of this.pile(drag.home)?.cards ?? [])
        {
            const spot = drag.lay.get(id);
            if (!spot || spot.z < top) continue;
            // upright, seen from its middle
            const turn = -spot.r * Math.PI / 180, dx = x - spot.x - card / 2, dy = y - spot.y - card * TALL / 2;
            if (Math.abs(dx * Math.cos(turn) - dy * Math.sin(turn)) > card / 2 || Math.abs(dx * Math.sin(turn) + dy * Math.cos(turn)) > card * TALL / 2) continue;
            best = id;
            top = spot.z;
        }
        return best;
    }

    /** Over another of the same: it comes along after a moment. */
    private hover(drag: Drag, id: string | undefined) {
        const more = id && drag.all.includes(id) && !drag.ids.includes(id) ? id : undefined;
        if (more === drag.over) return;
        clearTimeout(drag.timer);
        drag.over = more;
        if (more) drag.timer = setTimeout(() => {
            if (this.drag !== drag) return;
            drag.over = undefined;
            this.carry(drag, [...drag.ids, more]);
            this.raise(drag);
            this.paint();
        }, MORE_MS);
    }

    private handleMove = (event: PointerEvent) => {
        const { drag, spots } = this;
        if (!drag || !spots || event.pointerId !== drag.pointer) return;
        drag.dx = event.clientX - drag.x;
        drag.dy = event.clientY - drag.y;
        if (!drag.on)
        {
            if (Math.hypot(drag.dx, drag.dy) < DRAG_FROM) return;
            clearTimeout(drag.timer);
            this.$(".board").setPointerCapture(event.pointerId);
            this.lift(drag);
            this.paint();
        }
        const over = this.under(event), seat = this.seatAt(event), hand = this.hand, home = over === drag.home && !seat;
        if (!home) drag.left = true;
        else if (drag.left && !drag.single && drag.all.length > 1)
        {
            this.one(drag);
            this.paint();
        }
        const at = home && drag.single && drag.all.length > 1 ? this.showing(drag, event) : undefined;
        this.hover(drag, at);
        if (hand && this.holder(drag.ids[0]) === hand)
        {
            // among the same cards nothing moves, so I can find them
            const among = home && drag.single && drag.all.length > 1 && (!at || drag.all.includes(at));
            const order = over !== hand.id || seat ? undefined : among ? (at ? undefined : drag.order) : this.between(drag, hand);
            if (order?.join() !== drag.order?.join())
            {
                drag.order = order;
                this.paint();
            }
        }
        for (const [id, element] of this.piles) element.classList.toggle("drop", !seat && id === over);
        for (const id of drag.ids) this.cards.get(id)?.classList.toggle("give", !!seat);
        for (const element of this.shadowRoot!.querySelectorAll<HTMLElement>(".seat")) element.classList.toggle("drop", element.dataset.seat === seat && seat !== this._view?.me);
    };

    private seatAt(event: PointerEvent) {
        return this.shadowRoot!.elementsFromPoint(event.clientX, event.clientY).map(element => (element as HTMLElement).closest<HTMLElement>(".seat")?.dataset.seat).find(Boolean);
    }

    /** Off the table: bigger, a deeper shadow, and they swing along with the finger. */
    private lift(drag: Drag) {
        drag.on = true;
        buzz(12);
        this.raise(drag);
        const down = this.def(this.holder(drag.lead)!).layout === "down", { lay, at } = drag, first = lay.get(drag.lead)!;
        const step = () => {
            if (this.drag !== drag) return;
            const { ids } = drag, mid = (ids.length - 1) / 2, under = ids.indexOf(drag.lead);
            ids.forEach((id, n) => {
                const card = this.cards.get(id), now = at.get(id);
                if (!card || !now) return;
                // several come together under the finger, a column stays a column
                const own = lay.get(id)!, x = (down ? own.x : first.x + (n - under) * SPREAD) + drag.dx, y = (down ? own.y : first.y) + drag.dy;
                const pull = FOLLOW * TRAIL ** Math.abs(n - under), vx = (x - now.x) * pull;
                now.x += vx;
                now.y += (y - now.y) * pull;
                const lean = Math.max(-LEAN_MOST, Math.min(LEAN_MOST, vx * .9)) + (down ? 0 : (n - mid) * 4);
                now.r += (lean - now.r) * .18;
                Object.assign(card.style, { translate: `${now.x}px ${now.y}px`, rotate: `${now.r}deg` });
            });
            this.frame = requestAnimationFrame(step);
        };
        cancelAnimationFrame(this.frame);
        this.frame = requestAnimationFrame(step);
    }

    /** These are in my fingers now. */
    private raise(drag: Drag) {
        drag.ids.forEach((id, n) => {
            const card = this.cards.get(id), spot = drag.lay.get(id);
            if (!card || !spot) return;
            if (!drag.at.has(id)) drag.at.set(id, { x: spot.x, y: spot.y, r: spot.r });
            card.classList.remove("press");
            card.classList.add("drag");
            card.toggleAttribute("lifted", true);
            card.style.zIndex = String(5000 + n);
        });
    }

    private settle() {
        cancelAnimationFrame(this.frame);
        for (const element of this.cards.values()) element.classList.remove("press");
        for (const element of this.shadowRoot!.querySelectorAll(".drop")) element.classList.remove("drop");
    }

    private handleUp = (event: PointerEvent) => {
        const { drag } = this;
        if (drag && event.pointerId !== drag.pointer) return;
        clearTimeout(drag?.timer);
        this.drag = null;
        this.settle();
        if (!drag?.on)
        {
            const target = event.target as HTMLElement;
            const card = target.closest<HTMLElement>("cd-card")?.dataset.card, pile = target.closest<HTMLElement>(".pile")?.dataset.pile;
            if (card) this.tapCard(card);
            else if (pile) this.tapPile(pile);
            return;
        }
        const seat = this.seatAt(event), over = this.under(event);
        if (seat || (over && this.holder(drag.ids[0])?.id !== over))
        {
            this.picked = new Set(drag.ids);
            if (seat) return seat === this._view?.me ? this.drop() : this.give(seat);
            return this.send(over!);
        }
        if (drag.order) this.arranged = drag.order;
        // held, or gathered: they stay picked
        else if (drag.all.length > 1 && drag.single && (drag.ids.length > 1 || !drag.left && Math.hypot(drag.dx, drag.dy) < DRAG_FROM)) this.picked = new Set(drag.ids);
        this.paint();
    };

    private drop() {
        this.picked.clear();
        this.paint();
    }

    private handleCancel = () => {
        clearTimeout(this.drag?.timer);
        this.drag = null;
        this.settle();
        this.paint();
    };

    private handleKey = (event: KeyboardEvent) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const target = event.target as HTMLElement;
        const card = target.closest<HTMLElement>("cd-card")?.dataset.card, pile = target.closest<HTMLElement>(".pile")?.dataset.pile;
        if (!card && !pile) return;
        event.preventDefault();
        if (card) this.tapCard(card);
        else this.tapPile(pile!);
    };

    /** The pile under the finger, or the nearest one within half a card. */
    private under(event: PointerEvent) {
        const { spots } = this;
        if (!spots) return null;
        const board = this.$(".board").getBoundingClientRect();
        const x = event.clientX - board.x, y = event.clientY - board.y;
        let best: string | null = null, nearest = spots.card * TALL / 3;
        for (const [id, box] of spots.piles)
        {
            const away = Math.hypot(Math.max(box.x - x, 0, x - box.x - box.w), Math.max(box.y - y, 0, y - box.y - box.h));
            if (away < nearest) { nearest = away; best = id; }
        }
        return best;
    }
}

/** A small tick in the hand, on phones that can. */
function buzz(pattern: number | number[]) {
    try { navigator.vibrate?.(pattern); }
    catch { /* not allowed before the first tap */ }
}

function button(text: string, run: () => void, className = "") {
    const element = document.createElement("button");
    element.textContent = text;
    element.className = className;
    element.addEventListener("click", run);
    return element;
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-table": Table;
    }
}
