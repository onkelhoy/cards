import { bind, CustomElement, html, property } from "@papit/web-component";
import "@papit/accordion";
import "@papit/button";
import "@papit/input";
import "@papit/switch";
import { act, cleanDraft, LIMITS, newDraft, newTable, RANKS, Refused, sit, toPreset, viewOf, type Draft, type PileDraft, type Rank } from "@cards/deck";
import "@cards/table";
import type { Table } from "@cards/table";

import sheet from "./style.css" with { type: "css" };

type Value = string | number | boolean;
const FLAGS = { wild: "Goes on anything", burn: "Removes the pile, go again", noExit: "Can't be your last card" } as const;

/**
 * Makes a game out of settings, with the table it gives above them.
 *
 * Every control carries the `data-key` of what it changes: `decks`, `front.up`, `pile.layout` (the pile
 * picked), `rank.wild` (the card picked).
 *
 * @element cd-editor
 * @method open (draft, mine): starts with this one
 * @fires save `CustomEvent<Draft>` @fires remove `CustomEvent<string>` its id @fires cancel
 */
export class Editor extends CustomElement {
    static sheet = sheet;

    @property({ type: Object, attribute: false, rerender: true }) private draft: Draft = newDraft();
    @property({ type: Boolean, attribute: false, rerender: true }) private mine: boolean = false;
    @property({ type: String, attribute: false, rerender: true }) private pile: string = "";
    @property({ type: String, attribute: false, rerender: true }) private rank: string = "2";
    @property({ type: String, attribute: false, rerender: true }) private problem: string = "";

    private opened = false;

    open(draft: Draft, mine: boolean) {
        this.opened = true;
        this.draft = cleanDraft(draft) ?? newDraft();
        this.mine = mine;
        this.pile = this.draft.piles[0]?.id ?? "";
        this.preview();
    }

    // ------------------------------------------------------------------ changing it

    private get current(): PileDraft | undefined {
        return this.draft.piles.find(pile => pile.id === this.pile);
    }

    private read(key: string): Value {
        const [head, tail] = key.split(".");
        const { draft } = this;
        if (head === "pile") return this.current?.[tail as keyof PileDraft] ?? "";
        if (head === "rank") return tail === "note" ? draft.notes[this.rank] ?? "" : draft.climb[tail as keyof typeof FLAGS].includes(this.rank as Rank);
        const value = (draft as unknown as Record<string, unknown>)[head];
        return (tail ? (value as Record<string, unknown>)[tail] : value) as Value;
    }

    private write(key: string, value: Value) {
        if (this.read(key) === value) return;
        const [head, tail] = key.split(".");
        const draft = structuredClone(this.draft);
        if (head === "pile") Object.assign(draft.piles.find(pile => pile.id === this.pile) ?? {}, { [tail]: value });
        else if (head === "rank" && tail === "note") draft.notes[this.rank] = String(value);
        else if (head === "rank")
        {
            const flag = tail as keyof typeof FLAGS, rank = this.rank as Rank;
            draft.climb[flag] = value ? [...draft.climb[flag], rank] : draft.climb[flag].filter(other => other !== rank);
        }
        else if (tail) Object.assign((draft as unknown as Record<string, object>)[head], { [tail]: value });
        else Object.assign(draft, { [head]: value });
        // only one pile can have all that's left
        if (key === "pile.down" && value === "rest") for (const other of draft.piles) if (other.id !== this.pile && other.down === "rest") other.down = 0;
        // something to start from
        if (key === "climb.on" && value && !draft.climb.hold && !draft.climb.row) Object.assign(draft.climb, { hold: Math.max(3, draft.hand), row: 4 });
        this.change(draft);
    }

    private change(draft: Draft) {
        this.draft = cleanDraft(draft) ?? this.draft;
        if (!this.current) this.pile = this.draft.piles[0]?.id ?? "";
        this.preview();
    }

    private key = (event: Event) => (event.currentTarget as HTMLElement).dataset;

