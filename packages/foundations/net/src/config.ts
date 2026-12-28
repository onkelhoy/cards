/** The one network the signal server sees: the lobby everyone meets in, tables are found through it. */
export const APP = "papit-cards";
/** Goes up when an older page can't play with a newer one. */
export const VERSION = 3;
/** Same free signal server as arrow-warfare and polywar (sleeps when idle: status `waking` while it boots). */
export const DEFAULT_SIGNAL = "wss://render-webrtc-signal-server.onrender.com";
/** `npm start` runs a local signal server here. */
export const DEV_SIGNAL_PORT = 3599;

/**
 * Card games are slow and phones get put away: wait longer than the defaults.
 * Players who come at the same moment each make a lobby, and find each other's table once those merge: look
 * for it early and often, well before a guest hears "no game with that code" (30 s).
 * A lobby that didn't answer is often a host in their messages app: it's tried again soon.
 */
export const TIMING = { resume: 60 * 60_000, reconnect: 5 * 60_000, hostWait: 3 * 60_000, lobbySkip: 12_000, rescan: 10_000, earlyMerge: [400, 1000, 1800, 3000, 5000, 8000, 12_000, 17_000, 23_000] };

const KEY = "cards:signal";

/** `?signal=` (kept for the tab), else a local one in dev, else the hosted one. */
export function signalUrl(page: Location | URL = location) {
    const asked = new URLSearchParams(page.search).get("signal");
    try
    {
        if (asked) sessionStorage.setItem(KEY, asked);
        const kept = asked ?? sessionStorage.getItem(KEY);
        if (kept) return kept;
    }
    catch { /* private mode */ }
    if (isDev(page.hostname)) return `ws://${page.hostname}:${DEV_SIGNAL_PORT}`;
    return DEFAULT_SIGNAL;
}

/** localhost, *.local, or a private network address. */
export function isDev(host: string) {
    if (host === "localhost" || host === "[::1]" || host.endsWith(".local")) return true;
    return /^(127|10)\.\d+\.\d+\.\d+$|^192\.168\.\d+\.\d+$|^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host);
}
