import { bind, CustomElement, html, property } from "@papit/web-component";
import "@papit/button";
import { PRESETS } from "@cards/deck";
import "@cards/share";
import type { ScanEvent } from "@cards/share";

import sheet from "./style.css" with { type: "css" };

export type StartEvent = { how: "host" | "alone"; preset: string; decks: number };

/**
 * The first screen: who I am, which game, host it or play alone, or join someone's.
 *
 * @element cd-home
 * @fires name `CustomEvent<string>` @fires start `CustomEvent<StartEvent>` @fires join `CustomEvent<string>` the code
 */
export class Home extends CustomElement {
    static sheet = sheet;

    @property({ type: String, rerender: true }) name: string = "";
    @property({ type: String, rerender: true }) error: string = "";
    private preset = PRESETS[0].id;

    @bind
    private handleName(event: Event) {
        this.fire("name", (event.target as HTMLInputElement).value);
    }

    @bind
    private handlePreset(event: Event) {
        this.preset = (event.target as HTMLInputElement).value;
        const max = PRESETS.find(preset => preset.id === this.preset)?.players[1];
        this.shadowRoot?.querySelector(".host")?.toggleAttribute("hidden", max === 1);
    }

    private start(how: StartEvent["how"]) {
        const decks = Number(this.shadowRoot?.querySelector<HTMLSelectElement>("select")?.value) || 1;
        this.fire("start", { how, preset: this.preset, decks });
    }

    @bind private handleHost() { this.start("host"); }
    @bind private handleAlone() { this.start("alone"); }

    @bind
    private handleJoin(event: Event) {
        event.preventDefault();
        const code = this.shadowRoot?.querySelector<HTMLInputElement>("[name='code']")?.value ?? "";
        this.fire("join", code);
    }

    @bind
    private handleScan(event: CustomEvent<ScanEvent>) {
        event.stopPropagation();
        if (event.detail.code) this.fire("join", event.detail.code);
    }

    private fire(type: string, detail: unknown) {
        this.dispatchEvent(new CustomEvent(type, { detail }));
    }

    render() {
        return html`
            <main>
                <h1>Cards</h1>
                ${this.error ? html`<p class="error" role="alert">${this.error}</p>` : ""}
                <label class="line">Your name <input name="name" maxlength="16" autocomplete="nickname" value="${this.name}" @input="${this.handleName}" /></label>

                <section>
                    <h2>Join a game</h2>
                    <form class="row" @submit="${this.handleJoin}">
                        <input name="code" aria-label="Game code" placeholder="CODE" maxlength="8" autocomplete="off" autocapitalize="characters" spellcheck="false" />
                        <pap-button @click="${this.handleJoin}">Join</pap-button>
                        <cd-share @scan="${this.handleScan}"></cd-share>
                    </form>
                </section>

                <fieldset>
                    <legend>Start a game</legend>
                    ${PRESETS.map((preset, i) => html`
                        <label class="preset">
                            <input type="radio" name="preset" value="${preset.id}" ${i === 0 ? "checked" : ""} @change="${this.handlePreset}" />
                            <strong>${preset.name}</strong>
                            <small>${preset.about ?? ""}</small>
                        </label>
                    `)}
                    <label class="line">Decks
                        <select name="decks"><option value="1">1</option><option value="2">2</option><option value="3">3</option><option value="4">4</option></select>
                    </label>
                </fieldset>
                <div class="row">
                    <pap-button class="host" @click="${this.handleHost}">Host with friends</pap-button>
                    <pap-button @click="${this.handleAlone}">Play alone</pap-button>
                </div>
            </main>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-home": Home;
    }
}
