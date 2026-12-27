import { image } from "./svg";

// A drawn deck: cream paper, ink and coral, a bit of gold. Every card is its own small SVG, made when it's first shown.

const W = 250, H = 350, MID = H / 2;
const PAPER = "#fbf3e2", INK = "#1f2a44", RED = "#d5402f", GOLD = "#e3a62f", BLUSH = "#ef8f7a", WHITE = "#fffaf0";

const SHAPES: Record<string, string> = {
    H: `<path d="M50 90C20 64 7 47 7 30 7 16 18 7 30 7c9 0 16 5 20 13C54 12 61 7 70 7c12 0 23 9 23 23 0 17-13 34-43 60z"/>`,
    D: `<path d="M50 5c8 18 22 34 39 45-17 11-31 27-39 45C42 77 28 61 11 50 28 39 42 23 50 5z"/>`,
    S: `<path d="M50 5c8 19 41 36 41 59 0 13-10 20-20 20-7 0-13-4-16-9 0 10 4 16 10 20H35c6-4 10-10 10-20-3 5-9 9-16 9C19 84 9 77 9 64 9 41 42 24 50 5z"/>`,
    C: `<circle cx="50" cy="27" r="21"/><circle cx="28" cy="57" r="21"/><circle cx="72" cy="57" r="21"/><path d="M42 42h16l-3 24c1 14 4 23 11 29H34c7-6 10-15 11-29z"/>`,
};
/** Where the pips go: column (-1, 0, 1) and height (0 top, 1 bottom). */
const PIPS: Record<string, [number, number][]> = {
    2: [[0, 0], [0, 1]],
    3: [[0, 0], [0, .5], [0, 1]],
    4: [[-1, 0], [1, 0], [-1, 1], [1, 1]],
    5: [[-1, 0], [1, 0], [0, .5], [-1, 1], [1, 1]],
    6: [[-1, 0], [1, 0], [-1, .5], [1, .5], [-1, 1], [1, 1]],
    7: [[-1, 0], [1, 0], [0, .25], [-1, .5], [1, .5], [-1, 1], [1, 1]],
    8: [[-1, 0], [1, 0], [0, .25], [-1, .5], [1, .5], [0, .75], [-1, 1], [1, 1]],
    9: [[-1, 0], [1, 0], [-1, 1 / 3], [1, 1 / 3], [0, .5], [-1, 2 / 3], [1, 2 / 3], [-1, 1], [1, 1]],
    10: [[-1, 0], [1, 0], [0, 1 / 6], [-1, 1 / 3], [1, 1 / 3], [-1, 2 / 3], [1, 2 / 3], [0, 5 / 6], [-1, 1], [1, 1]],
};
/** Four families, one for each suit. */
const PEOPLE: Record<string, { skin: string; hair: string }> = {
    S: { skin: "#f0c9a4", hair: "#2b2320" },
    H: { skin: "#f6d7bd", hair: "#c8702a" },
    C: { skin: "#a86d45", hair: "#1d1614" },
    D: { skin: "#d79f72", hair: "#6b3a1e" },
};

const suit = (name: string, x: number, y: number, size: number, fill: string, turned = false) =>
    `<g fill="${fill}" transform="translate(${x} ${y})${turned ? " rotate(180)" : ""} scale(${size / 100}) translate(-50 -50)">${SHAPES[name]}</g>`;
/** Drawings are 200 wide, this puts them in the middle. */
const centred = (inside: string) => `<g transform="translate(${W / 2 - 100} 0)">${inside}</g>`;
/** The top half as it is, and again upside down around `x`. */
const twice = (half: string, x: number) => `${half}<g transform="rotate(180 ${x} ${MID})">${half}</g>`;
const text = (what: string, x: number, y: number, size: number, fill: string, more = "") =>
    `<text x="${x}" y="${y}" font-family="Palatino, 'Palatino Linotype', 'Noto Serif', serif" font-weight="700" font-size="${size}" text-anchor="middle" fill="${fill}" ${more}>${what}</text>`;

function paper(inside: string) {
    return `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="16" fill="${PAPER}" stroke="#cdbb98" stroke-width="3"/>${inside}`;
}