    @bind private handleStep(event: Event) {
        const { key, by } = this.key(event);
        const now = this.read(key!);
        this.write(key!, Math.max(key === "hand" ? -1 : 0, (typeof now === "number" ? now : 0) + Number(by)));
    }
    @bind private handleChoice(event: Event) {
        const { key, value } = this.key(event);
        this.write(key!, value!);
    }
    @bind private handleRest() { this.write("pile.down", this.read("pile.down") === "rest" ? 0 : "rest"); }
    @bind private handleSwitch(event: Event) {
        const element = event.currentTarget as HTMLElement & { checked?: boolean };
        // the ones being filled in say so too
        if (!this.syncing) this.write(element.dataset.key!, !!element.checked);
    }
    @bind private handleText(event: Event) {
        const element = event.currentTarget as HTMLElement & { value: unknown };
        this.write(element.dataset.key!, String(element.value ?? ""));
    }
    @bind private handlePile(event: Event) { this.pile = this.key(event).value!; }
    @bind private handleRank(event: Event) { this.rank = this.key(event).value!; }

    @bind private handleAdd() {
        const draft = structuredClone(this.draft);
        let n = 1;
        while (draft.piles.some(pile => pile.id === `p${n}`)) n++;
        draft.piles.push({ id: `p${n}`, name: `Pile ${n}`, layout: "stack", down: 0, up: 0, row: this.current?.row ?? 0, lands: "up", tap: "", back: false, goal: false, role: "" });
        this.pile = `p${n}`;
        this.change(draft);
    }
    @bind private handleDrop() {
        this.change({ ...this.draft, piles: this.draft.piles.filter(pile => pile.id !== this.pile) });
    }
    /** Left and right in its row, or up and down a row. */
    @bind private handleMove(event: Event) {
        const { value } = this.key(event), piles = structuredClone(this.draft.piles);
        const at = piles.findIndex(pile => pile.id === this.pile), pile = piles[at];
        if (!pile) return;
        if (value === "up" || value === "down") pile.row += value === "up" ? -1 : 1;
        else
        {
            const row = piles.filter(other => other.row === pile.row), next = row[row.indexOf(pile) + (value === "left" ? -1 : 1)];
            if (!next) return;
            const to = piles.indexOf(next);
            [piles[at], piles[to]] = [piles[to], piles[at]];
        }
        this.change({ ...this.draft, piles });
    }

    private close(type: string, detail?: unknown) {
        this.opened = false;
        // no second table running behind the real one
        const table = this.shadowRoot?.querySelector<Table>("cd-table");
        if (table) table.view = null;
        this.dispatchEvent(new CustomEvent(type, { detail }));
    }
    @bind private handleSave() { this.close("save", this.draft); }
    @bind private handleCancel() { this.close("cancel"); }
    @bind private handleRemove() { this.close("remove", this.draft.id); }

    // ------------------------------------------------------------------ showing it

    /** The real table, dealt to me and one more. */
    private preview() {
        const table = this.shadowRoot?.querySelector<Table>("cd-table");
        if (!table) return;
        try
        {
            const preset = toPreset(this.draft);
            let state = newTable(preset);
            const me = sit(state, { key: "me", name: "You", peer: "me" }).id;
            if (this.draft.max > 1) sit(state, { key: "other", name: "Ada", peer: "other" });
            state = act(state, me, { type: "deal" }, { host: true });
            table.view = viewOf(state, me, me);
            this.problem = "";
        }
        catch (error)
        {
            this.problem = error instanceof Refused ? error.message : "This doesn't work yet";
        }
    }

    firstRender() {
        super.firstRender();
        if (this.opened) this.preview();
    }

