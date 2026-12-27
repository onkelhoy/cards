import { act, maybeStart, newTable, Refused, sit, viewOf, type Action, type Preset, type State, type View } from "@cards/deck";
import { GameError, GameNetwork, withoutInvite, type EndReason, type Game, type LobbyStatus, type Trying } from "@papit/game-network";

import { cleanCode, inviteLink, longCode, newCode, parseInvite, shortCode } from "./code";
import { APP, signalUrl, TIMING, VERSION } from "./config";
import { loadSeat, loadTable, myKey, saveSeat, saveTable } from "./store";
import { MEDIA, Talk, type Talking } from "./talk";

export type SessionEvents = {
    /** What I see of the table changed. */
    view: View;
    /** Something I tried can't be done. */
    nope: string;
    /** The lobby, or a game being found again. */
    status: LobbyStatus | "reconnecting";
    /** Microphone, sound, who talks, and the chat. */
    talk: Talking;
    /** I'm away from the table, `null` when I left myself. */
    end: EndReason | null;
};
type Handler<T> = (detail: T) => void;

/** A guest asks for its seat again until it sees the table. */
const SIT_EVERY = 1500;
/** An owner coming back waits this long for the stand-in's newer table. */
const BACKUP_WAIT = 2500;
/** A guest hears "no game with that code" after this: the host may be sending the link from another app. */
const UNKNOWN_FOR = 30_000;

/**
 * One player's end of a table. The host holds the `State` and does everyone's actions in the order they
 * arrive, each player gets only their `View`. The next in line keeps a copy, so the table survives the host:
 *
 * - guest → host: `sit { key, name }`, `act Action`
 * - host → guest: `view View`, `nope text`
 * - host → the next in line, and a stand-in → the returning owner: `backup State`
 *
 * The host is a player like the others, its machine just keeps the table.
 */
export class Session {
    view: View | null = null;
    game: Game | null = null;

    readonly talk = new Talk(now => this.emit("talk", now), why => this.emit("nope", why));

    private network: GameNetwork | null = null;
    private state: State | null = null;
    /** A copy for when the host drops. */
    private backup: State | null = null;
    private hosting = false;
    /** Back as the host, but the stand-in's table hasn't come yet. */
    private catchingUp = false;
    private readonly key = myKey();
    private asking: ReturnType<typeof setInterval> | undefined;
    private handlers = new Map<keyof SessionEvents, Set<Handler<any>>>();

    constructor(private name: string) { }

    on<K extends keyof SessionEvents>(event: K, handler: Handler<SessionEvents[K]>) {
        let set = this.handlers.get(event);
        if (!set) this.handlers.set(event, set = new Set());
        set.add(handler);
        return () => { set!.delete(handler); };
    }

    private emit<K extends keyof SessionEvents>(event: K, detail: SessionEvents[K]) {
        for (const handler of this.handlers.get(event) ?? []) handler(detail);
    }

    get code() { return this.game ? shortCode(this.game.code) : null; }
    get link() { return this.code && inviteLink(this.code, withoutInvite(location.href)); }

    // ------------------------------------------------------------------ getting to a table

    /** The code of the invite link this page was opened with. */
    static invited() { return parseInvite() || null; }

    /** Is there a table to go back to after a reload? */
    static get left() {
        return !!loadTable() || !!loadSeat();
    }

    /** A new table, mine right away: the code for others follows once there's a connection. */
    create(preset: Preset) {
        this.hold(newTable(preset));
        void this.open();
    }

    /** Lets others in. Keeps trying, the table works without. */
    private async open() {
        const network = this.net(), { timing } = network.config;
        while (this.network === network && this.hosting && !this.game)
        {
            try
            {
                // a code nobody has is right this time, no need to look any longer
                timing.unknownFor = 0;
                const game = await network.createGame({ code: longCode(newCode()), name: `${this.name}'s table`, ownership: "shared", max: 8, media: MEDIA });
                timing.unknownFor = UNKNOWN_FOR;
                if (this.network !== network) return;
                // someone else's table has this code: another one
                if (!game.isHost)
                {
                    game.leave();
                    continue;
                }
                this.enter(game);
                if (this.state) this.hold(this.state);
            }
            catch (error)
            {
                console.warn("cards: couldn't open the table to others, trying again", error);
                await new Promise(resolve => setTimeout(resolve, 5000));
            }
        }
    }

