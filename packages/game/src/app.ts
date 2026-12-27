import { PRESETS, type Action } from "@cards/deck";
import { cleanName, clearInvite, loadName, saveName, Session } from "@cards/net";
import "@cards/home";
import type { Home } from "@cards/home";
import "@cards/lobby";
import type { Lobby } from "@cards/lobby";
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

/** The app: home until there's a table. A reload goes back to the table, an invite link straight to it. */
export async function startApp(root: HTMLElement = document.body) {
    const home = document.createElement("cd-home") as Home, table = document.createElement("cd-table") as Table;
    const lobby = document.createElement("cd-lobby") as Lobby;
    const busy = document.createElement("div"), text = document.createElement("span"), stop = document.createElement("button");
    busy.className = "busy";
    busy.setAttribute("role", "status");
    stop.textContent = "Cancel";
    busy.append(text, stop);
    let name = loadName();
    lobby.name = name;
    table.hidden = lobby.hidden = busy.hidden = true;
    root.append(home, lobby, table, busy);

    let session: Session | null = null;
    let wake: WakeLockSentinel | null = null;

    const wait = (message: string | null) => {
        busy.hidden = !message;
        text.textContent = message ?? "";
    };
    const show = (screen: HTMLElement) => {
        for (const other of [home, lobby, table]) other.hidden = other !== screen;
    };
    /** A phone that dims drops everyone's connection. */
    const awake = () => {
        if (session?.view && !document.hidden && (!wake || wake.released)) navigator.wakeLock?.request("screen").then(lock => { wake = lock; }, () => undefined);
    };
    document.addEventListener("visibilitychange", awake);

    /** Opens a session and does `go` with it, the home screen with the reason when that fails. */
    async function open(message: string | null, go: (session: Session) => Promise<unknown> | void) {
        session?.leave();
        const mine = session = new Session(cleanName(name));
        home.error = "";
        wait(message);
        mine.on("view", view => {
            if (mine !== session) return;
            table.invite = mine.code && mine.link ? { code: mine.code, link: mine.link } : null;
            lobby.invite = table.invite;
            lobby.view = table.view = view;
            show(view.phase === "wait" ? lobby : table);
            wait(null);
            awake();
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
            else if (status === "reconnecting") wait("Finding the table…");
            else if (mine.view) wait(null);
        });
        mine.on("end", reason => {
            if (mine !== session) return;
            session = null;
            show(home);
            lobby.error = "";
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
            if (reason !== "left") home.error = WHY[reason] ?? WHY.gone;
        }
    }

    stop.addEventListener("click", () => session?.cancel());
    home.addEventListener("create", () => void open(null, mine => mine.create(PRESETS[0])));
    lobby.addEventListener("name", event => {
        name = (event as CustomEvent<string>).detail;
        saveName(name);
        session?.rename(name);
    });
    for (const screen of [lobby, table])
    {
        screen.addEventListener("act", event => session?.act((event as CustomEvent<Action>).detail));
        screen.addEventListener("leave", () => session?.leave());
    }
    home.addEventListener("join", event => void open("Finding the table…", mine => mine.join((event as CustomEvent<string>).detail)));

    const code = Session.invited();
    clearInvite();
    if (code) await open("Finding the table…", mine => mine.join(code));
    else if (Session.left) await open("Back to the table…", mine => mine.resume());
    return { home, lobby, table, get session() { return session; } };
}
