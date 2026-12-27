import { CustomElement } from "@papit/web-component";

import { PIXEL } from "./skin";
import sheet from "./style.css" with { type: "css" };

const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const SUITS = ["C", "S", "D", "H"];

/**
 * One playing card. Size it with `--cd-card` (its width), dress it with `--cd-skin` (an image like
 * `assets/images/deck.png`: 13 x 5 cells).
 *
 * @element cd-card
 * @method show (face, up): the front stays as it was while an unknown card turns over
 */
export class Card extends CustomElement {
    static sheet = sheet;

    private front?: HTMLElement;
    private face = "";
    private up = false;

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
        const joker = face === "X";
        front.classList.toggle("joker", joker);
        front.textContent = joker ? "★" : "";
        if (!face || joker) return;
        const col = RANKS.indexOf(face.slice(1)), row = SUITS.indexOf(face[0]);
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