function court(rank: string, name: string, colour: string) {
    const { skin, hair } = PEOPLE[name], other = colour === INK ? RED : INK;
    const face = `<path d="M92 112h16v18H92z" fill="${skin}"/><ellipse cx="100" cy="97" rx="19" ry="22" fill="${skin}"/>`;
    const looks = `<circle cx="92" cy="96" r="2.600" fill="${INK}"/><circle cx="108" cy="96" r="2.600" fill="${INK}"/>`
        + `<path d="M87 90q5-4 9 0M104 90q5-4 9 0" fill="none" stroke="${hair}" stroke-width="2.400" stroke-linecap="round"/>`
        + `<circle cx="87" cy="104" r="4" fill="${BLUSH}" opacity=".6"/><circle cx="113" cy="104" r="4" fill="${BLUSH}" opacity=".6"/>`;
    const smile = `<path d="M95 108q5 4 10 0" fill="none" stroke="${RED}" stroke-width="2.600" stroke-linecap="round"/>`;
    const robe = `<path d="M46 ${MID}v-18c4-22 26-34 54-34s50 12 54 34v18z" fill="${colour}"/>`
        + `<path d="M84 124l16 51 16-51q-16 9-32 0z" fill="${WHITE}"/><path d="M84 124l16 51 16-51" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linejoin="round"/>`
        + [62, 74, 126, 138].map((x, n) => `<circle cx="${x}" cy="${n % 3 ? 148 : 160}" r="4" fill="${GOLD}"/>`).join("");
    const crowns: Record<string, string> = {
        K: `<path d="M76 80l-5-32 16 13 13-20 13 20 16-13-5 32q-24-8-48 0z" fill="${GOLD}"/><circle cx="100" cy="66" r="5" fill="${other}"/><circle cx="84" cy="69" r="3" fill="${colour}"/><circle cx="116" cy="69" r="3" fill="${colour}"/>`,
        Q: `<path d="M80 78q-3-14-1-22 8 4 12 11 3-13 9-18 6 5 9 18 4-7 12-11 2 8-1 22-20-9-40 0z" fill="${GOLD}"/>${[79, 100, 121].map((x, n) => `<circle cx="${x}" cy="${n === 1 ? 47 : 55}" r="4" fill="${other}"/>`).join("")}`,
        J: `<path d="M73 82q-2-24 27-25 31 0 28 24-27-9-55 1z" fill="${other}"/><path d="M73 82q27-10 55-1" fill="none" stroke="${GOLD}" stroke-width="5" stroke-linecap="round"/><path d="M118 62q8-22 26-20-1 18-22 26z" fill="${GOLD}"/>`,
    };
    const figure: Record<string, string> = {
        K: `<path d="M78 82q-6 26 4 40l36 0q10-14 4-40z" fill="${hair}"/>${robe}${face}<path d="M80 98q0 36 20 38 20-2 20-38-5 9-12 8-8-5-16 0-7 1-12-8z" fill="${hair}"/>${looks}<path d="M95 113q5 3 10 0" fill="none" stroke="${BLUSH}" stroke-width="3" stroke-linecap="round"/>`,
        Q: `<path d="M100 66c-30 0-32 28-31 48 0 14-6 22-9 30h80c-3-8-9-16-9-30 1-20-1-48-31-48z" fill="${hair}"/>${robe}${face}<path d="M80 95q2-20 20-21 18 1 20 21-10-4-20-14-10 10-20 14z" fill="${hair}"/>${looks}${smile}<circle cx="78" cy="112" r="3.500" fill="${GOLD}"/><circle cx="122" cy="112" r="3.500" fill="${GOLD}"/>`,
        J: `<path d="M77 80q-8 24-3 38h52q5-14-3-38z" fill="${hair}"/>${robe}${face}${looks}${smile}`,
    };
    // clipped, so neither half reaches into the other
    return `<clipPath id="t"><rect x="46" y="30" width="108" height="${MID - 30}"/></clipPath>`
        + twice(`<g clip-path="url(#t)">${figure[rank]}${crowns[rank]}</g>`, 100)
        + `<path d="M46 ${MID}h108" stroke="${GOLD}" stroke-width="7"/><circle cx="100" cy="${MID}" r="15" fill="${PAPER}" stroke="${GOLD}" stroke-width="4"/>${suit(name, 100, MID, 17, colour)}`;
}

