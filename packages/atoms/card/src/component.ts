import { CustomElement } from "@papit/web-component";

import { deckName, onDeck, type DeckName } from "./decks";
import { folk } from "./folk";
import { bath } from "./bath";
import { PIXEL } from "./skin";
import sheet from "./style.css" with { type: "css" };

const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const DRAWN: Partial<Record<DeckName, (face: string) => string>> = { bath, folk };
const SUITS = ["C", "S", "D", "H"];

/**
 * One playing card. Size it with `--cd-card` (its width), dress it with `--cd-skin` (an image like
 * `assets/images/deck-wide.png`: 13 x 5 cells).
 *
 * @element cd-card
 * @attr tight: the next card covers most of it, its number moves to the corner that still shows
 * @method show (face, up): the front stays as it was while an unknown card turns over
 */
export class Card extends CustomElement {
    static sheet = sheet;

    private front?: HTMLElement;
    private face = "";
    private up = false;
    private unwatch: (() => void) | undefined;

    connectedCallback() {
        super.connectedCallback();
        this.unwatch = onDeck(() => this.paint());
        // moved elsewhere: the deck may have changed meanwhile
        this.paint();
    }

    disconnectedCallback() {
        super.disconnectedCallback?.();
        this.unwatch?.();
    }

    show(face: string | undefined, up: boolean) {
        if (face) this.face = face;
        this.up = up;
        this.paint();
    }

    firstRender() {
        super.firstRender();
        this.front = this.shadowRoot?.querySelector<HTMLElement>(".front") ?? undefined;
        this.paint();
    }

    private paint() {
        if (!this.front) return;
        this.toggleAttribute("up", this.up);
        const { front, face } = this;
        const draw = DRAWN[deckName()], drawn = !!draw, back = this.shadowRoot!.querySelector<HTMLElement>(".back")!;
        this.toggleAttribute("drawn", drawn);
        back.style.backgroundImage = draw ? draw("") : "";
        front.style.backgroundImage = draw && face ? draw(face) : "";
        const joker = face === "X" && !drawn;
        front.classList.toggle("joker", joker);
        front.textContent = joker ? "★" : "";
        if (!face || joker || drawn) return void (front.style.backgroundPosition = "");
        const col = RANKS.indexOf(face.slice(1)), row = SUITS.indexOf(face[0]);
        front.style.setProperty("--col", String(col));
        front.style.setProperty("--row", String(row));
        const index = document.createElement("i");
        index.className = "index";
        front.append(index);
        front.style.backgroundPosition = `${col / 12 * 100}% ${row / 4 * 100}%`;
    }

    render() {
        return `<div class="inner" style='--cd-skin: var(--cd-deck, url("${PIXEL}"))'><div class="side back"></div><div class="side front"></div></div>`;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-card": Card;
    }
}