    async join(code: string) {
        const clean = cleanCode(code);
        if (!clean) throw new GameError("not-found");
        this.enter(await this.net().joinGame(longCode(clean), { onTrying: this.trying }));
    }

    /** Back to the table of before a reload. False when it's gone. */
    async resume() {
        const saved = loadTable();
        if (saved && !saved.code)
        {
            this.hold(saved.state);
            void this.open();
            return true;
        }
        const game = await this.net().resume();
        if (!game) return false;
        this.enter(game);
        if (game.isHost)
        {
            const kept = saved?.code === this.code ? saved.state : null;
            // someone held it meanwhile: theirs is newer, give it a moment to arrive
            if (game.players.length > 1)
            {
                this.catchingUp = true;
                setTimeout(() => this.catchUp(kept), BACKUP_WAIT);
            }
            else if (kept) this.hold(kept);
            else { this.leave(); return false; }
        }
        return true;
    }

    /** Stops a join or resume that's still trying. */
    cancel() { this.leave(); }

    leave() {
        this.talk.close();
        clearInterval(this.asking);
        saveTable(null);
        saveSeat(null);
        const { network } = this;
        this.network = this.game = this.state = this.backup = this.view = null;
        this.hosting = false;
        // `close` leaves the game, whose `end` is ours then
        network?.close();
        this.emit("end", null);
    }

    // ------------------------------------------------------------------ playing

    rename(name: string) {
        this.name = cleanName(name);
        this.network?.setProfile({ name: this.name });
        if (this.hosting && this.state) this.hold(this.state);
        else if (this.game && !this.game.closed) this.game.send(this.game.host, "sit", { key: this.key, name: this.name });
    }

    act(action: Action) {
        if (this.hosting) return void this.apply(this.seatOf(this.key), action, true);
        if (this.game && !this.game.closed) this.game.send(this.game.host, "act", action);
    }

    // ------------------------------------------------------------------ inside

    private trying = (_: Trying) => this.emit("status", "reconnecting");

    private net() {
        if (this.network) return this.network;
        const network = new GameNetwork({ signal: signalUrl(), app: APP, version: VERSION, profile: { name: this.name }, timing: TIMING });
        network.addEventListener("status", event => this.emit("status", (event as CustomEvent).detail));
        network.addEventListener("trying", event => this.trying((event as CustomEvent).detail));
        return this.network = network;
    }

    private enter(game: Game) {
        this.game = game;
        saveSeat(this.code);
        this.emit("status", "ready");
        this.talk.attach(game);

        game.onMessage("sit", (data, from) => {
            if (!this.hosting || !this.state || typeof data?.key !== "string") return;
            sit(this.state, { key: data.key.slice(0, 64), name: cleanName(data.name), peer: from });
            this.changed();
        });
        game.onMessage("act", (data, from) => {
            if (!this.hosting || !data || typeof data !== "object") return;
            const seat = this.state?.seats.find(other => other.peer === from);
            if (seat) this.apply(seat.id, data as Action, false, from);
        });
        game.onMessage("view", (view: View, from) => {
            if (this.hosting || from !== game.host) return;
            clearInterval(this.asking);
            this.see(view);
        });
        game.onMessage("nope", (text, from) => { if (from === game.host) this.emit("nope", String(text)); });
        game.onMessage("backup", (state: State) => {
            if (this.hosting) return;
            this.backup = state;
            if (this.catchingUp) this.catchUp(null);
        });

        game.on("leave", ({ player, reason }) => {
            if (!this.hosting || !this.state) return;
            const seat = this.state.seats.find(other => other.peer === player.id);
            if (!seat) return;
            seat.here = false;
            if (reason !== "dropped" && this.state.phase === "wait") this.state.seats = this.state.seats.filter(other => other !== seat);
            maybeStart(this.state);
            this.changed();
        });
        game.on("host", ({ id }) => {
            if (id === game.me) return this.stepIn();
            if (this.hosting)
            {
                // the owner is back: it gets the table as it is now
                game.send(id, "backup", this.state);
                this.backup = this.state;
                this.state = null;
                this.hosting = false;
                saveTable(null);
            }
            this.ask();
        });
        game.on("reconnecting", this.trying);
        game.on("reconnected", () => {
            this.emit("status", "ready");
            if (!this.hosting) this.ask();
        });
        game.on("end", reason => {
            if (this.game !== game) return;
            // a reload ends it as well, and wants to come back
            if (reason === "gone") return;
            this.leaveQuietly(reason);
        });
        if (!game.isHost) this.ask();
    }

