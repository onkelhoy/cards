import { hasGoals, newDraft, PRESETS, toPreset, type Action, type Draft } from "@cards/deck";
import { cleanName, clearInvite, bestTime, directTrouble, loadGames, loadName, receiveGame, removeGame, saveGame, saveName, saveTime, Session } from "@cards/net";
import "@cards/home";
import type { Home } from "@cards/home";
import "@cards/lobby";
import type { Lobby } from "@cards/lobby";
import "@cards/editor";
import type { Editor } from "@cards/editor";
import "@cards/talk";
import type { Talk } from "@cards/talk";
import "@cards/table";
import type { Table } from "@cards/table";

const WHY: Record<string, string> = {
    "not-found": "No game with that code.",
    "full": "That table is full.",
    "locked": "That table is closed.",
    "kicked": "You were removed from the table.",
    "host-left": "The table is gone.",
    "gone": "Lost the connection to the table.",
};

/** Most of the time it's the network: the phone company, a guest Wi-Fi, or a VPN. */
const DIRECT = "Your networks may not let you connect directly. Keep the game open on both, and try the same Wi-Fi, or one phone's hotspot. Turn off any VPN.";

/** The app: home until there's a table. A reload goes back to the table, an invite link straight to it. */
export async function startApp(root: HTMLElement = document.body) {
    const home = document.createElement("cd-home") as Home, table = document.createElement("cd-table") as Table;
    const lobby = document.createElement("cd-lobby") as Lobby;
    const editor = document.createElement("cd-editor") as Editor;
    const talk = document.createElement("cd-talk") as Talk;
    talk.slot = "talk";
    talk.hidden = true;
    table.append(talk);
    const busy = document.createElement("div"), text = document.createElement("span"), stop = document.createElement("button"), trouble = document.createElement("b"), tip = document.createElement("small");
    busy.className = "busy";
    busy.setAttribute("role", "status");
    stop.textContent = "Cancel";
    trouble.className = "trouble";
    busy.append(text, trouble, tip, stop);
    let name = loadName();
    lobby.name = name;
    table.hidden = lobby.hidden = editor.hidden = busy.hidden = true;
    root.append(home, lobby, editor, table, busy);
    const games = () => { lobby.presets = [...PRESETS, ...loadGames().map(({ draft }) => toPreset(draft))]; };
    games();

    const invited = Session.invited();
    let session: Session | null = null;
    let kept: unknown = null;
    let timed = false;
    let wake: WakeLockSentinel | null = null;

    const wait = (message: string | null) => {
        busy.hidden = !message;
        text.textContent = message ?? "";
        if (!message) trouble.textContent = tip.textContent = "";
    };
    const show = (screen: HTMLElement) => {
        for (const other of [home, lobby, editor, table]) other.hidden = other !== screen;
    };
    /** A phone that dims drops everyone's connection. */
    const awake = () => {
        if (session?.view && !document.hidden && (!wake || wake.released)) navigator.wakeLock?.request("screen").then(lock => { wake = lock; }, () => undefined);
    };
    document.addEventListener("visibilitychange", awake);
    // back through the browser's history: the page is as it was, its connections aren't
    window.addEventListener("pageshow", event => { if (event.persisted) location.reload(); });

    /** Opens a session and does `go` with it, the home screen with the reason when that fails. */
    async function open(message: string | null, go: (session: Session) => Promise<unknown> | void) {
        session?.leave();
        const mine = session = new Session(cleanName(name));
        home.error = home.code = "";
        wait(message);
        mine.on("view", view => {
            if (mine !== session) return;
            table.invite = mine.code && mine.link ? { code: mine.code, link: mine.link } : null;
            lobby.invite = table.invite;
            if (lobby.invite) lobby.trouble = "";
            if (hasGoals(view.preset))
            {
                const over = view.phase === "over" && !!view.clock, { id } = view.preset;
                // once: the view comes again for other reasons
                if (over && !timed) table.best = saveTime(id, view.decks, view.clock!);
                else if (!over) table.best = bestTime(id, view.decks);
                timed = over;
            }
            lobby.view = table.view = view;
            talk.hidden = view.seats.length < 2;
            // someone joining doesn't take me out of the game I'm making
            if (view.phase !== "wait" || editor.hidden) show(view.phase === "wait" ? lobby : table);
            if (view.phase !== "wait" && view.me !== view.host && view.preset !== kept)
            {
                kept = view.preset;
                receiveGame(view.preset.draft);
                games();
            }
            wait(null);
            awake();
        });
        mine.on("talk", now => {
            if (mine !== session) return;
            Object.assign(talk, now);
        });
        mine.on("nope", why => {
            lobby.error = why;
            table.nope(why);
        });
        mine.on("status", status => {
            if (mine !== session) return;
            // my own table is there already, only the code is still to come
            lobby.status = status === "waking" ? "Waking the server for a code, this can take a minute…" : "";
            if (mine.view && !mine.code) return;
            if (status === "waking") wait("Waking the server, this can take a minute…");
            else if (status === "reconnecting") wait(invited ? "Finding the table… Your friend needs to have the game open." : "Finding the table…");
            else if (mine.view) wait(null);
        });
        mine.on("trouble", code => {
            if (mine !== session) return;
            if (mine.view) lobby.trouble = code;
            else
            {
                trouble.textContent = `Code ${code}`;
                tip.textContent = directTrouble(code) ? DIRECT : "";
            }
        });
        mine.on("strict", strict => {
            if (mine === session) lobby.strict = strict;
        });
        mine.on("end", reason => {
            if (mine !== session) return;
            session = null;
            show(home);
            lobby.error = lobby.trouble = "";
            lobby.strict = false;
            wait(null);
            void wake?.release();
            home.error = reason ? WHY[reason] ?? "The table is gone." : "";
        });
        try
        {
            if (await go(mine) === false && mine === session) mine.leave();
        }
        catch (error)
        {
            if (mine !== session) return;
            const reason = (error as { reason?: string }).reason ?? "gone";
            if (!(error as { reason?: string }).reason) console.warn("cards: couldn't open the table", error);
            mine.leave();
            if (reason === "left") return;
            home.error = WHY[reason] ?? WHY.gone;
            // a full table isn't trouble with the connection
            home.code = ["gone", "not-found"].includes(reason) ? (error as { code?: string }).code ?? "" : "";
            if (directTrouble(home.code)) home.error += ` ${DIRECT}`;
        }
    }

    stop.addEventListener("click", () => session?.cancel());
    home.addEventListener("create", () => void open(null, mine => mine.create(PRESETS[0])));
    lobby.addEventListener("name", event => {
        name = (event as CustomEvent<string>).detail;
        saveName(name);
        session?.rename(name);
    });
    lobby.addEventListener("edit", event => {
        const now = session?.view?.preset.draft;
        const old = (event as CustomEvent<boolean>).detail && now ? now : null;
        const mine = !!old && loadGames().some(game => game.mine && game.draft.id === old.id);
        // only my own is changed, of any other I make my own
        editor.open(old ? { ...structuredClone(old), ...(mine ? {} : { id: crypto.randomUUID(), name: `My ${old.name}`, author: cleanName(name) }) } : { ...newDraft(), author: cleanName(name) }, mine);
        show(editor);
    });
    const pick = (draft: Draft | null) => {
        games();
        const preset = draft ? toPreset(draft) : PRESETS[0];
        show(lobby);
        session?.act({ type: "setup", preset, decks: preset.decks });
    };
    editor.addEventListener("save", event => {
        const draft = (event as CustomEvent<Draft>).detail;
        saveGame(draft);
        pick(draft);
    });
    editor.addEventListener("remove", event => {
        removeGame((event as CustomEvent<string>).detail);
        pick(null);
    });
    editor.addEventListener("cancel", () => show(lobby));
    talk.addEventListener("mic", event => void session?.talk.setMic((event as CustomEvent<boolean>).detail));
    talk.addEventListener("sound", event => session?.talk.setSound((event as CustomEvent<boolean>).detail));
    talk.addEventListener("say", event => session?.talk.say((event as CustomEvent<string>).detail));
    for (const screen of [lobby, table])
    {
        screen.addEventListener("act", event => session?.act((event as CustomEvent<Action>).detail));
        screen.addEventListener("leave", () => session?.leave());
    }
    home.addEventListener("join", event => void open("Finding the table…", mine => mine.join((event as CustomEvent<string>).detail)));

    clearInvite();
    if (invited) await open("Finding the table…", mine => mine.join(invited, true));
    else if (Session.left) await open("Back to the table…", mine => mine.resume());
    return { home, lobby, table, get session() { return session; } };
}
