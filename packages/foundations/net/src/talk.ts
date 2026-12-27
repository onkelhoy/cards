import type { Game } from "@papit/game-network";

export type ChatLine = { name: string; text: string; mine: boolean };
export type Talking = { mic: boolean; sound: boolean; talking: string[]; chat: ChatLine[] };

/** The stream in the table's media plan. Nothing is captured or sent until someone turns their microphone on. */
const STREAM = "talk";
export const MEDIA = { streams: { [STREAM]: { kind: "audio" as const } } };
const KEEP = 60, LONGEST = 300;

/**
 * Voice and chat between the players, straight from each to each, not through the host. Microphone and
 * sound start off: friends are often in a phone call already. Chat isn't kept anywhere.
 */
export class Talk {
    mic = false;
    sound = false;
    private chat: ChatLine[] = [];
    private game: Game | null = null;
    private players = new Map<string, HTMLAudioElement>();
    private unhook: (() => void) | undefined;

    constructor(private changed: (now: Talking) => void, private nope: (why: string) => void) { }

    attach(game: Game) {
        this.game = game;
        game.onMessage("chat", (data, from) => {
            const text = clean((data as { text?: unknown })?.text), name = game.player(from)?.profile.name;
            if (text && this.game === game) this.add({ name: String(name ?? "Player").slice(0, 16), text, mine: false });
        });
        game.on("join", () => this.refresh());
        game.on("leave", () => this.refresh());
        game.on("reconnected", () => {
            // another network under the same game, the microphone was on the old one
            this.hook();
            if (this.mic) void this.setMic(true);
        });
        this.hook();
    }

    /** Leaving the table lets go of the microphone. */
    close() {
        this.unhook?.();
        this.unhook = undefined;
        if (this.mic) this.game?.network?.media.stop(STREAM);
        this.game = null;
        this.mic = this.sound = false;
        this.chat = [];
        this.refresh();
    }

    say(raw: string) {
        const text = clean(raw);
        if (!text || !this.game || this.game.closed) return;
        this.game.broadcast("chat", { text });
        this.add({ name: "", text, mine: true });
    }

    setSound(on: boolean) {
        this.sound = on;
        this.refresh();
    }

    async setMic(on: boolean) {
        const media = this.game?.network?.media;
        if (!on)
        {
            this.mic = false;
            media?.stop(STREAM);
            return this.refresh();
        }
        if (!media) return this.nope("Nobody to talk to yet");
        try
        {
            await media.start(STREAM, { audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
            // left, or on another network by now
            if (this.game?.network?.media !== media) return media.stop(STREAM);
            // whoever talks wants to hear the answer
            if (!this.mic) this.sound = true;
            this.mic = true;
        }
        catch (error)
        {
            this.mic = false;
            const { name } = error as Error;
            this.nope(name === "NotAllowedError" ? "The microphone isn't allowed for this page" : name === "NotFoundError" ? "No microphone found" : "The microphone didn't start");
        }
        this.refresh();
    }

    private add(line: ChatLine) {
        this.chat = [...this.chat, line].slice(-KEEP);
        this.refresh();
    }

    private hook() {
        this.unhook?.();
        const media = this.game?.network?.media;
        if (!media) return;
        const refresh = () => this.refresh();
        // the browser can end it too
        const ended = () => {
            if (this.mic && !media.streams().has(STREAM)) this.mic = false;
            this.refresh();
        };
        media.addEventListener("stream", refresh);
        media.addEventListener("stream-ended", refresh);
        media.addEventListener("capture-ended", ended);
        this.unhook = () => {
            media.removeEventListener("stream", refresh);
            media.removeEventListener("stream-ended", refresh);
            media.removeEventListener("capture-ended", ended);
        };
        this.refresh();
    }

    private refresh() {
        const { game } = this, media = game?.network?.media;
        const streams = new Map<string, MediaStream>();
        for (const player of game?.players ?? [])
        {
            const stream = player.id === game!.me ? undefined : media?.streams(player.id).get(STREAM);
            if (stream) streams.set(player.id, stream);
        }
        for (const [id, audio] of this.players)
        {
            if (this.sound && streams.get(id) === audio.srcObject) continue;
            audio.pause();
            audio.srcObject = null;
            this.players.delete(id);
        }
        if (this.sound) for (const [id, stream] of streams)
        {
            if (this.players.has(id)) continue;
            const audio = new Audio();
            audio.srcObject = stream;
            audio.play().catch(() => {
                if (!this.sound || this.players.get(id) !== audio) return;
                this.sound = false;
                this.nope("Tap the sound button to hear the others");
                this.refresh();
            });
            this.players.set(id, audio);
        }
        this.changed({ mic: this.mic, sound: this.sound, talking: [...streams.keys()].map(id => String(game!.player(id)?.profile.name ?? "Player").slice(0, 16)), chat: this.chat });
    }
}

const clean = (text: unknown) => typeof text === "string" ? text.replace(/\s+/g, " ").trim().slice(0, LONGEST) : "";
