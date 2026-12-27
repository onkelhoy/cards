import { bind, CustomElement, html, property } from "@papit/web-component";
import "@papit/button";
import "@papit/dialog";
import "@papit/input";

import sheet from "./style.css" with { type: "css" };

type Dialog = HTMLElement & { showModal(): void; close(): void };
export type Line = { name: string; text: string; mine: boolean };

/** A message shows this long when the chat is closed. */
const TOAST_MS = 5000;

const icon = (path: string) => `<svg viewBox="0 0 24 24" aria-hidden="true">${path}<path class="off" d="M4 3l16 18"/></svg>`;
const MIC = icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/>');
const SOUND = icon('<path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.500z"/><path d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.500a7.800 7.800 0 0 1 0 11"/>');
const CHAT = icon('<path d="M4 5h16v11h-9l-4.500 4v-4H4z"/>');

/**
 * Talking at the table: microphone, sound and chat.
 *
 * @element cd-talk
 * @fires mic `CustomEvent<boolean>` @fires sound `CustomEvent<boolean>` @fires say `CustomEvent<string>`
 */
export class Talk extends CustomElement {
    static sheet = sheet;

    @property({ type: Boolean, attribute: false, rerender: true }) mic: boolean = false;
    @property({ type: Boolean, attribute: false, rerender: true }) sound: boolean = false;
    /** Who has their microphone on. */
    @property({ type: Object, attribute: false, rerender: true }) talking: string[] = [];
    @property({ type: Object, attribute: false, rerender: true }) private lines: Line[] = [];
    @property({ type: Number, attribute: false, rerender: true }) private unread: number = 0;
    @property({ type: String, attribute: false, rerender: true }) private toast: string = "";

    /** Says who started talking, for a moment. */
    @property({ type: String, attribute: false, rerender: true }) private hint: string = "";

    private open = false;
    private heard = "";
    private hintTimer: ReturnType<typeof setTimeout> | undefined;
    private timer: ReturnType<typeof setTimeout> | undefined;

    set chat(lines: Line[]) {
        const last = lines[lines.length - 1], more = lines.length > this.lines.length || (lines.length > 0 && last !== this.lines[this.lines.length - 1]);
        this.lines = [...lines];
        if (!lines.length) { this.unread = 0; this.toast = ""; }
        if (!more || !last || last.mine || this.open) return;
        this.unread++;
        this.toast = `${last.name}: ${last.text}`;
        clearTimeout(this.timer);
        this.timer = setTimeout(() => { this.toast = ""; }, TOAST_MS);
    }

    private get dialog() { return this.shadowRoot!.querySelector<Dialog>("pap-dialog")!; }
    private get input() { return this.shadowRoot!.querySelector<HTMLElement & { value: unknown }>("pap-input")!; }

    @bind private handleMic() { this.dispatchEvent(new CustomEvent("mic", { detail: !this.mic })); }
    @bind private handleSound() { this.dispatchEvent(new CustomEvent("sound", { detail: !this.sound })); }
    @bind private handleChat() {
        this.open = true;
        this.unread = 0;
        this.toast = "";
        this.dialog.showModal();
        (this.input.shadowRoot?.querySelector("input") ?? this.input).focus();
    }
    @bind private handleClosed() { this.open = false; }
    @bind private handleSend() {
        const text = String(this.input.value ?? "").trim();
        if (!text) return;
        this.input.value = "";
        this.dispatchEvent(new CustomEvent("say", { detail: text }));
    }
    @bind private handleKey(event: KeyboardEvent) {
        if (event.key === "Enter" && !event.isComposing) this.handleSend();
    }

    disconnectedCallback() {
        super.disconnectedCallback?.();
        clearTimeout(this.timer);
        clearTimeout(this.hintTimer);
    }

    private announce() {
        const names = this.talking.join(", ");
        if (names === this.heard) return;
        this.heard = names;
        clearTimeout(this.hintTimer);
        this.hint = names ? `${names} ${this.talking.length > 1 ? "are" : "is"} talking${this.sound ? "" : ". Turn on the sound to hear"}` : "";
        this.hintTimer = setTimeout(() => { this.hint = ""; }, TOAST_MS);
    }

    update() {
        super.update();
        this.announce();
        for (const [name, on] of [["mic", this.mic], ["sound", this.sound]] as const)
        {
            const button = this.shadowRoot?.querySelector(`.${name}`);
            button?.setAttribute("aria-pressed", String(on));
        }
        const list = this.shadowRoot?.querySelector("ol");
        if (list) list.scrollTop = list.scrollHeight;
        return undefined;
    }

    firstRender() {
        super.firstRender();
        // drawn once: they never change
        for (const [name, drawing] of [["mic", MIC], ["sound", SOUND], ["chat", CHAT]]) this.shadowRoot!.querySelector(`[data-icon="${name}"]`)!.innerHTML = drawing;
    }

    render() {
        const { talking, hint } = this;
        return html`
            <button class="mic" aria-label="Microphone" aria-pressed="false" @click="${this.handleMic}"><i data-icon="mic"></i></button>
            <button class="${talking.length && !this.sound ? "sound call" : "sound"}" aria-label="Sound" aria-pressed="false" @click="${this.handleSound}"><i data-icon="sound"></i></button>
            <button class="chat" aria-label="${this.unread ? `Chat, ${this.unread} new` : "Chat"}" @click="${this.handleChat}"><i data-icon="chat"></i><b class="${this.unread ? "count" : "count none"}">${String(this.unread)}</b></button>
            <div class="toasts" role="status">
                <p class="${this.toast ? "toast" : "toast none"}">${this.toast}</p>
                <p class="${hint ? "toast quiet" : "toast none"}">${hint}</p>
            </div>
            <pap-dialog header="Chat" close-outside-click @close="${this.handleClosed}">
                <div class="chatting">
                    <ol>${this.lines.map(line => html`<li class="${line.mine ? "mine" : ""}"><b>${line.mine ? "You" : line.name}</b> <span>${line.text}</span></li>`)}</ol>
                    <div class="write">
                        <pap-input aria-label="Message" maxlength="300" autocomplete="off" @keydown="${this.handleKey}"></pap-input>
                        <pap-button @click="${this.handleSend}">Send</pap-button>
                    </div>
                </div>
            </pap-dialog>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        "cd-talk": Talk;
    }
}
