import { bind, CustomElement, html, property } from "@papit/web-component";
import "@papit/button";
import "@papit/input";
import "@cards/share";
import type { ScanEvent } from "@cards/share";

import sheet from "./style.css" with { type: "css" };

/**
 * The first screen: create a game or join one, with its code or the camera.
 *
 * @element cd-home
 * @fires create @fires join `CustomEvent<string>` the code
 */
export class Home extends CustomElement {
    static sheet = sheet;

    @property({ type: String, rerender: true }) error: string = "";
    @property({ type: Boolean, rerender: true }) joining: boolean = false;

    @bind
    private handleCreate() {
        this.dispatchEvent(new CustomEvent("create"));
    }

    @bind
    private handleJoining() {
        this.joining = !this.joining;
        this.error = "";
    }

    @bind
    private handleJoin() {
        const code = this.shadowRoot?.querySelector<HTMLElement & { value: unknown }>("pap-input")?.value;
        this.dispatchEvent(new CustomEvent("join", { detail: String(code ?? "") }));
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
                <pap-input name="code" aria-label="Game code" placeholder="CODE" maxlength="8" autocomplete="off" @keydown="${this.handleKey}"></pap-input>
                <pap-button size="large" @click="${this.handleJoin}">Join</pap-button>
            </div>
            <cd-share @scan="${this.handleScan}"></cd-share>
            <pap-button variant="clear" class="back" @click="${this.handleJoining}">Back</pap-button>
        `;
    }

    render() {
        return html`
            <main>
                <h1>Cards</h1>
                ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ""}
                ${this.joining ? this.join() : this.start()}
            </main>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-home": Home;
    }
}
