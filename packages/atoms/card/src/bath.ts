import { image } from "./svg";

// Bath day at the palace: the court in its underwear, with cold red noses, painted with a warm lamp in a cool room.
// Number cards stay clean, and light to draw.

const PAPER = "#fbf3e3", INK = "#24344f", RED = "#d64f3f", AQUA = "#b9d9d4", TEAL = "#2f6f7c", SUN = "#f2b84b", AMBER = "#cf8a2e", PINK = "#eda698", NOSE = "#d9362f", WOOD = "#96603c", CLOTH = "#f6ecd9";

const MARKS: Record<string, string> = {
    H: `<path d="M50 90C20 64 7 47 7 30 7 16 18 7 30 7c9 0 16 5 20 13C54 12 61 7 70 7c12 0 23 9 23 23 0 17-13 34-43 60z"/>`,
    D: `<path d="M50 4c9 18 22 34 38 46-16 12-29 28-38 46C41 78 28 62 12 50 28 38 41 22 50 4z"/>`,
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
/** Drawn in one line, so they look the same on every phone. 40 x 56. */
const RANKS: Record<string, string> = {
    A: "M4 54L20 4l16 50M10 38h20",
    2: "M5 16C5 0 35 0 35 17 35 31 5 38 5 54h32",
    3: "M6 10C14 0 34 2 34 16c0 10-9 11-17 11 9 0 20 2 20 14 0 16-25 17-33 5",
    4: "M27 54V4L4 38h34",
    5: "M34 4H10L7 26c11-8 30-4 30 12 0 18-23 20-33 10",
    6: "M30 4C14 10 5 24 5 38c0 21 31 20 31 1 0-17-24-18-30-3",
    7: "M4 4h33L16 54",
    8: "M20 27C2 25 4 3 20 3s18 22 0 24C-1 29 0 54 20 54s21-25 0-27z",
    9: "M35 19C33 36 4 35 4 18 4-1 35-1 35 19c0 17-9 29-23 35",
    10: "M0 12L9 4v50M35 3c-18 0-18 51 0 51s18-51 0-51z",
    J: "M31 4v34c0 21-25 21-28 4M16 4h15",
    Q: "M20 3C-1 3-1 54 20 54S41 3 20 3zM24 40l14 17",
    K: "M6 4v50M35 4L7 33M17 24l20 30",
};
/** Four families, one for each suit. */
const PEOPLE: Record<string, { skin: string; hair: string }> = {
    S: { skin: "#eebd96", hair: "#3a2926" },
    H: { skin: "#f6cbad", hair: "#c4602a" },
    C: { skin: "#9c6240", hair: "#241a1c" },
    D: { skin: "#cf9067", hair: "#a3a3aa" },
};

const line = (d: string, colour: string, width: number) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const dot = (x: number, y: number, r: number, fill: string) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const mark = (name: string, x: number, y: number, size: number, fill: string, turned = false) =>
    `<g fill="${fill}" transform="translate(${x} ${y})${turned ? " rotate(180)" : ""} scale(${size / 100}) translate(-50 -50)">${MARKS[name]}</g>`;
const at = (x: number, y: number, scale: number, inside: string) => `<g transform="translate(${x} ${y}) scale(${scale}) translate(-50 -50)">${inside}</g>`;
const bubble = (x: number, y: number, r: number) => `<circle cx="${x}" cy="${y}" r="${r}" fill="white" fill-opacity=".55" stroke="${TEAL}" stroke-opacity=".5" stroke-width="2"/>${line(`M${x - r * .5} ${y - r * .1}q${r * .1} ${-r * .4} ${r * .45} ${-r * .45}`, "white", Math.max(1.5, r * .18))}`;
const foam = (spots: [number, number, number][]) => spots.map(([x, y, r]) => dot(x, y, r, "white")).join("");

/** 100 x 100, looking right. */
const DUCK = `<path d="M6 50q14 12 28 3 6-3 8-9h36q16 10 14 26-4 22-42 22-40 0-44-42z" fill="${SUN}"/>${dot(64, 30, 21, SUN)}<path d="M82 25q18 1 17 9-9 9-21 4z" fill="${RED}"/>${dot(70, 25, 4, INK)}${dot(71.5, 23.5, 1.4, "white")}<path d="M30 62q17 10 34-1-3 19-18 19-14 0-16-18z" fill="${AMBER}"/>`;

/** Soft light from the top left, shadow at the bottom right: what makes it look painted. `big` for a belly. */
const lit = (id: string, size: number) => `<filter id="${id}" filterUnits="userSpaceOnUse" x="-25" y="0" width="250" height="350" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="${size}" result="b"/><feOffset in="b" dx="${-size * 1.1}" dy="${-size}" result="d"/><feComposite in="SourceAlpha" in2="d" operator="out" result="e"/><feFlood flood-color="#231c4d" flood-opacity=".62"/><feComposite in2="e" operator="in" result="dark"/><feOffset in="b" dx="${size * .8}" dy="${size}" result="l"/><feComposite in="SourceAlpha" in2="l" operator="out" result="m"/><feFlood flood-color="#ffe9b0" flood-opacity=".6"/><feComposite in2="m" operator="in" result="light"/><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="dark"/><feMergeNode in="light"/></feMerge></filter>`;
const big = (...parts: string[]) => `<g filter="url(#big)">${parts.join("")}</g>`;
const small = (...parts: string[]) => `<g filter="url(#small)">${parts.join("")}</g>`;

/** The bathroom behind them: a lamp up left, tiles, steam. */
const scene = (floor: number) => `<defs>${lit("big", 9)}${lit("small", 3.2)}
<linearGradient id="room" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#7fb0ad"/><stop offset=".5" stop-color="#3f7785"/><stop offset="1" stop-color="#28476a"/></linearGradient>
<radialGradient id="lamp" cx=".2" cy=".08" r=".75"><stop offset="0" stop-color="#ffe3a1" stop-opacity=".95"/><stop offset=".45" stop-color="#ffd58a" stop-opacity=".35"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></radialGradient>
<linearGradient id="ray" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0c2" stop-opacity=".5"/><stop offset="1" stop-color="#fff0c2" stop-opacity="0"/></linearGradient>
<radialGradient id="steam"><stop offset="0" stop-color="#eaf6f2" stop-opacity=".55"/><stop offset="1" stop-color="#eaf6f2" stop-opacity="0"/></radialGradient>
<radialGradient id="under"><stop offset="0" stop-color="#14203f" stop-opacity=".6"/><stop offset="1" stop-color="#14203f" stop-opacity="0"/></radialGradient>
<clipPath id="arch"><path d="M34 304V104a66 66 0 0 1 132 0v200q0 13-13 13H47q-13 0-13-13z"/></clipPath></defs>
<g clip-path="url(#arch)"><rect x="34" y="36" width="132" height="280" fill="url(#room)"/>${line("M34 94h132M34 126h132M34 158h132M34 190h132M34 222h132M67 94v32M133 94v32M100 126v32M67 158v32M133 158v32M100 190v32M67 222v32M133 222v32", "rgb(255 255 255 / .1)", 1.5)}<rect x="34" y="${floor}" width="132" height="130" fill="#33415f"/><rect x="34" y="${floor}" width="132" height="5" fill="#e9d3a0" opacity=".35"/><rect x="34" y="36" width="132" height="280" fill="url(#lamp)"/><path d="M50 36h40l66 290H66z" fill="url(#ray)"/><circle cx="140" cy="210" r="44" fill="url(#steam)"/><circle cx="58" cy="250" r="40" fill="url(#steam)"/></g>`;
/** Drawings are 200 wide, on a card of 250. */
const centred = (inside: string) => `<g transform="translate(25 0)">${inside}</g>`;
const shadow = (y: number, r: number) => `<ellipse cx="102" cy="${y}" rx="${r}" ry="11" fill="url(#under)"/>`;

/** In the hand at the right, around 160, 112. */
const PROPS = [
    // a brush for the back
    `${line("M160 134V70", WOOD, 7)}<rect x="150" y="36" width="20" height="40" rx="10" fill="${WOOD}"/>${line("M147 44h-6M147 52h-6M147 60h-6M147 68h-6", AMBER, 3.5)}`,
    // the duck
    at(160, 86, .46, DUCK),
    // a mirror
    `${line("M160 128V98", AMBER, 6)}${dot(160, 78, 20, AMBER)}${dot(160, 78, 15, "#e6f5f4")}${line("M152 80l10-10M157 85l10-10", "white", 3)}`,
    // a plunger
    `${line("M160 134V74", WOOD, 6)}<path d="M142 76q0-26 18-26t18 26z" fill="${RED}"/>`,
];

const nose = (y: number, r: number) => `${small(`<ellipse cx="100" cy="${y}" rx="${r * 1.08}" ry="${r}" fill="${NOSE}"/>`)}${dot(100 - r * .35, y - r * .4, r * .24, "#fff3e0")}`;
const eyes = (y: number) => dot(90, y, 2.8, INK) + dot(110, y, 2.8, INK);
const cheeks = (y: number) => `<g opacity=".55">${dot(85, y, 4.5, RED)}${dot(115, y, 4.5, RED)}</g>`;

function king(name: string, colour: string, skin: string, hair: string, prop: string) {
    const beard = name === "S" || name === "D";
    return [
        // a barrel on two matches, with slippers
        small(line("M82 254v44M118 254v44", skin, 9)), line("M76 274l-5 2M77 283l-5 3M124 274l5 2M123 283l5 3", hair, 1.8),
        small(`<path d="M60 311q0-16 18-16h10v16zM140 311q0-16-18-16h-10v16z" fill="${RED === colour ? TEAL : RED}"/>`),
        small(line("M56 150q-22 30 4 54", skin, 15)),
        big(`<path d="M53 152Q55 121 100 119T147 152q12 34 4 62-6 18-51 18t-51-18q-8-28 4-62z" fill="${skin}"/>`),
        // a vest that's too short
        big(`<path d="M61 134q8-8 21-12 18 27 36 0 13 4 21 12 15 24 15 62-54 20-108 0 0-38 15-62z" fill="${CLOTH}"/>`),
        line("M93 144l2 6M100 146v7M107 144l-2 6", hair, 2), line("M97 211q3 3 6 0", "#5b3040", 2.5),
        big(`<path d="M50 215q50 16 100 0l1 47q-21 7-43 0l-8-15-8 15q-22 7-43 0z" fill="${colour}"/>`), line("M52 219q48 14 96 0", CLOTH, 4),
        ...[[66, 236], [86, 232], [114, 232], [134, 236], [76, 253], [124, 253]].map(([x, y]) => mark(name, x, y, 11, CLOTH)),
        small(prop), small(line("M143 150q28 0 18-37", skin, 14), dot(160, 112, 9, skin)),
        small(dot(79, 100, 5.5, skin), dot(121, 100, 5.5, skin), `<path d="M80 92q0-20 20-20t20 20q2 34-20 36-22-2-20-36z" fill="${skin}"/>`),
        beard ? small(`<path d="M79 96q-9 34 5 46l16 15 16-15q14-12 5-46-5 15-21 14-16 1-21-14z" fill="${hair}"/>`) : "",
        small(`<path d="M100 109c-8-7-15 5-31-4 2 17 23 21 31 10 8 11 29 7 31-10-16 9-23-3-31 4z" fill="${beard ? CLOTH : hair}"/>`),
        line("M84 85q6-5 10 0M106 85q5-5 10 0", hair, 4), eyes(92), nose(102, 9.5),
        small(`<path d="M81 78l-7-27 14 11 12-20 12 20 14-11-7 27q-19-6-38 0z" fill="${SUN}" stroke="${SUN}" stroke-width="3" stroke-linejoin="round"/>`), dot(100, 66, 4, colour),
    ].join("");
}

function queen(name: string, colour: string, skin: string, hair: string, prop: string) {
    const curler = (x: number, y: number, turn: number) => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-10" y="-6" width="20" height="12" rx="6" fill="${PINK}"/>${line("M-4-5v10M2-5v10", RED, 1.8)}</g>`;
    return [
        small(line("M86 250v48M114 250v48", skin, 8)),
        small([72, 80, 88, 112, 120, 128].map((x, n) => dot(x, n % 3 === 1 ? 302 : 305, 7.5, PINK)).join("")),
        small(line("M80 142q-34 20-4 50", skin, 9)),
        small(`<path d="M94 104h12l2 26q14 2 17 12l-6 24H81l-6-24q3-10 17-12z" fill="${skin}"/>`),
        // a camisole and proper bloomers
        line("M83 136v14M117 136v14", CLOTH, 4),
        big(`<path d="M76 149q12 8 24 2 12 6 24-2 2 24-7 44-17 8-34 0-9-20-7-44z" fill="${CLOTH}"/>`),
        ...[[86, 164], [100, 170], [114, 163], [92, 181], [108, 182]].map(([x, y]) => dot(x, y, 2.2, colour)),
        big(`<path d="M83 190q17 7 34 0 38 22 34 66-21 10-43 2l-8-22-8 22q-22 8-43-2-4-44 34-66z" fill="${colour}"/>`),
        small([51, 60, 69, 78, 87, 113, 122, 131, 140, 149].map(x => dot(x, 259, 5.5, CLOTH)).join("")),
        line("M78 206q-13 16-13 36M122 206q13 16 13 36M90 206q-6 14-6 30M110 206q6 14 6 30", "rgb(255 255 255 / .22)", 2.5),
        small(`<path d="M100 194l-13-7v15zM100 194l13-7v15z" fill="${SUN}"/>`, dot(100, 194, 4, AMBER)),
        small(prop), small(line("M121 142q44 6 39-28", skin, 9), dot(160, 113, 7, skin)),
        // hair in curlers
        small(`<path d="M100 52c-34 0-33 28-29 46 3 12 12 16 29 16s26-4 29-16c4-18 5-46-29-46z" fill="${hair}"/>`),
        small(`<path d="M81 90q0-20 19-20t19 20q0 20-19 33-19-13-19-33z" fill="${skin}"/>`),
        `<path d="M80 90q2-24 20-24t20 24q-12-4-20-13-8 9-20 13z" fill="${hair}"/>`,
        small(curler(76, 66, -48), curler(124, 66, 48), curler(68, 86, -82), curler(132, 86, 82)),
        cheeks(101), line("M84 89q5 5 10 0M106 89q5 5 10 0", INK, 2.6), line("M84 90l-4 2M116 90l4 2M86 81q4-3 8-1M106 80q4-2 8 1", INK, 1.8), nose(98, 7.5),
        `<path d="M94 110q3-3 6-1 3-2 6 1-6 6-12 0z" fill="#b3303a"/>`, dot(80, 110, 3.5, SUN), dot(120, 110, 3.5, SUN),
        small(`<path d="M86 58l-5-19 11 8 8-14 8 14 11-8-5 19q-14-5-28 0z" fill="${SUN}" stroke="${SUN}" stroke-width="3" stroke-linejoin="round"/>`),
    ].join("");
}

function jack(colour: string, skin: string, hair: string, prop: string) {
    const suit = "M83 138q17-8 34 0l3 82 3 38q-11 4-20 0l-3-22-3 22q-9 4-20 0l3-38z";
    return [
        // long and thin, in striped bathing wear
        small(line("M86 254v50h-10M114 254v50h10", skin, 7.5)),
        small(line("M84 146q-36 6-34-30", skin, 8.5), dot(50, 112, 6.5, skin)),
        small(`<path d="M94 104h12v36H94z" fill="${skin}"/>`),
        `<clipPath id="s"><path d="${suit}"/></clipPath>`,
        big(`<path d="${suit}" fill="${CLOTH}"/><g clip-path="url(#s)">${[142, 162, 182, 218, 238, 258].map(y => `<rect x="60" y="${y}" width="80" height="10" fill="${colour}"/>`).join("")}</g>`),
        `<path d="M90 135q10 14 20 0z" fill="${skin}"/>`,
        // the ring
        small(`<rect x="50" y="186" width="100" height="29" rx="14.500" fill="${SUN}"/>`, dot(141, 178, 17, SUN)), small(`<path d="M155 173q15 0 14 8-8 7-18 3z" fill="${RED}"/>`), dot(146, 174, 3.2, INK), dot(147, 173, 1.1, "white"),
        small(prop), small(line("M116 146q46 4 44-32", skin, 8.5), dot(160, 113, 7, skin)),
        small(dot(81, 96, 5, skin), dot(119, 96, 5, skin), `<path d="M82 86q0-16 18-16t18 16q2 30-10 38h-16q-12-8-10-38z" fill="${skin}"/>`),
        `<path d="M81 88q9-2 13-10 11 8 25 10-2-20-19-20T81 88z" fill="${hair}"/>`,
        cheeks(103), line("M85 83q5-4 9-1M106 82q5-3 9 1", hair, 2.6), eyes(91), nose(100, 8.5), `<path d="M89 110q11 4 22 0-2 10-11 10t-11-10z" fill="#4a2036"/><path d="M94 111.500h12v3H94z" fill="${CLOTH}"/>`,
        // the shower cap
        small(`<path d="M73 78q-8-38 27-38t27 38q-27-12-54 0z" fill="${PINK}"/>`),
        ...[[85, 60], [100, 51], [115, 60], [100, 66]].map(([x, y]) => dot(x, y, 3.2, CLOTH)),
        small([73, 82, 91, 100, 109, 118, 127].map((x, n) => dot(x, 78 - [0, 3, 5, 6, 5, 3, 0][n], 6, RED)).join("")),
    ].join("");
}

const ACES: Record<string, () => string> = {
    // the tub
    S: () => `${shadow(252, 66)}${small(dot(66, 246, 8, SUN), dot(134, 246, 8, SUN))}${big(`<path d="M38 180h124q0 62-40 64H78q-40-2-40-64z" fill="${INK}"/>`)}${small(foam([[52, 172, 13], [70, 164, 15], [90, 168, 14], [128, 168, 14], [147, 172, 12], [110, 172, 12]]))}${small(at(112, 144, .54, DUCK))}${small(foam([[96, 172, 9], [126, 174, 9]]))}${small(`<rect x="30" y="174" width="140" height="13" rx="6.500" fill="${CLOTH}"/>`)}${mark("S", 100, 215, 38, CLOTH)}${bubble(66, 128, 8)}${bubble(82, 108, 5)}${bubble(142, 116, 7)}`,
    // the duck
    H: () => `<ellipse cx="100" cy="226" rx="76" ry="19" fill="${TEAL}"/><ellipse cx="96" cy="222" rx="66" ry="13" fill="#5fa3a6"/>${big(at(98, 172, 1.12, DUCK))}${mark("H", 92, 190, 30, RED)}${line("M42 226q10-7 20 0t20 0 20 0 20 0 20 0 18 0", AQUA, 4)}${bubble(62, 128, 9)}${bubble(76, 108, 5)}`,
    // the shower
    C: () => `${small(line("M144 296V112q0-26-24-26t-24 24", SUN, 8))}${big(`<path d="M56 146q4-34 40-34t40 34z" fill="${SUN}"/>`)}${small(line("M54 147h84", AMBER, 7))}${[[68, 172], [96, 178], [124, 172], [80, 202], [110, 206], [66, 230], [96, 236], [126, 230], [82, 262], [112, 262]].map(([x, y], n) => mark("C", x, y, n % 2 ? 21 : 17, CLOTH)).join("")}`,
    // the soap
    D: () => `${shadow(236, 64)}<g filter="url(#big)"><g transform="rotate(-9 100 184)"><rect x="40" y="154" width="120" height="68" rx="28" fill="${AMBER}"/><rect x="40" y="146" width="120" height="66" rx="28" fill="${SUN}"/></g></g><g transform="rotate(-9 100 184)"><rect x="53" y="158" width="94" height="42" rx="19" fill="none" stroke="${CLOTH}" stroke-opacity=".7" stroke-width="3"/>${mark("D", 100, 179, 34, RED)}</g>${small(foam([[52, 216, 13], [70, 224, 15], [92, 226, 12], [146, 210, 12], [130, 218, 10]]))}${bubble(126, 122, 11)}${bubble(104, 108, 6)}${bubble(70, 132, 7)}`,
};

function front(card: string) {
    if (card === "X") return `<g transform="translate(25 0)">${scene(212)}${shadow(244, 62)}${big(at(100, 192, 1.1, DUCK))}<g filter="url(#small)"><g transform="translate(115 144) rotate(6)"><path d="M0 0c-6-34-44-34-48-4 12-6 20 2 24 12z" fill="${RED}"/><path d="M0 0c6-34 44-34 48-4-12-6-20 2-24 12z" fill="${TEAL}"/><path d="M-26 10Q-22-34 0-46 22-34 26 10 0 0-26 10z" fill="${INK}"/>${dot(-48, -2, 6, SUN)}${dot(48, -2, 6, SUN)}${dot(0, -48, 6, SUN)}</g></g>${bubble(64, 140, 9)}${bubble(72, 118, 5)}</g><path d="M31 14l6 13 14 1-11 10 4 14-13-8-13 8 4-14-11-10 14-1z" fill="${RED}"/>`;
    const name = card[0], rank = card.slice(1), colour = name === "H" || name === "D" ? RED : INK;
    const corner = `<g transform="translate(15 17) scale(.8)">${line(RANKS[rank], colour, 9)}</g>${mark(name, rank === "10" ? 33 : 31, 82, 26, colour)}`;
    const corners = `${corner}<g transform="rotate(180 125 175)">${corner}</g>`;
    if (PIPS[rank]) return corners + centred(PIPS[rank].map(([x, y]) => mark(name, 100 + x * 38, 70 + y * 210, 42, colour, y > .5)).join(""));
    if (rank === "A") return centred(scene(name === "S" ? 226 : name === "D" ? 208 : 262) + ACES[name]()) + corners;
    const { skin, hair } = PEOPLE[name], prop = PROPS[("SHCD".indexOf(name) + { K: 0, Q: 2, J: 1 }[rank]!) % 4];
    return centred(scene(268) + shadow(310, 50) + bubble(64, 118, 6) + bubble(72, 104, 3.5) + (rank === "K" ? king(name, colour, skin, hair, prop) : rank === "Q" ? queen(name, colour, skin, hair, prop) : jack(colour, skin, hair, prop))) + corners;
}

/** The duck alone in the tub, late, with one lamp on. */
const back = () => `<defs>${lit("small", 3.2)}${lit("big", 9)}<clipPath id="in"><rect x="11" y="11" width="228" height="328" rx="11"/></clipPath>
<linearGradient id="wall" x1="0" y1="0" x2=".4" y2="1"><stop offset="0" stop-color="#4f8f95"/><stop offset=".6" stop-color="#2b5a73"/><stop offset="1" stop-color="#22395f"/></linearGradient>
<radialGradient id="lamp" cx=".22" cy=".1" r=".85"><stop offset="0" stop-color="#ffe3a1" stop-opacity=".9"/><stop offset=".45" stop-color="#ffd58a" stop-opacity=".28"/><stop offset="1" stop-color="#ffd58a" stop-opacity="0"/></radialGradient>
<linearGradient id="deep" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6fb1b0"/><stop offset="1" stop-color="#24496b"/></linearGradient></defs>
<g clip-path="url(#in)"><rect width="250" height="350" fill="url(#wall)"/><rect width="250" height="350" fill="url(#lamp)"/>
<path d="M0 226q21-12 42 0t42 0 42 0 42 0 42 0 42 0v130H0z" fill="#3f7f8c"/>${big(at(122, 178, 1.24, DUCK))}<path d="M-10 238q21-12 42 0t42 0 42 0 42 0 42 0 42 0 42 0v120H-10z" fill="url(#deep)"/>${line("M-10 238q21-12 42 0t42 0 42 0 42 0 42 0 42 0 42 0", AQUA, 3)}${line("M52 272q12-7 24 0t24 0M146 292q12-7 24 0t24 0", "rgb(255 255 255 / .28)", 3)}</g>${bubble(190, 104, 12)}${bubble(172, 74, 7)}${bubble(200, 58, 4.5)}${bubble(48, 150, 7)}`;

/** A CSS image of a card, `""` for the back. */
export const bath = image(card => `<rect x="2" y="2" width="246" height="346" rx="17" fill="${PAPER}" stroke="#d8ccb4" stroke-width="3"/>${card ? front(card) : back()}`);
