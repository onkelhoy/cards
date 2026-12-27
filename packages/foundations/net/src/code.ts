import { CODE_LENGTH as FULL, INVITE_PARAM } from "@papit/game-network";

/** No 0/O, 1/I/L: a code is read out loud and typed too. */
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
/** Short is fine: a code only has to be free among the tables open right now. */
export const CODE_LENGTH = 4;

/** A new table code, like `K7QF`. */
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(CODE_LENGTH))].map(byte => LETTERS[byte % LETTERS.length]).join("");

/** The code tidied up (`k7-qf` → `K7QF`), or "" when it isn't one. */
export function cleanCode(text: string | null | undefined) {
    const code = String(text ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    return code.length === CODE_LENGTH && [...code].every(char => LETTERS.includes(char)) ? code : "";
}

/** `@papit/game-network` wants six: the rest is always the same. */
export const longCode = (code: string) => code.padEnd(FULL, "2");
export const shortCode = (code: string) => code.slice(0, CODE_LENGTH);

/** The code in a page's query, "" when there is none. */
export const parseInvite = (search: string = location.search) => cleanCode(new URLSearchParams(search).get(INVITE_PARAM));

/** The link to hand out. */
export function inviteLink(code: string, page: string) {
    const url = new URL(page);
    url.hash = "";
    url.searchParams.set(INVITE_PARAM, code);
    return url.toString();
}