    private syncing = false;
    update() {
        super.update();
        this.syncing = true;
        for (const element of this.shadowRoot?.querySelectorAll<HTMLElement & { checked?: boolean }>("pap-switch") ?? [])
        {
            const value = !!this.read(element.dataset.key!);
            if (!!element.checked !== value) element.checked = value;
        }
        // text only when it's about something else now, never under someone's typing
        for (const element of this.shadowRoot?.querySelectorAll<HTMLElement & { value: unknown }>("pap-input") ?? [])
        {
            const key = element.dataset.key!, about = `${this.draft.id} ${key.startsWith("pile") ? this.pile : key.startsWith("rank") ? this.rank : ""}`;
            if (element.dataset.about === about) continue;
            element.dataset.about = about;
            element.value = String(this.read(key));
        }
        this.syncing = false;
        return undefined;
    }

    private stepper(key: string, label: string, words?: string) {
        return html`
            <div class="line"><span>${label}</span>
                <span class="step">
                    <pap-button variant="outline" aria-label="${`${label}: fewer`}" data-key="${key}" data-by="-1" @click="${this.handleStep}">−</pap-button>
                    <output>${words ?? String(this.read(key))}</output>
                    <pap-button variant="outline" aria-label="${`${label}: more`}" data-key="${key}" data-by="1" @click="${this.handleStep}">+</pap-button>
                </span>
            </div>`;
    }

    private toggle(key: string, label: string) {
        return html`<label class="line"><span>${label}</span><pap-switch data-key="${key}" @change="${this.handleSwitch}"></pap-switch></label>`;
    }

    private words(key: string, label: string, max: number) {
        return html`<label class="line"><span>${label}</span><pap-input data-key="${key}" aria-label="${label}" maxlength="${max}" autocomplete="off" @input="${this.handleText}"></pap-input></label>`;
    }

    private choice(key: string, label: string, options: [string, string][]) {
        const now = String(this.read(key));
        return html`
            <div class="line"><span>${label}</span>
                <span class="chips" role="group" aria-label="${label}">
                    ${options.map(([value, name]) => html`<button class="${value === now ? "chip on" : "chip"}" aria-pressed="${value === now ? "true" : "false"}" data-key="${key}" data-value="${value}" @click="${this.handleChoice}">${name}</button>`)}
                </span>
            </div>`;
    }

    private pileSettings(pile: PileDraft) {
        const others = this.draft.piles.filter(other => other.id !== pile.id).map((other): [string, string] => [other.id, other.name || other.id]);
        const { draft } = this, fixed = pile.role === "draw";
        return html`
            <div class="box">
                ${this.words("pile.name", "Name", LIMITS.name)}
                <div class="line"><span>Place</span>
                    <span class="chips">
                        ${[["left", "←"], ["right", "→"], ["up", "↑"], ["down", "↓"]].map(([to, sign]) => html`<button class="chip" aria-label="${`Move ${to}`}" data-value="${to}" @click="${this.handleMove}">${sign}</button>`)}
                    </span>
                </div>
                ${this.choice("pile.layout", "Cards lie", [["stack", "In a stack"], ["fan", "Side by side"], ["down", "Downwards"]])}
                ${fixed ? "" : html`
                    <label class="line"><span>Gets all cards left</span><button class="${pile.down === "rest" ? "chip on" : "chip"}" aria-pressed="${pile.down === "rest" ? "true" : "false"}" @click="${this.handleRest}">${pile.down === "rest" ? "Yes" : "No"}</button></label>
                    ${pile.down === "rest" ? "" : this.stepper("pile.down", "Starts face down")}
                    ${this.stepper("pile.up", "Starts face up")}
                    ${this.choice("pile.lands", "New cards land", [["up", "Face up"], ["down", "Face down"], ["same", "As they were"]])}
                    ${draft.climb.on ? "" : this.toggle("pile.goal", "Ace to king in one suit")}
                    ${this.choice("pile.tap", "A tap moves the top card to", [["", "Nothing"], ["hand", "My hand"], ...others])}
                    ${pile.tap && pile.tap !== "hand" ? this.toggle("pile.back", "When empty, turn that pile back") : ""}
                `}
                ${pile.role ? "" : html`<pap-button variant="clear" @click="${this.handleDrop}">Remove this pile</pap-button>`}
            </div>`;
    }