function front(face: string) {
    if (face === "X")
    {
        const hat = `<path d="M100 88c-34-34-62-20-66 14 12-10 22-8 26 6l4 40h72l4-40c4-14 14-16 26-6-4-34-32-48-66-14z" fill="${RED}"/><path d="M100 88v60H64l-4-40c-4-14-14-16-26-6 4-34 32-48 66-14z" fill="${INK}"/><circle cx="34" cy="106" r="9" fill="${GOLD}"/><circle cx="166" cy="106" r="9" fill="${GOLD}"/><path d="M62 150h76" stroke="${GOLD}" stroke-width="10" stroke-linecap="round"/>`;
        return paper(centred(`${hat}<ellipse cx="100" cy="186" rx="34" ry="36" fill="#f6d7bd"/><circle cx="87" cy="180" r="4" fill="${INK}"/><circle cx="113" cy="180" r="4" fill="${INK}"/><path d="M82 196q18 20 36 0" fill="none" stroke="${RED}" stroke-width="5" stroke-linecap="round"/>${text("JOKER", 100, 282, 40, INK, `letter-spacing="3"`)}${["S", "H", "C", "D"].map((name, n) => suit(name, 55 + n * 30, 312, 20, n % 2 ? RED : INK)).join("")}`));
    }
    const name = face[0], rank = face.slice(1), colour = name === "H" || name === "D" ? RED : INK;
    const corner = text(rank, 29, 50, 50, colour, rank === "10" ? `textLength="44" lengthAdjust="spacingAndGlyphs"` : "") + suit(name, 29, 72, 27, colour);
    let middle = "";
    if (PIPS[rank]) middle = PIPS[rank].map(([x, y]) => suit(name, 100 + x * 38, 70 + y * (H - 140), 42, colour, y > .5)).join("");
    else if (rank === "A")
    {
        const rays = Array.from({ length: 16 }, (_, n) => `<path d="M100 ${MID - 74}v-${n % 2 ? 9 : 16}" stroke="${GOLD}" stroke-width="5" stroke-linecap="round" transform="rotate(${n * 22.5} 100 ${MID})"/>`).join("");
        middle = rays + suit(name, 100, MID, 116, colour);
        // where a maker signs the deck
        if (name === "S") middle += text("HENRY", 100, MID + 7, 17, GOLD, `letter-spacing="1"`) + text("PAP", 100, MID + 24, 14, GOLD, `letter-spacing="2"`);
    }
    else middle = court(rank, name, colour);
    return paper(centred(middle) + twice(corner, W / 2));
}

function back() {
    const names = ["S", "H", "C", "D"];
    let pattern = "";
    for (let row = 0; row < 9; row++) for (let col = 0; col < 7; col++) pattern += suit(names[(row + col) % 4], 29 + col * 32, 47 + row * 32, 17, (row + col) % 2 ? RED : "#3a4a72");
    return `<rect x="2" y="2" width="${W - 4}" height="${H - 4}" rx="16" fill="${PAPER}" stroke="#cdbb98" stroke-width="3"/><rect x="12" y="12" width="${W - 24}" height="${H - 24}" rx="10" fill="${INK}"/><rect x="18" y="18" width="${W - 36}" height="${H - 36}" rx="7" fill="none" stroke="${GOLD}" stroke-width="2.500"/>${pattern}`
        + `<circle cx="125" cy="${MID}" r="43" fill="${INK}"/><circle cx="125" cy="${MID}" r="38" fill="${GOLD}"/><circle cx="125" cy="${MID}" r="32" fill="none" stroke="${INK}" stroke-width="2"/>${text("H", 125, MID + 17, 48, INK)}`;
}

/** A CSS image of a card, `""` for the back. */
export const folk = image(face => face ? front(face) : back());