    private leaveQuietly(reason: EndReason) {
        this.talk.close();
        clearInterval(this.asking);
        saveTable(null);
        saveSeat(null);
        this.game = this.state = this.backup = this.view = null;
        this.hosting = false;
        this.emit("end", reason);
    }

    /** "Here I am": until the host shows me the table. */
    private ask() {
        clearInterval(this.asking);
        const sit = () => {
            if (!this.game || this.game.closed || this.hosting) return clearInterval(this.asking);
            this.game.send(this.game.host, "sit", { key: this.key, name: this.name });
        };
        this.asking = setInterval(sit, SIT_EVERY);
        sit();
    }

    /** The host dropped and I'm next in line. */
    private stepIn() {
        if (this.hosting || this.catchingUp) return;
        clearInterval(this.asking);
        const { backup, view } = this;
        if (backup)
        {
            for (const seat of backup.seats) seat.here = false;
            return this.hold(backup);
        }
        // they were gone before the copy reached me: same game, new deal
        if (view) this.hold(newTable(view.preset, view.decks));
    }

    private catchUp(kept: State | null) {
        if (!this.catchingUp) return;
        this.catchingUp = false;
        const newest = [this.backup, kept].filter(state => !!state).sort((a, b) => b!.rev - a!.rev)[0];
        if (newest) this.hold(newest);
        else this.leaveQuietly("gone");
    }

    /** I hold the table from now on. */
    private hold(state: State) {
        this.state = state;
        this.hosting = true;
        this.backup = null;
        sit(state, { key: this.key, name: this.name, peer: this.game?.me ?? "me" });
        this.changed();
    }

    private seatOf(key: string) {
        return this.state?.seats.find(seat => seat.key === key)?.id ?? "";
    }

    private apply(seat: string, action: Action, host: boolean, from?: string) {
        if (!this.state) return;
        try
        {
            this.state = act(this.state, seat, action, { host });
        }
        catch (error)
        {
            const text = error instanceof Refused ? error.message : "That didn't work";
            if (!(error instanceof Refused)) console.warn("cards: action failed", action, error);
            if (from) this.game?.send(from, "nope", text);
            else this.emit("nope", text);
            return;
        }
        this.changed();
    }

    /** Everyone sees the table as it is now. */
    private changed() {
        const { state, game } = this;
        if (!state) return;
        state.rev++;
        const me = this.seatOf(this.key);
        if (game && !game.closed)
        {
            for (const seat of state.seats) if (seat.here && seat.id !== me && game.player(seat.peer)) game.send(seat.peer, "view", viewOf(state, seat.id, me));
            const next = game.players.find(player => player.id !== game.me);
            if (next) game.send(next.id, "backup", state);
        }
        saveTable({ code: this.code, state });
        this.see(viewOf(state, me, me));
    }

    private see(view: View) {
        this.view = view;
        this.emit("view", view);
    }
}

export const cleanName = (name: unknown) => String(name ?? "").replace(/\s+/g, " ").trim().slice(0, 16) || "Player";

/** Drops `?g=` from the address, so a reload doesn't join a game we left. */
export function clearInvite() {
    if (parseInvite()) history.replaceState(history.state, "", withoutInvite(location.href));
}
