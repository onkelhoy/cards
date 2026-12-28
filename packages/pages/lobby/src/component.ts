import { bind, CustomElement, html, property } from "@papit/web-component";
import "@papit/button";
import "@papit/input";
import "@papit/radio";
import { PRESETS, type Action, type Preset, type View } from "@cards/deck";
import "@cards/share";

import sheet from "./style.css" with { type: "css" };

const MAX_DECKS = 4;

/**
 * Before the cards are dealt: the code to share, who's here, and which game. Whoever made the table
 * picks the game, and plays like everyone else.
 *
 * @element cd-lobby
 * @fires edit `CustomEvent<boolean>` make a new game, or with `true` change the one picked
 * @fires act `CustomEvent<Action>` @fires name `CustomEvent<string>` @fires leave
 */
export class Lobby extends CustomElement {
    static sheet = sheet;

    @property({ type: Object, attribute: false, rerender: true }) view: View | null = null;
    @property({ type: Object, attribute: false, rerender: true }) invite: { code: string; link: string } | null = null;
    /** My network may keep others out. */
    @property({ type: Boolean, rerender: true }) strict: boolean = false;
    /** Getting a code doesn't work: four digits to read out. */
    @property({ type: String, rerender: true }) trouble: string = "";
    /** Why there's no code yet. */
    @property({ type: String, rerender: true }) status: string = "";
    @property({ type: String, rerender: true }) error: string = "";
    /** My name, to start with. */
    @property({ type: String, rerender: true }) name: string = "";

    /** The games to pick from. */
    @property({ type: Object, attribute: false, rerender: true }) presets: Preset[] = PRESETS;

    private act(action: Action) {
        this.error = "";
        this.dispatchEvent(new CustomEvent("act", { detail: action }));
    }

    private setup(id: string, decks: number) {
        const preset = this.presets.find(other => other.id === id);
        if (preset) this.act({ type: "setup", preset, decks });
    }

    @bind
    private handlePreset(event: Event) {
        const radio = event.target as HTMLElement & { checked?: boolean };
        const id = radio.getAttribute("value") ?? "";
        if (radio.checked && this.view && id !== this.view.preset.id) this.setup(id, this.view.decks);
    }

    @bind private handleFewer() { if (this.view) this.setup(this.view.preset.id, Math.max(1, this.view.decks - 1)); }
    @bind private handleMore() { if (this.view) this.setup(this.view.preset.id, Math.min(MAX_DECKS, this.view.decks + 1)); }
    @bind private handleStart() { this.act({ type: "deal" }); }
    @bind private handleNew() { this.dispatchEvent(new CustomEvent("edit", { detail: false })); }
    @bind private handleEdit() { this.dispatchEvent(new CustomEvent("edit", { detail: true })); }
    @bind private handleLeave() { this.dispatchEvent(new CustomEvent("leave")); }

    @bind
    private handleName(event: Event) {
        const value = String((event.currentTarget as HTMLElement & { value: unknown }).value ?? "");
        if (value) this.dispatchEvent(new CustomEvent("name", { detail: value }));
    }

    update() {
        super.update();
        // the table says which game it is, a radio only asks for another
        const id = this.view?.preset.id;
        for (const radio of this.shadowRoot?.querySelectorAll<HTMLElement & { checked?: boolean }>("pap-radio") ?? [])
            if (radio.getAttribute("value") === id && !radio.checked) radio.checked = true;
        return undefined;
    }

    private games(view: View) {
        return html`
            <div class="games" role="radiogroup" aria-label="Game">
                ${this.presets.map(preset => html`
                    <pap-radio name="preset" value="${preset.id}" @change="${this.handlePreset}">
                        <span class="game"><strong>${preset.name}</strong><small>${preset.about ?? ""}</small></span>
                    </pap-radio>
                `)}
            </div>
            <div class="make">
                <pap-button variant="outline" @click="${this.handleNew}">Create new</pap-button>
                <pap-button variant="clear" @click="${this.handleEdit}">Change ${view.preset.name}</pap-button>
            </div>
            <div class="line">
                <span>Decks</span>
                <span class="decks">
                    <pap-button variant="outline" aria-label="Fewer decks" @click="${this.handleFewer}">−</pap-button>
                    <output>${view.decks}</output>
                    <pap-button variant="outline" aria-label="More decks" @click="${this.handleMore}">+</pap-button>
                </span>
            </div>
        `;
    }

    render() {
        const { view } = this;
        if (!view) return html`<main></main>`;
        const mine = view.me === view.host;
        const missing = view.preset.players[0] - view.seats.filter(seat => seat.here).length;
        const owner = view.seats.find(seat => seat.id === view.host)?.name ?? "";
        return html`
            <main>
                <section class="invite">
                    ${this.invite
                ? html`<cd-share no-scan link="${this.invite.link}" code="${this.invite.code}"></cd-share>`
                : html`<p class="pending" role="status">${this.status || "Getting a code…"}${this.trouble ? html` <b>Code ${this.trouble}</b>` : ""}</p>`}
                    ${this.invite && this.strict ? html`<p class="strict" role="status">Your network is strict: friends may only get in on the same Wi-Fi, or your hotspot. A VPN can cause this too.</p>` : ""}
                </section>
                <section>
                    <h2>Players</h2>
                    <ul>${view.seats.map(seat => html`<li>${seat.id === view.me ? `${seat.name} (you)` : seat.name}</li>`)}</ul>
                    <label class="line">Your name <pap-input name="name" aria-label="Your name" placeholder="Enter your name" maxlength="16" autocomplete="nickname" defaultvalue="${this.name}" @input="${this.handleName}"></pap-input></label>
                    <h2>Game</h2>
                    ${mine ? this.games(view) : html`<p><strong>${view.preset.name}</strong>, ${view.decks > 1 ? `${view.decks} decks` : "1 deck"}</p>`}
                    ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ""}
                    ${mine
                ? html`<pap-button class="start" size="large" @click="${this.handleStart}">${missing > 0 ? `Start (needs ${missing} more)` : "Start"}</pap-button>`
                : html`<p role="status">Waiting for ${owner} to start</p>`}
                    <pap-button variant="clear" @click="${this.handleLeave}">Leave</pap-button>
                </section>
            </main>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-lobby": Lobby;
    }
}