    render() {
        const { draft } = this, pile = this.current, climb = draft.climb.on;
        const marked = (rank: Rank) => !!draft.notes[rank] || (climb && (["wild", "burn", "noExit"] as const).some(flag => draft.climb[flag].includes(rank)));
        return html`
            <main>
                <div class="preview" aria-hidden="true"><cd-table inert></cd-table></div>
                <section>
                    ${this.problem ? html`<p class="error" role="alert">${this.problem}</p>` : ""}
                    ${this.words("name", "Name", LIMITS.name)}
                    <pap-accordion>
                        <div role="region">
                            <pap-accordion-header>The game</pap-accordion-header>
                            <pap-accordion-panel>
                                ${this.words("about", "In a few words", LIMITS.note)}
                                ${this.stepper("decks", "Decks")}
                                ${climb ? "" : this.stepper("jokers", "Jokers in each deck")}
                                ${this.stepper("max", "Players at most")}
                                ${climb ? "" : this.toggle("turns", "Take turns")}
                                ${this.toggle("ready", "Arrange cards first, then ready")}
                            </pap-accordion-panel>
                        </div>
                        <div role="region">
                            <pap-accordion-header>Each player gets</pap-accordion-header>
                            <pap-accordion-panel>
                                ${this.stepper("hand", "Cards in hand", draft.hand < 0 ? "no hand" : undefined)}
                                ${this.stepper("front.piles", "Piles in front of them")}
                                ${draft.front.piles ? this.stepper("front.down", "Face down in each") : ""}
                                ${draft.front.piles ? this.stepper("front.up", "Face up in each") : ""}
                            </pap-accordion-panel>
                        </div>
                        <div role="region">
                            <pap-accordion-header>On the table</pap-accordion-header>
                            <pap-accordion-panel>
                                <div class="chips">
                                    ${draft.piles.map(other => html`<button class="${other.id === this.pile ? "chip on" : "chip"}" aria-pressed="${other.id === this.pile ? "true" : "false"}" data-value="${other.id}" @click="${this.handlePile}">${other.name || other.id}</button>`)}
                                    ${draft.piles.length < LIMITS.piles ? html`<button class="chip add" @click="${this.handleAdd}">+ Pile</button>` : ""}
                                </div>
                                ${pile ? this.pileSettings(pile) : ""}
                            </pap-accordion-panel>
                        </div>
                        <div role="region">
                            <pap-accordion-header>Rules and what cards mean</pap-accordion-header>
                            <pap-accordion-panel>
                                ${this.toggle("climb.on", "Same or higher, get rid of all cards")}
                                ${climb ? this.toggle("climb.aceLow", "Ace is the lowest") : ""}
                                ${climb ? this.stepper("climb.row", "Alike that clear the pile", draft.climb.row ? undefined : "off") : ""}
                                ${climb ? this.stepper("climb.hold", "Draw up to this many") : ""}
                                <div class="chips ranks">
                                    ${RANKS.map(rank => html`<button class="${`chip${rank === this.rank ? " on" : ""}${marked(rank) ? " marked" : ""}`}" aria-pressed="${rank === this.rank ? "true" : "false"}" data-value="${rank}" @click="${this.handleRank}">${rank}</button>`)}
                                </div>
                                <div class="box">
                                    ${(climb ? Object.keys(FLAGS) as (keyof typeof FLAGS)[] : []).map(flag => this.toggle(`rank.${flag}`, FLAGS[flag]))}
                                    ${this.words("rank.note", `What ${this.rank} means`, LIMITS.note)}
                                </div>
                            </pap-accordion-panel>
                        </div>
                    </pap-accordion>
                    <div class="end">
                        <pap-button size="large" @click="${this.handleSave}">Save and use</pap-button>
                        <pap-button size="large" variant="outline" @click="${this.handleCancel}">Cancel</pap-button>
                        ${this.mine ? html`<pap-button size="large" variant="clear" @click="${this.handleRemove}">Delete</pap-button>` : ""}
                    </div>
                </section>
            </main>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-editor": Editor;
    }
}
