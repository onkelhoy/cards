import { bind, CustomElement, html, property } from "@papit/web-component";
import "@papit/button";
import "@papit/input";
import "@cards/card";
import { DECKS, deckName, nextDeck, setDeck, type Card } from "@cards/card";
import "@cards/share";
import type { ScanEvent } from "@cards/share";

import sheet from "./style.css" with { type: "css" };

/** The first hand on the start screen, any other after that. */
const HAND = ["SA", "HK", "CQ", "DJ", "S10"];
const RANKS = ["A", "K", "Q", "J", "10", "9", "8", "7", "6", "5", "4", "3", "2"];
const FLIP_MS = 70, TURN_MS = 260;

/**
 * The first screen: create a game or join one, with its code or the camera.
 *
 * @element cd-home
 * @fires create @fires join `CustomEvent<string>` the code
 */
export class Home extends CustomElement {
    static sheet = sheet;

    @property({ type: String, rerender: true }) error: string = "";
    /** Four digits to read out when connecting failed. */
    @property({ type: String, rerender: true }) code: string = "";
    @property({ type: Boolean, rerender: true }) joining: boolean = false;

    private busy = false;
    private get fan() { return [...this.shadowRoot?.querySelectorAll<Card>("cd-card") ?? []]; }

    firstRender() {
        super.firstRender();
        this.fan.forEach((card, n) => {
            card.show(HAND[n], false);
            setTimeout(() => card.show(HAND[n], true), 350 + n * FLIP_MS * 1.5);
        });
    }

    /** Turns the hand over, and back up in the other deck with other cards. */
    @bind
    private async handleFan() {
        if (this.busy) return;
        this.busy = true;
        const { fan } = this, wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
        for (const card of fan) { card.show(undefined, false); await wait(FLIP_MS); }
        await wait(TURN_MS);
        setDeck(nextDeck().id);
        this.requestUpdate();
        const all = [..."SHCD"].flatMap(suit => RANKS.map(rank => suit + rank));
        for (const card of fan)
        {
            const [face] = all.splice(Math.floor(Math.random() * all.length), 1);
            card.show(face, true);
            await wait(FLIP_MS);
        }
        this.busy = false;
    }

    @bind
    private handleCreate() {
        this.dispatchEvent(new CustomEvent("create"));
    }

    @bind
    private handleJoining() {
        this.joining = !this.joining;
        this.error = this.code = "";
        if (this.joining) setTimeout(() => {
            const field = this.shadowRoot?.querySelector("pap-input")?.shadowRoot?.querySelector("input");
            field?.setAttribute("autocapitalize", "characters");
            field?.setAttribute("autocorrect", "off");
            field?.setAttribute("spellcheck", "false");
        }, 100);
    }

    @bind
    private handleJoin() {
        const code = this.shadowRoot?.querySelector<HTMLElement & { value: unknown }>("pap-input")?.value;
        this.dispatchEvent(new CustomEvent("join", { detail: String(code ?? "") }));
    }

    /** Capitals, on the phone's keyboard as well. */
    @bind
    private handleCode(event: Event) {
        const field = (event.currentTarget as HTMLElement).shadowRoot?.querySelector("input");
        if (!field || field.value === field.value.toUpperCase()) return;
        const at = field.selectionStart;
        field.value = field.value.toUpperCase();
        field.setSelectionRange(at, at);
    }

    @bind
    private handleKey(event: KeyboardEvent) {
        if (event.key === "Enter") this.handleJoin();
    }

    @bind
    private handleScan(event: CustomEvent<ScanEvent>) {
        event.stopPropagation();
        if (event.detail.code) this.dispatchEvent(new CustomEvent("join", { detail: event.detail.code }));
    }

    private start() {
        return html`
            <pap-button size="large" @click="${this.handleCreate}">Create game</pap-button>
            <pap-button size="large" @click="${this.handleJoining}">Join game</pap-button>
        `;
    }

    private join() {
        return html`
            <div class="code">
                <pap-input name="code" aria-label="Game code" placeholder="CODE" maxlength="4" autocomplete="off" @input="${this.handleCode}" @keydown="${this.handleKey}"></pap-input>
                <pap-button size="large" @click="${this.handleJoin}">Join</pap-button>
            </div>
            <cd-share @scan="${this.handleScan}"></cd-share>
            <pap-button variant="clear" class="back" @click="${this.handleJoining}">Back</pap-button>
        `;
    }

    render() {
        return html`
            <main>
                <button class="${this.joining ? "fan away" : "fan"}" aria-label="${`Change the cards, now ${DECKS.find(deck => deck.id === deckName())!.name}`}" @click="${this.handleFan}">
                    <cd-card style="--n: -2"></cd-card><cd-card style="--n: -1"></cd-card><cd-card style="--n: 0"></cd-card><cd-card style="--n: 1"></cd-card><cd-card style="--n: 2"></cd-card>
                    <span>${DECKS.find(deck => deck.id === deckName())!.name}, tap for other cards</span>
                </button>
                <h1>Cards</h1>
                ${this.error ? html`<p class="error" role="alert">${this.error}${this.code ? html` <b>Code ${this.code}</b>` : ""}</p>` : ""}
                ${this.joining ? this.join() : this.start()}
            </main>
            <footer>Created by <strong>Henry Pap</strong> <span class="suits" aria-hidden="true"><i>♠</i><i>♥</i><i>♣</i><i>♦</i></span></footer>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-home": Home;
    }
}
