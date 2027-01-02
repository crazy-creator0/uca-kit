#!/usr/bin/env node
"use strict";

// Turns three or four real things from the subject, each with its color, into three different looks, so the look does
// not come from the model's habits. Chance picks the ground, typeface and layout; the colors are computed from the
// things for contrast. A page or board gets one quiet ground, one surface, at most one large block of color and one
// button color; a scene fills the frame. No network, no packages. A user's own brand, reference or design system comes
// first: then this script is not needed.
//
//   node scripts/uca-look.cjs --name "The Practice Room" --things "marigold garland #F29A1F, rubber mat #1F6F78, copper bottle #B4552D" --rows "Morning Flow, Sat 7:00; Gentle Reset, Sat 18:00"
//   node scripts/uca-look.cjs --pick 2 --out public
//
// Exit codes: 0 done, 1 the things cannot make three looks (it says why), 2 usage.

const fs = require("node:fs");
const path = require("node:path");

const WORK = path.join(".uca-workspace", "look");
const FONTS = path.join(__dirname, "..", ".agents", "skills", "design-taste-discovery", "fonts");

// ---------- color: OKLCH in, hex out ----------
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const channels = (hex) => [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));

function toLab(hex) {
  const [r, g, b] = channels(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}

function toLch(hex) {
  const [L, a, b] = toLab(hex);
  return { L, C: Math.hypot(a, b), H: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

function linearOf(L, C, H) {
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}

// Lowers chroma until the color exists on a screen.
function toHex(L, C, H) {
  let chroma = C;
  while (chroma > 0 && linearOf(L, chroma, H).some((v) => v < -0.0005 || v > 1.0005)) chroma -= 0.004;
  return `#${linearOf(L, Math.max(chroma, 0), H).map((v) => Math.round(255 * toGamma(Math.min(1, Math.max(0, v)))).toString(16).padStart(2, "0")).join("")}`;
}

function luminance(hex) {
  const [r, g, b] = channels(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

const distance = (a, b) => Math.hypot(...toLab(a).map((v, i) => v - toLab(b)[i]));
const hueGap = (a, b) => Math.min(Math.abs(a - b), 360 - Math.abs(a - b));
const isPurpleBlue = ({ C, H }) => C > 0.04 && H >= 265 && H <= 312;

// Pale, these are cream, peach and butter; dark, they are brown. They work as a block of full color, not as a ground.
const isYellowish = ({ H }) => H > 38 && H < 115;

// The grounds models fall back on: cream, off-white and white; near-black; purple-blue.
function isTrainedGround(hex) {
  const color = toLch(hex);
  const pale = color.L > 0.86 && (color.C < 0.015 || (isYellowish(color) && color.C < 0.06));
  return pale || (color.L < 0.26 && color.C < 0.05) || isPurpleBlue(color);
}

// Grounds for a scene.
const GROUNDS = {
  // Light enough that dark text reads at 7:1.
  strong: ({ L, C, H }) => {
    let lightness = Math.min(0.8, Math.max(0.64, L));
    while (luminance(toHex(lightness, Math.max(C, 0.13), H)) < 0.31) lightness += 0.01;
    return toHex(lightness, Math.max(C, 0.13), H);
  },
  deep: ({ C, H }) => toHex(0.33, Math.max(C, 0.09), H),
  tinted: ({ C, H }) => (H > 50 && H < 115 ? toHex(0.89, 0.14, H) : toHex(0.85, Math.min(0.12, Math.max(C, 0.09)), H))
};

// Moves lightness away from the ground until the text reads.
function readable(ground, hue, chroma, min) {
  const dark = luminance(ground) > 0.18;
  for (let step = 0; step <= 60; step += 1) {
    const hex = toHex(dark ? 0.45 - step * 0.0075 : 0.72 + step * 0.0045, chroma, hue);
    if (contrast(hex, ground) >= min) return hex;
  }
  return dark ? "#000000" : "#ffffff";
}

// A thing's color, moved as little as possible until it stands out from every color in `against`.
function standOut(color, against, min, most) {
  for (let step = 0; step <= most; step += 0.01) {
    for (const L of [color.L + step, color.L - step]) {
      if (L < 0.2 || L > 0.95 || (color.H > 45 && color.H < 115 && L < 0.66)) continue; // dark yellow turns to mud
      const hex = toHex(L, Math.max(color.C, 0.12), color.H);
      if (against.every((other) => contrast(hex, other) >= min && distance(hex, other) >= 0.2)) return hex;
    }
  }
  return null;
}

// ---------- type and layout ----------
const TYPES = [
  { name: "Anybody, stretched wide", file: "anybody", family: "Anybody", css: "font-weight: 850; font-stretch: 135%; letter-spacing: -0.02em; line-height: 1;", size: 0.72 },
  { name: "Anybody, squeezed", file: "anybody", family: "Anybody", css: "font-weight: 800; font-stretch: 60%; letter-spacing: 0; line-height: 0.95;", size: 1.15 },
  { name: "Big Shoulders", file: "big-shoulders", family: "Big Shoulders", css: "font-weight: 800; letter-spacing: -0.01em; line-height: 0.92;", size: 1.25 },
  { name: "Gabarito", file: "gabarito", family: "Gabarito", css: "font-weight: 800; letter-spacing: -0.01em; line-height: 1;", size: 0.95 },
  { name: "Hepta Slab", file: "hepta-slab", family: "Hepta Slab", css: "font-weight: 800; letter-spacing: -0.03em; line-height: 1.05;", size: 0.78 },
  { name: "Caprasimo", file: "caprasimo", family: "Caprasimo", css: "font-weight: 400; letter-spacing: -0.01em; line-height: 1;", size: 0.88 }
];
// Pages are read and used, so their titles are quieter than a scene's.
const PAGE_TYPES = {
  calm: [
    { name: "Gabarito", file: "gabarito", family: "Gabarito", css: "font-weight: 600; letter-spacing: -0.01em; line-height: 1.1;", size: 1, round: 14 },
    { name: "Familjen Grotesk", file: "familjen-grotesk", family: "Familjen Grotesk", css: "font-weight: 700; letter-spacing: -0.025em; line-height: 1.08;", size: 1.05, round: 6 },
    { name: "Anybody", file: "anybody", family: "Anybody", css: "font-weight: 650; font-stretch: 112%; letter-spacing: -0.02em; line-height: 1.1;", size: 0.86, round: 10 },
    { name: "Caprasimo", file: "caprasimo", family: "Caprasimo", css: "font-weight: 400; letter-spacing: -0.005em; line-height: 1.1;", size: 0.92, round: 18 }
  ],
  bold: [
    { name: "Big Shoulders", file: "big-shoulders", family: "Big Shoulders", css: "font-weight: 800; letter-spacing: 0; line-height: 1;", size: 1.35, round: 4 },
    { name: "Anybody, wide", file: "anybody", family: "Anybody", css: "font-weight: 800; font-stretch: 130%; letter-spacing: -0.02em; line-height: 1.05;", size: 0.86, round: 0 },
    { name: "Hepta Slab", file: "hepta-slab", family: "Hepta Slab", css: "font-weight: 800; letter-spacing: -0.03em; line-height: 1.1;", size: 0.88, round: 8 },
    { name: "Gabarito, heavy", file: "gabarito", family: "Gabarito", css: "font-weight: 800; letter-spacing: -0.015em; line-height: 1.05;", size: 1.1, round: 20 }
  ]
};
const MOODS = { calm: { pale: [0.95, 0.03], deep: [0.28, 0.055] }, bold: { pale: [0.89, 0.085], deep: [0.3, 0.1] } };
const BODY = { file: "familjen-grotesk", family: "Familjen Grotesk" };

const LAYOUTS = {
  page: [
    { id: "agenda", idea: "One list in time or importance order: when or how much stands large at the left, the action sits at the right, and the item that matters now is bigger than the rest." },
    { id: "split", idea: "A side of full color holds the name, the one number that matters and the main action; the list is beside it." },
    { id: "counted", idea: "What runs out or adds up is drawn as that many small dots in each row, so the state shows without reading." },
    { id: "ledger", idea: "Close rows under one thin bar with the name, the number that matters and the main action: much on one screen, read down the columns." },
    { id: "lead", idea: "The one that matters now fills a wide block of full color with the main action in it; the others wait in a plain list under it." },
    { id: "cards", idea: "Each one is a card, two or three beside each other, and the first is twice as wide as the rest." },
    { id: "index", idea: "Every row starts with its large number, as in a catalog, so a person can say which one they mean." }
  ],
  board: [
    { id: "stage", idea: "The board is the page: centered and as large as the window allows, with one thin line above for the name and numbers." },
    { id: "desk", idea: "The board on one side, a side of full color on the other with the name, the numbers and the controls." },
    { id: "frame", idea: "The page is full color and the board sits in it like a picture in a frame, with the numbers at its left and right." }
  ],
  scene: [
    { id: "horizon", idea: "A scene fills the frame edge to edge in near, middle and far layers; the name stands inside it." },
    { id: "macro", idea: "One thing so close that it runs off three edges; the name takes the space left." },
    { id: "crowd", idea: "The thing repeated until it fills the frame; one is different, and becomes the mark." },
    { id: "letters", idea: "The name fills the frame, and the thing cuts through the letters." },
    { id: "inside", idea: "Looking out from inside the thing: its rim frames the whole screen." }
  ]
};

// What the user mostly does on the main screen decides which arrangements fit; chance picks among those only. 2 Jan 2027:
// seven arrangements were drawn for every page alike, so a list to work through could come as a catalog with numbers.
const TASKS = {
  queue: [LAYOUTS.page.find(({ id }) => id === "lead"), LAYOUTS.page.find(({ id }) => id === "agenda"),
    { id: "turn", idea: "One at a time: a side of full color holds the next one, large, with its one button; who waits stands beside it in order." }],
  enter: [
    { id: "entry", idea: "The form stands ready with the cursor in it; the last entries are beside it, newest first, so a slip shows at once." },
    { id: "till", idea: "The form is one line on top, as at a till; each entry drops in under it, and Enter starts the next." },
    { id: "slip", idea: "The form is a slip on a side of full color that never moves; the entries fill the page beside it." }],
  find: [
    { id: "finder", idea: "The search field is the largest thing on the page; close rows under it get fewer with every letter." },
    { id: "drawer", idea: "Search and filters stay at the side; the rows beside them are close, with what people compare in columns." },
    { id: "register", idea: "One table under a thin bar with the search in it: a column for each thing to compare, numbers under each other." }],
  watch: [
    { id: "wall", idea: "One number fills the screen and can be read from across the room; two or three smaller ones stand under it. Nothing to press." },
    { id: "tiles", idea: "Three to six large numbers in equal fields; the one that needs somebody is the only one in full color. Nothing to press." },
    { id: "meters", idea: "Each thing is one thick bar that fills up, with its name and number on it, longest first. Nothing to press." }],
  learn: [
    { id: "reader", idea: "One calm column at reading width, large type, and nothing beside it; the next part is one button at its end." },
    { id: "stations", idea: "The parts stand on one line down the page, done and still to come; the open one has room, the others are one line each." },
    { id: "chapter", idea: "The outline stays at the side; the part that is open is beside it, one thought to a screen." }]
};
const PAGE_IDS = new Set([...LAYOUTS.page, ...Object.values(TASKS).flat()].map(({ id }) => id));

// How the parts are made: edge, depth, corners, ground, texture. Each is one strong idea on a calm base, and uses only
// the look's own colors, whose contrast is checked. "never" names layouts it fights with. A page takes its arrangement
// from the list above and its making from this one, so two builds for one subject seldom meet (7 x 12 x type x ground).
const MAKES = [
  { id: "plain", idea: "thin lines, quiet corners", css: "" },
  { id: "inked", idea: "drawn with a thick pen: heavy outlines and a hard shadow", round: 4, css: `.rows, .panel, dialog, .notice { border: 2px solid var(--ink); box-shadow: 5px 5px 0 var(--ink); }
button, .action { border: 2px solid var(--ink); box-shadow: 2px 2px 0 var(--ink); }
button:active { box-shadow: none; translate: 2px 2px; }
.rows.rows > li + li { border-top: 2px solid var(--ink); }
input, select, textarea { border: 2px solid var(--ink); }` },
  { id: "ruled", idea: "a printed sheet: no boxes, only rules, the first one double", round: 0, css: `body { background: var(--surface); }
.rows, .panel { background: none; border: 0; border-top: 5px double var(--ink); border-radius: 0; }
.rows.rows > li { padding-inline: 0; }
.rows.rows > li + li { border-top: 1px solid var(--ink); }
input, select, textarea { border-width: 0 0 2px; border-radius: 0; padding-inline: 0; background: none; }` },
  { id: "raised", idea: "loose sheets lying on the ground, with a soft shadow", round: 16, never: ["finder", "drawer", "register", "stations"], css: `.rows { background: none; border: 0; display: grid; gap: .8rem; }
.rows.rows > li, .panel, dialog { background: var(--surface); border: 0; border-radius: var(--round); box-shadow: 0 1px 2px rgb(0 0 0 / .1), 0 10px 26px rgb(0 0 0 / .09); }
.rows.rows > li + li { border-top: 0; }` },
  { id: "ticket", idea: "tickets: each row is a slip with a dashed tear line before the action", round: 8, never: ["cards", "ledger", "finder", "drawer", "register", "stations"], css: `.rows { background: none; border: 0; display: grid; gap: .8rem; }
.rows.rows > li { position: relative; background: var(--surface); border: 1.5px solid var(--line); border-radius: var(--round); }
.rows.rows > li + li { border-top: 1.5px solid var(--line); }
.rows.rows > li > button:last-child { position: relative; margin-left: .75rem; }
.rows.rows > li > button:last-child::before { content: ""; position: absolute; left: -1.3rem; top: -1.6rem; bottom: -1.6rem; border-left: 2px dashed var(--quiet); }
.rows.rows > li { overflow: clip; }` },
  { id: "tagged", idea: "a thick band of color at the left edge, like a label on a drawer", round: 0, css: `.rows.rows > li, .panel { border-left: 8px solid var(--brand); }
.rows.rows > li:nth-child(even) { border-left-color: var(--action); }
button, .action { text-transform: uppercase; letter-spacing: .05em; font-size: .92rem; }` },
  { id: "squared", idea: "a page from a ledger book: a double rule down the left side, and straight corners", round: 0, css: `body { background-image: linear-gradient(90deg, transparent 10px, var(--quiet) 10px 11px, transparent 11px 14px, var(--quiet) 14px 15px, transparent 15px); }
.rows, .panel, dialog { border: 1.5px solid var(--quiet); }
.quiet, .body > p { background: var(--ground); }` },
  { id: "keys", idea: "keys to press: every button has a thick lower edge and goes down with the finger", round: 12, css: `button:not(.plain, .quiet), .action { box-shadow: 0 4px 0 color-mix(in srgb, currentColor 45%, var(--ground)); }
button:not(.plain, .quiet):active { translate: 0 3px; box-shadow: 0 1px 0 currentColor; }
.rows, .panel { border-width: 1px 1px 5px; }` },
  { id: "pills", idea: "everything a finger touches is fully round, and each row is a pill of its own", round: 26, never: ["ledger", "finder", "drawer", "register", "stations"], css: `.rows { background: none; border: 0; display: grid; gap: .6rem; }
.rows.rows > li { background: var(--surface); border-radius: var(--round); }
.rows.rows > li + li { border-top: 0; }
button, .action { border-radius: 99px; padding-inline: 1.5rem; }
input, select, textarea { border-radius: 22px; padding-inline: 1.1rem; }` },
  { id: "outlined", idea: "lines only: nothing is filled but the one main action", round: 10, css: `.rows, .panel { background: none; border: 1.5px solid var(--ink); }
.rows.rows > li + li { border-top: 1.5px solid var(--ink); }
h1 { text-decoration: underline; text-decoration-thickness: .09em; text-underline-offset: .16em; }` },
  { id: "striped", idea: "every second row on a tint, no lines, and a striped edge under the name", round: 6, never: ["cards", "stations"], css: `.rows { border: 0; }
.rows.rows > li + li { border-top: 0; }
.rows.rows > li:nth-child(even) { background: color-mix(in srgb, var(--brand) 9%, var(--surface)); }
.head::after { content: ""; display: block; height: 10px; margin-top: 1.1rem; background: repeating-linear-gradient(-45deg, currentColor 0 6px, transparent 6px 14px); }` },
  { id: "folder", idea: "folders: a colored tab stands on top of each block", round: 8, never: ["cards", "stations"], css: `.rows, .panel { position: relative; margin-top: 14px; border: 2px solid var(--brand); border-top-left-radius: 0; }
.rows::before, .panel::before { content: ""; position: absolute; left: -2px; top: -14px; width: 6.5rem; height: 14px; background: var(--brand); border-radius: var(--round) var(--round) 0 0; }` }
];

// A small repeatable random source, so a seed gives the same looks again.
function randomFrom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function parseThings(text) {
  return String(text || "").split(/[,;]/).map((part) => part.trim()).filter(Boolean).map((part) => {
    const match = /^(.*?)[\s:=(]*(#[0-9a-f]{6}|#[0-9a-f]{3})\)?$/i.exec(part);
    if (!match || !match[1].trim()) return { problem: part };
    const hex = match[2].length === 4 ? `#${[...match[2].slice(1)].map((c) => c + c).join("")}` : match[2];
    return { name: match[1].trim(), hex: hex.toLowerCase(), color: toLch(hex) };
  });
}

// Linen, plaster, oat: a pale thing has a hue too. When too few things carry a color, theirs is made stronger, so that
// nobody has to name others and run this again. Grey and purple-blue stay out.
function strengthened(things) {
  const usable = (thing) => thing.problem || (thing.color.C >= 0.045 && !isPurpleBlue(thing.color));
  if (things.filter(usable).length >= 2) return things;
  return things.map((thing) => {
    if (usable(thing) || thing.color.C < 0.006 || isPurpleBlue({ ...thing.color, C: 0.1 })) return thing;
    const hex = toHex(Math.min(thing.color.L, 0.72), 0.09, thing.color.H);
    return { ...thing, hex, color: toLch(hex) };
  });
}

function problemWith(things) {
  const bad = things.find((thing) => thing.problem);
  if (bad) return `"${bad.problem}" needs a name and a hex color, like "rubber mat #1F6F78".`;
  if (things.length < 3) return `${things.length} thing(s) given; name 3 or 4 real things from the subject.`;
  const usable = things.filter((thing) => thing.color.C >= 0.045 && !isPurpleBlue(thing.color));
  if (usable.length < 2) return "Fewer than two things have a color that can fill a page (greys, creams and purple-blue cannot). Name others: what people there touch, wear, eat or stand on.";
  if (usable.every((thing) => isYellowish(thing.color))) return "Every thing is yellow, orange or brown. Add one that is green, blue, red or pink.";
  if (!usable.some((a) => usable.some((b) => hueGap(a.color.H, b.color.H) >= 40))) return "The colors are all close to each other. Swap one for a thing of a different color.";
  return null;
}

function makeLook(thing, ground, others, type, layout) {
  const bg = GROUNDS[ground](thing.color);
  const ink = readable(bg, thing.color.H, 0.05, 7);
  const byGap = [...others].sort((a, b) => hueGap(b.color.H, thing.color.H) - hueGap(a.color.H, thing.color.H));
  const picks = (against, min, most, skip) => byGap.filter((item) => item !== skip && item.color.C >= 0.045).map((item) => ({ item, hex: standOut(item.color, against, min, most) })).find((pick) => pick.hex);
  const first = picks([bg], 3, 0.14); // moved further than this, a color stops being the thing's own; the ink is the better button
  const action = first ? first.hex : ink;
  // On a pale ground the big blocks are strong; on the others they only need to part from it and from the button.
  const wanted = ground === "tinted" ? [2.6, 1.6, 1.25] : [1.8, 1.25];
  const other = wanted.map((min) => picks([bg], min, 0.3, first && first.item)).find(Boolean);
  const block = other ? other.hex : toHex(toLch(bg).L + (luminance(bg) > 0.18 ? -0.12 : 0.14), toLch(bg).C, thing.color.H);
  const inkOn = (hex) => readable(hex, toLch(hex).H, 0.04, 4.5);
  return {
    thing: thing.name, ground, type: type.name, layout: layout.id, idea: layout.idea,
    colors: { ground: bg, ink, action, "action-ink": inkOn(action), block, "block-ink": inkOn(block), good: readable(bg, 150, 0.12, 4.5), bad: readable(bg, 27, 0.16, 4.5) }
  };
}

// The page palette: neutrals carry a little of the thing's hue; full color is kept for one block and the buttons.
function makePageLook(thing, ground, others, type, layout, mood, make = MAKES[0]) {
  const { H } = thing.color;
  const deep = ground === "deep";
  const [paleL, paleC] = MOODS[mood].pale;
  const [deepL, deepC] = MOODS[mood].deep;
  const bg = deep ? toHex(deepL, deepC, H) : ground === "pale" ? toHex(paleL, paleC, H) : toHex(0.975, isYellowish(thing.color) ? 0.002 : 0.008, H);
  const surface = deep ? toHex(deepL + 0.07, deepC, H) : toHex(0.995, 0.003, H);
  const byGap = [...others].filter((item) => item.color.C >= 0.045 && !isPurpleBlue(item.color)).sort((a, b) => hueGap(b.color.H, H) - hueGap(a.color.H, H));
  const full = (color) => (isYellowish(color) ? toHex(0.8, Math.max(0.13, color.C), color.H) : toHex(deep ? 0.42 : Math.min(0.5, Math.max(0.38, color.L)), Math.max(0.09, color.C), color.H));
  // Calm is one hue and a button color; bold brings a second thing in as the block.
  const brandOf = ground === "band" || mood === "calm" ? thing : byGap[byGap.length - 1] || thing;
  const brand = full(brandOf.color);
  const both = (hue, chroma, start, step, min) => {
    for (let L = start; L > 0.1 && L < 0.99; L += step) {
      const hex = toHex(L, chroma, hue);
      if (contrast(hex, bg) >= min && contrast(hex, surface) >= min) return hex;
    }
    return deep ? "#ffffff" : "#000000";
  };
  const [from, step] = deep ? [0.72, 0.01] : [0.58, -0.01];
  // A yellow dark enough to be a button on a pale page is mud, so there the next thing is asked.
  const able = byGap.filter((item) => deep || !isYellowish(item.color));
  const actor = able.find((item) => item !== brandOf) || able[0] || (deep || !isYellowish(thing.color) ? thing : null);
  const ink = deep ? toHex(0.96, 0.015, H) : toHex(0.23, 0.035, H);
  const action = actor ? both(actor.color.H, Math.max(0.12, Math.min(0.19, actor.color.C)), from, step, 4.5) : ink;
  const inkOn = (hex) => (contrast("#ffffff", hex) >= 4.5 ? "#ffffff" : toHex(0.2, 0.04, toLch(hex).H));
  return {
    thing: thing.name, ground, mood, type: type.name, layout: layout.id, idea: layout.idea, make: make.id, made: make.idea, round: make.round ?? type.round,
    colors: {
      ground: bg, surface, ink, quiet: both(H, 0.03, deep ? 0.74 : 0.5, step, 4.5), line: deep ? toHex(deepL + 0.17, deepC, H) : toHex(ground === "pale" ? paleL - 0.08 : 0.89, 0.025, H),
      brand, "brand-ink": inkOn(brand), action, "action-ink": inkOn(action), good: both(150, 0.12, from, step, 4.5), bad: both(27, 0.17, from, step, 4.5)
    }
  };
}

function makePageLooks(things, kind, seed, mood, task) {
  const random = randomFrom(seed);
  const usable = shuffled(things.filter((thing) => thing.color.C >= 0.045 && !isPurpleBlue(thing.color)), random);
  const cool = usable.filter((thing) => !isYellowish(thing.color));
  const types = shuffled(PAGE_TYPES[mood], random);
  const layouts = shuffled((kind === "page" && TASKS[task]) || LAYOUTS[kind], random);
  const makes = shuffled(MAKES, random);
  const makeFor = (layout) => makes.splice(makes.findIndex((make) => !(make.never || []).includes(layout.id)), 1)[0];
  // The band takes a thing the two tinted grounds leave over: that is where a yellow or a brick is at its best.
  const from = { pale: cool[0], deep: cool[1 % cool.length] };
  from.band = usable.find((thing) => thing !== from.pale && thing !== from.deep) || usable.find((thing) => thing !== from.pale) || usable[0];
  return shuffled(Object.keys(from), random).map((ground, i) => makePageLook(from[ground], ground, things.filter((item) => item !== from[ground]), types[i], layouts[i], mood, makeFor(layouts[i])));
}

function makeLooks(things, kind, seed, mood = "calm", task = "") {
  if (kind !== "scene") return makePageLooks(things, kind, seed, mood, task);
  const random = randomFrom(seed);
  const usable = shuffled(things.filter((thing) => thing.color.C >= 0.045 && !isPurpleBlue(thing.color)), random);
  const types = shuffled(TYPES, random).filter((type, i, all) => all.findIndex((other) => other.file === type.file) === i);
  const layouts = shuffled(LAYOUTS[kind], random);
  const grounds = shuffled(Object.keys(GROUNDS), random);
  // A deep yellow, orange or brick is brown, so the deep ground goes to a thing of another color when there is one.
  const deepAt = grounds.indexOf("deep") % usable.length;
  const cooler = usable.findIndex((thing) => thing.color.H < 25 || thing.color.H > 115);
  if (cooler !== -1 && usable[deepAt].color.H >= 25 && usable[deepAt].color.H <= 115) [usable[deepAt], usable[cooler]] = [usable[cooler], usable[deepAt]];
  return grounds.map((ground, i) => {
    const thing = usable[i % usable.length];
    return makeLook(thing, ground, things.filter((item) => item !== thing), types[i], layouts[i]);
  });
}

// ---------- the files a look turns into ----------
const typeOf = (look) => (look.mood ? PAGE_TYPES[look.mood] : TYPES).find((type) => type.name === look.type);

function fontFace(family, file, folder) {
  const range = file === "anybody" ? "font-weight: 100 900; font-stretch: 50% 150%;" : file === "gabarito" ? "font-weight: 400 900;" : file === "familjen-grotesk" ? "font-weight: 400 700;" : file === "caprasimo" ? "font-weight: 400;" : "font-weight: 800;";
  return `@font-face { font-family: "${family}"; src: url("${folder}/${file}.woff2") format("woff2"); ${range} font-display: swap; }`;
}

function lookCss(look) {
  const type = typeOf(look);
  const colors = Object.entries(look.mood ? { ...look.colors, head: look.colors[look.ground === "band" ? "brand" : "ground"], "head-ink": look.colors[look.ground === "band" ? "brand-ink" : "ink"] } : look.colors).map(([name, hex]) => `  --${name}: ${hex};`).join("\n");
  return `/* Look from uca-look: ground from "${look.thing.replace(/\*\//g, "")}". Change colors here, not in the pages. */
${fontFace(type.family, type.file, "fonts")}
${type.file === BODY.file ? "" : `${fontFace(BODY.family, BODY.file, "fonts")}\n`}:root {
${colors}
  --display: "${type.family}", "Arial Black", sans-serif;
  --text: "${BODY.family}", "Trebuchet MS", sans-serif;
  --type-size: ${type.size};${look.mood ? `\n  --round: ${look.round}px;\n  --page: ${WIDTH[look.layout] || 60}rem; /* width of the content, title and lists alike */` : ""}
}
*, *::before, *::after { box-sizing: border-box; }
${look.mood ? pageBase(type) : sceneBase(type)}
/* Layout "${look.layout}": ${look.idea} */
${LAYOUT_CSS[look.layout] || SCENE_CSS}
${look.make && look.make !== "plain" ? `/* Made "${look.make}": ${look.made} */\n${MAKES.find((make) => make.id === look.make).css}\n` : ""}`;
}

const sceneBase = (type) => `body { margin: 0; background: var(--ground); color: var(--ink); font: 1.0625rem/1.4 var(--text); }
p { margin: .3em 0 0; }
h1, h2, .display { margin: 0; font-family: var(--display); ${type.css} }
h2 { font-size: calc(clamp(1.5rem, 2.4vw, 2.1rem) * var(--type-size)); }
button, .action { background: var(--action); color: var(--action-ink); font: 700 1.05rem var(--text); border: 0; min-height: 44px; padding: .7rem 1.2rem; cursor: pointer; }
.block { background: var(--block); color: var(--block-ink); --good: var(--block-ink); --bad: var(--block-ink); }
.block button { background: var(--block-ink); color: var(--block); }
:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
`;

// Everything a small product needs, so its pages add little CSS of their own.
const pageBase = (type) => `body { margin: 0; background: var(--ground); color: var(--ink); font: 1.0625rem/1.5 var(--text); font-variant-numeric: tabular-nums; }
h1, h2, h3, .display { margin: 0; font-family: var(--display); ${type.css} text-wrap: balance; overflow-wrap: anywhere; }
h1 { font-size: ${BIG(2, 4, 3.1)}; }
h2 { font-size: calc(1.3rem * var(--type-size)); }
p { margin: .2em 0 0; }
.quiet { color: var(--quiet); }
.good { color: var(--good); }
.bad { color: var(--bad); }
button, .action { background: var(--action); color: var(--action-ink); font: 600 1rem/1.2 var(--text); border: 1.5px solid var(--action); border-radius: calc(var(--round) * .7); min-height: 44px; padding: .6rem 1.15rem; cursor: pointer; }
button:is(.plain, .quiet) { background: none; color: inherit; border-color: currentColor; }
a { color: inherit; }
:where(body:has(button.main)) button:not(:where(.main, nav *)) { background: none; color: var(--action); }
button:disabled { background: none; color: var(--quiet); border-color: var(--line); cursor: default; }
label { display: grid; gap: .3rem; font-weight: 600; }
input, select, textarea { width: 100%; min-height: 44px; font: inherit; font-weight: 400; color: var(--ink); background: var(--surface); border: 1.5px solid var(--quiet); border-radius: calc(var(--round) * .7); padding: .5rem .8rem; }
input:is([type=checkbox], [type=radio]) { width: 1.4rem; min-height: 1.4rem; padding: 0; accent-color: var(--action); }
form { display: grid; gap: 1rem; }
[hidden] { display: none !important; }
dialog, .panel { background: var(--surface); color: var(--ink); border: 1px solid var(--line); border-radius: var(--round); padding: 1.5rem; }
.side { background: var(--brand); color: var(--brand-ink); }
:is(.side, .head) > * { max-width: 100%; }
.side :is(button, .action) { background: var(--brand-ink); color: var(--brand); border-color: var(--brand-ink); }
:is(.side, .head) button:is(.plain, .quiet) { background: none; color: inherit; border-color: currentColor; }
.side :is(.quiet, .good, .bad) { color: inherit; }
.figure { margin: 0; }
.figure b { display: block; font: 1rem/1 var(--display); ${type.css} font-size: calc(2.6rem * var(--type-size)); }
.head { background: var(--head); color: var(--head-ink); padding: clamp(1.5rem, 4vw, 3rem) max(1.25rem, calc((100% - var(--page)) / 2)) clamp(1.25rem, 3vw, 2.25rem); }
.body { padding: 1.5rem max(1.25rem, calc((100% - var(--page)) / 2)) 4rem; display: grid; gap: 1.5rem; }
.rows { list-style: none; margin: 0; padding: 0; background: var(--surface); border: 1px solid var(--line); border-radius: var(--round); }
.rows > li { padding: 1.1rem clamp(1.1rem, 2.5vw, 1.75rem); display: grid; gap: .4rem 1.75rem; grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
.rows > li > :is(.actions, div:has(> button + button)) { display: flex; flex-wrap: wrap; gap: .5rem; }
@media (max-width: 759px) { .rows > li > :is(.actions, div:has(> button + button)) { grid-column: 1 / -1; } }
.rows > li + li { border-top: 1px solid var(--line); }
/* One main action: filled (class "main"). Beside it every other button is an outline; without it, the row that matters now has it. */
.rows button:not(.main) { background: none; color: var(--action); }
body:not(:has(button.main)) .rows > .now button { background: var(--action); color: var(--action-ink); }
.head button:not(.plain, .quiet) { background: var(--head-ink); color: var(--head); border-color: var(--head-ink); justify-self: start; margin-top: 1rem; }
nav { display: flex; flex-wrap: wrap; gap: .5rem; }
nav :is(a, button) { background: none; color: inherit; border: 1.5px solid transparent; min-height: 44px; padding: .55rem .9rem; font-weight: 600; text-decoration: none; }
nav :is([aria-current], [aria-selected=true], [aria-pressed=true]) { border-color: currentColor; text-decoration: underline; text-underline-offset: .25em; }
.notice { position: fixed; z-index: 9; inset: auto 1rem 1rem; max-width: 34rem; margin: 0 auto; padding: .9rem 1.15rem; background: var(--surface); color: var(--ink); border: 2px solid currentColor; border-radius: var(--round); font-weight: 600; }
.notice:empty { display: none; }
:focus-visible { outline: 3px solid var(--action); outline-offset: 3px; }
:is(.side, .head) :focus-visible { outline-color: currentColor; }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }`;

// Each layout as working CSS and a starter page with the product's own rows, so it arrives built, not described. The
// CSS is phone first; the wide arrangement starts at 760px.
const BIG = (min, vw, max) => `calc(clamp(${min}rem, ${vw}vw, ${max}rem) * var(--type-size))`;
// A close table that turns into plain rows on a phone: what people compare stands under each other.
const TABLE = (name) => `.seek { display: grid; gap: 1rem; }
.${name} table { width: 100%; border-collapse: collapse; background: var(--surface); }
.${name} th { text-align: left; font-size: .9rem; color: var(--quiet); font-weight: 600; }
.${name} :is(td, th) { padding: .6rem .9rem; border-bottom: 1px solid var(--line); vertical-align: baseline; }
.${name} td:first-child { font-weight: 600; }
.${name} td button { background: none; color: var(--action); padding-block: .35rem; }
.${name} :is(td, th).number { text-align: right; }
@media (max-width: 759px) { .${name} thead { display: none; } .${name} tr { display: flex; flex-wrap: wrap; gap: 0 1rem; padding: .6rem .9rem; border-bottom: 1px solid var(--line); } .${name} td { padding: 0; border: 0; color: var(--quiet); } .${name} td:first-child { flex: 1 0 100%; color: var(--ink); } }`;
const LAYOUT_CSS = {
  agenda: `.agenda .when { grid-column: 1 / -1; font-weight: 600; color: var(--quiet); }
.agenda > .now { padding-block: 1.75rem; }
.agenda > .now h2 { font-size: calc(1.9rem * var(--type-size)); }
.agenda > .now .when { color: var(--ink); }
.agenda > li:not(.now) button { background: none; color: var(--action); }
@media (min-width: 760px) { .agenda > li { grid-template-columns: 11rem minmax(0, 1fr) auto; } .agenda .when { grid-column: auto; font-size: 1.15rem; } }`,
  split: `.split > .side { padding: clamp(1.5rem, 4vw, 3rem) clamp(1.25rem, 3vw, 2.75rem); display: grid; gap: 1.25rem; align-content: start; justify-items: start; }
.split > .body { padding: clamp(1.25rem, 4vw, 3rem) clamp(1.25rem, 4vw, 3.5rem) 4rem; align-content: start; }
.split > .body > * { width: 100%; max-width: 52rem; }
@media (min-width: 760px) { .split { display: grid; grid-template-columns: minmax(17rem, 30%) minmax(0, 1fr); } .split > .side { position: sticky; top: 0; height: 100svh; overflow: auto; grid-template-rows: auto 1fr auto; } .split > .side > .figure { align-self: end; } }`,
  counted: `.counted > li > button { grid-row: 1; grid-column: 2; }
.dots { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
.dots > * { width: 15px; height: 15px; border-radius: 50%; border: 1.5px solid var(--action); }
.dots > .taken { background: var(--action); }
@media (min-width: 760px) { .counted > li { grid-template-columns: minmax(0, 1fr) minmax(0, 14rem) auto; } .dots { grid-column: auto; } .counted > li > button { grid-column: 3; } }`,
  ledger: `.ledger-bar { display: flex; flex-wrap: wrap; gap: .5rem 2rem; align-items: center; padding-block: 1rem; }
.ledger-bar h1 { margin-right: auto; font-size: calc(1.7rem * var(--type-size)); }
.ledger-bar .figure { display: flex; gap: .5rem; align-items: baseline; }
.ledger-bar .figure b { font-size: calc(1.8rem * var(--type-size)); }
.ledger-bar button.main { margin-top: 0; }
.ledger > li { padding-block: .55rem; }
.ledger h2 { font: 600 1.0625rem/1.4 var(--text); letter-spacing: 0; }
@media (min-width: 760px) { .ledger > li > div:first-child { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 14rem); gap: 1.5rem; align-items: baseline; } }`,
  lead: `.lead { background: var(--brand); color: var(--brand-ink); border-radius: var(--round); padding: clamp(1.4rem, 5vw, 3rem); display: grid; gap: .8rem; justify-items: start; }
.lead h2 { font-size: ${BIG(1.7, 4.4, 3.2)}; }
.lead button { background: var(--brand-ink); color: var(--brand); border-color: var(--brand-ink); }
@media (min-width: 760px) { .lead { grid-template-columns: minmax(0, 1fr) auto; align-items: end; } .lead > button { grid-column: 2; grid-row: 1 / span 2; } }`,
  cards: `.rows.cards { background: none; border: 0; box-shadow: none; display: grid; gap: 1rem; margin-top: 0; }
.rows.cards > li { background: var(--surface); border: 1px solid var(--line); border-radius: var(--round); grid-template-columns: minmax(0, 1fr); align-content: space-between; min-height: 9.5rem; }
.cards > li > button { justify-self: start; }
.cards > .now h2 { font-size: calc(1.9rem * var(--type-size)); }
@media (min-width: 760px) { .rows.cards { grid-template-columns: repeat(3, minmax(0, 1fr)); } .cards > .now { grid-column: span 2; } }`,
  index: `.index { counter-reset: row; }
.index > li { counter-increment: row; grid-template-columns: 2rem minmax(0, 1fr) auto; }
.index > li::before { content: counter(row); font: 1rem/1 var(--text); color: var(--quiet); }
@media (max-width: 759px) { .index > li > :is(.actions, div:has(> button + button)) { grid-column: 2 / -1; } }
@media (min-width: 760px) { .index > li { grid-template-columns: 5rem minmax(0, 1fr) auto; } .index > li::before { font-size: calc(2.8rem * var(--type-size)); } }`,
  turn: `.turn > .side { padding: clamp(1.5rem, 5vw, 3.5rem) clamp(1.25rem, 4vw, 3.5rem); display: grid; gap: 1.25rem; align-content: center; justify-items: start; }
.turn .side h1 { font: 600 1.1rem/1.3 var(--text); letter-spacing: 0; }
.turn .side h2 { font-size: ${BIG(2.4, 5, 4.2)}; }
.turn .side p { font-size: 1.2rem; }
.turn .side button.main { font-size: 1.25rem; min-height: 60px; padding-inline: 2rem; }
.turn > .body { align-content: start; }
.turn > .body > * { width: 100%; }
@media (min-width: 760px) { .turn { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); } .turn > .side { position: sticky; top: 0; height: 100svh; overflow: auto; } .turn > .body { padding: clamp(1.5rem, 4vw, 3.5rem) clamp(1.25rem, 3vw, 2.5rem); } }`,
  entry: `.entry { align-items: start; }
.entry > * { display: grid; gap: 1rem; }
.entry .panel button.main { min-height: 52px; font-size: 1.1rem; }
.entry .rows > li, .till .rows > li, .slip .rows > li { padding-block: .7rem; }
.entry .rows h2, .till .rows h2, .slip .rows h2 { font: 600 1.0625rem/1.4 var(--text); letter-spacing: 0; }
@media (min-width: 760px) { .entry { grid-template-columns: minmax(18rem, 2fr) minmax(0, 3fr); gap: 2rem; } .entry > .panel { position: sticky; top: 1.5rem; } }`,
  till: `.till > .line { display: grid; gap: .75rem; align-items: end; padding: 1.1rem; }
.till > .line button { min-height: 52px; }
.till .rows > li, .slip .rows > li { padding-block: .7rem; }
.till .rows h2, .slip .rows h2 { font: 600 1.0625rem/1.4 var(--text); letter-spacing: 0; }
@media (min-width: 760px) { .till > .line { grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); position: sticky; top: .75rem; z-index: 2; } .till > .line label:first-child { grid-column: span 2; } }`,
  slip: `.slip > .side { padding: clamp(1.25rem, 3vw, 2.5rem) clamp(1.25rem, 3vw, 2.25rem); display: grid; gap: 1.25rem; align-content: start; }
.slip .side h1 { font-size: calc(1.9rem * var(--type-size)); }
.slip .side :is(input, select, textarea) { border-color: transparent; }
.slip .side button.main { min-height: 52px; font-size: 1.1rem; }
.slip > .body { align-content: start; padding: clamp(1.25rem, 3vw, 2.5rem) clamp(1.25rem, 3vw, 2.5rem) 4rem; }
.slip > .body > * { width: 100%; max-width: 52rem; }
.slip .rows > li { padding-block: .7rem; }
.slip .rows h2 { font: 600 1.0625rem/1.4 var(--text); letter-spacing: 0; }
@media (min-width: 760px) { .slip { display: grid; grid-template-columns: minmax(19rem, 26rem) minmax(0, 1fr); } .slip > .side { position: sticky; top: 0; height: 100svh; overflow: auto; } }`,
  finder: `.finder > .seek input { min-height: 66px; font-size: 1.5rem; padding-inline: 1.25rem; border-width: 2px; }
${TABLE("finder")}`,
  drawer: `.drawer > .seek { align-content: start; }
${TABLE("drawer")}
@media (min-width: 760px) { .drawer { grid-template-columns: 15rem minmax(0, 1fr); gap: 2rem; } .drawer > .seek { position: sticky; top: 1.5rem; align-self: start; } }`,
  register: `.ledger-bar { display: flex; flex-wrap: wrap; gap: .75rem 2rem; align-items: center; padding-block: 1rem; }
.ledger-bar h1 { margin-right: auto; font-size: calc(1.7rem * var(--type-size)); }
.ledger-bar input { width: min(22rem, 100%); }
${TABLE("register")}`,
  wall: `.wall { min-height: 100svh; padding: clamp(1.25rem, 4vw, 4rem); display: grid; gap: clamp(1.25rem, 4vh, 3rem); grid-template-rows: auto 1fr auto; }
.wall h1 { font: 600 clamp(1.2rem, 2.2vw, 2rem)/1.2 var(--text); letter-spacing: 0; }
.wall .huge { align-self: center; margin: 0; font-size: clamp(1.3rem, 3vw, 2.6rem); line-height: 1.25; }
.wall .huge b { display: block; font-family: var(--display); ${"font-weight: 800;"} line-height: .9; font-size: calc(min(38vw, 46svh) * var(--type-size)); }
.wall .more, .tiles { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 1rem 4vw; font-size: clamp(1.1rem, 1.8vw, 1.7rem); }
.wall .more b { font-size: 1.9em; margin-right: .3em; }
@media (min-width: 760px) { .wall .more { justify-content: space-between; } }`,
  tiles: `.tiles { list-style: none; margin: 0; padding: 0; display: grid; gap: 1rem; }
.tiles > li { background: var(--surface); border: 1px solid var(--line); border-radius: var(--round); padding: clamp(1.1rem, 2.5vw, 2.25rem); font-size: clamp(1.1rem, 1.6vw, 1.5rem); display: grid; align-content: space-between; gap: .5rem; }
.tiles > .now { background: var(--brand); color: var(--brand-ink); border-color: var(--brand); }
.tiles b { font-family: var(--display); font-weight: 800; line-height: 1; font-size: calc(clamp(3.4rem, 8vw, 7rem) * var(--type-size)); }
@media (min-width: 760px) { .tiles { grid-template-columns: repeat(auto-fit, minmax(20rem, 1fr)); grid-auto-rows: minmax(34svh, auto); } }
@media (min-width: 1040px) { .tiles > .now { grid-column: span 2; } }`,
  meters: `.meters { list-style: none; margin: 0; padding: 0; display: grid; gap: clamp(.9rem, 2.5vh, 1.75rem); }
.meters > li { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: .35rem 1rem; align-items: baseline; font-size: clamp(1.15rem, 2vw, 1.9rem); font-weight: 600; }
.meters b { font-family: var(--display); font-size: 1.5em; line-height: 1; }
.meters .bar { grid-column: 1 / -1; height: clamp(1.4rem, 4.5vh, 3rem); background: var(--surface); border: 1px solid var(--line); border-radius: var(--round); overflow: clip; }
.meters .bar i { display: block; height: 100%; width: var(--part); background: var(--quiet); }
.meters > .now .bar i { background: var(--brand); }
@media (min-width: 760px) { .meters { padding-block: 1rem; } }`,
  reader: `.reader { font-size: 1.1875rem; line-height: 1.65; gap: 1.1rem; }
.reader h1 { font-size: ${BIG(2, 4, 2.9)}; }
.reader h2 { font-size: calc(1.5rem * var(--type-size)); margin-top: 1rem; }
.reader p { margin: 0; }
.reader .where { color: var(--quiet); font-size: 1rem; }
.reader button { justify-self: start; margin-top: 1rem; }
@media (min-width: 760px) { .reader { padding-top: 4rem; } }`,
  stations: `.stations { list-style: none; margin: 0; padding: 0; }
.stations > li { position: relative; padding: 0 0 1.5rem 3rem; display: grid; gap: .5rem; justify-items: start; }
.stations > li::before { content: ""; position: absolute; left: .2rem; top: .25rem; width: 1.4rem; height: 1.4rem; border: 2px solid var(--brand); border-radius: 50%; background: var(--ground); z-index: 1; }
.stations > .done::before { background: var(--brand); }
.stations > li:not(:last-child)::after { content: ""; position: absolute; left: calc(.9rem - 1px); top: .5rem; bottom: -.3rem; border-left: 2px solid var(--brand); }
.stations h2 { font: 600 1.15rem/1.6 var(--text); letter-spacing: 0; }
.stations > .now { font-size: 1.1875rem; line-height: 1.65; padding-bottom: 2.5rem; }
.stations > .now h2 { font-family: var(--display); font-size: calc(1.9rem * var(--type-size)); line-height: 1.15; }
@media (min-width: 760px) { .stations > li { padding-left: 4rem; } }`,
  chapter: `.chapter { align-items: start; }
.chapter > nav { flex-direction: column; align-items: stretch; gap: 0; }
.chapter > nav a { border-width: 0 0 0 4px; border-radius: 0; }
.chapter > article { display: grid; gap: 1.1rem; font-size: 1.1875rem; line-height: 1.65; }
.chapter > article p { margin: 0; }
.chapter > article button { justify-self: start; }
@media (max-width: 759px) { .chapter > nav a:not([aria-current]) { display: none; } }
@media (min-width: 760px) { .chapter { grid-template-columns: 15rem minmax(0, 42rem); gap: 3.5rem; } .chapter > nav { position: sticky; top: 1.5rem; } }`,
  stage: `.stage { min-height: 100svh; padding: 0 1.25rem 1.5rem; display: grid; gap: 1rem; grid-template-rows: auto 1fr auto; justify-items: center; align-items: center; }
.stage > * { width: min(100%, calc((100svh - 13rem) * var(--ratio))); min-width: min(100%, 20rem); }
.stage > .bar { justify-self: stretch; width: auto; margin-inline: -1.25rem; padding: .9rem max(1.25rem, calc((100% - var(--page)) / 2)); background: var(--head); color: var(--head-ink); display: flex; flex-wrap: wrap; gap: .25rem 1.75rem; align-items: baseline; }
.stage > .bar h1 { margin-right: auto; font-size: calc(1.9rem * var(--type-size)); }
.stage > .bar .figure { display: flex; gap: .5rem; align-items: baseline; }
.stage > .bar .figure b { order: 1; font-size: calc(1.5rem * var(--type-size)); }`,
  desk: `.desk > .body { padding: 1.25rem; grid-template-columns: minmax(0, 1fr); align-content: center; justify-items: center; }
.desk .board { width: min(100%, calc((100svh - 3rem) * var(--ratio))); }
.desk > .side { padding: 1.25rem clamp(1.25rem, 3vw, 2.5rem); display: flex; flex-wrap: wrap; gap: 1rem 2rem; align-items: center; }
@media (min-width: 760px) { .desk { display: grid; grid-template-columns: minmax(0, 1fr) minmax(16rem, 24%); min-height: 100svh; } .desk > .side { order: 1; padding-block: 2.5rem; flex-direction: column; align-items: start; } .desk > .side > .tools { margin-top: auto; } }
@media (max-width: 759px) { .desk h1 { width: 100%; font-size: calc(1.6rem * var(--type-size)); } .desk .figure b { font-size: calc(1.5rem * var(--type-size)); } .desk > .side { padding-block: 1rem; } }`,
  frame: `.frame { min-height: 100svh; padding: 1.25rem; display: grid; gap: 1rem 2.5rem; grid-template-columns: 1fr 1fr; align-content: center; }
.frame > :is(h1, .board, .tools) { grid-column: 1 / -1; justify-self: center; text-align: center; }
.frame > .board { width: min(100%, calc((100svh - 13rem) * var(--ratio))); border: 0; }
@media (min-width: 760px) { .frame { grid-template-columns: 1fr auto 1fr; align-items: center; } .frame > .board { grid-column: 2; grid-row: 2; width: min(60vw, calc((100svh - 13rem) * var(--ratio))); } .frame > .figure { grid-row: 2; } .frame > .figure:first-of-type { text-align: right; } }`
};
const BOARD_CSS = `
:root { --ratio: 1; --room: 11rem; } /* width divided by height of the board; height kept for what is above and below it */
.desk { --room: 3rem; }
main .board.board { display: block; aspect-ratio: var(--ratio); height: auto; max-height: calc(100svh - var(--room)); max-width: calc((100svh - var(--room)) * var(--ratio)); } /* a page rule cannot push it off the screen */
.board { background: var(--surface); border: 1px solid var(--line); border-radius: var(--round); }
.tools { display: flex; flex-wrap: wrap; gap: .75rem; }
@media (hover: hover) and (min-width: 760px) { .touch { display: none; } } /* controls only a touch screen needs */`;
for (const id of ["stage", "desk", "frame"]) LAYOUT_CSS[id] += BOARD_CSS;
// The class each layout is recognized by; a page without it left the layout.
// Room for the task: many columns need width, one thing at a time reads better narrow. In rem.
const WIDTH = { entry: 68, till: 60, slip: 76, finder: 64, drawer: 76, register: 80, tiles: 84, meters: 72, reader: 40, stations: 44, chapter: 68, ledger: 76, cards: 72, index: 64, lead: 50, agenda: 56 };
const SCENE_CSS = `.scene { position: relative; height: 100svh; overflow: hidden; }
.scene > svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.scene > h1 { position: absolute; margin: 0; left: 4vw; right: 4vw; bottom: 5vh; font-size: ${BIG(2.6, 11, 11)}; }`;

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const SCENES = {
  horizon: `<circle cx="680" cy="190" r="110" fill="var(--action)"/><path d="M0 330Q200 220 420 320T960 260V600H0Z" fill="var(--block)"/><path d="M0 460Q260 360 520 450T960 420V600H0Z" fill="var(--ink)"/>`,
  macro: `<circle cx="800" cy="300" r="460" fill="var(--block)"/><circle cx="830" cy="300" r="230" fill="var(--action)"/>`,
  crowd: Array.from({ length: 40 }, (_, i) => `<path transform="translate(${(i % 8) * 122 + 6} ${Math.floor(i / 8) * 122 + 6})" d="M0 55Q0 0 55 0H110V55Q110 110 55 110H0Z" fill="var(--${i === 13 ? "action" : "block"})"/>`).join(""),
  letters: `<path d="M-20 470L980 390V500L-20 580Z" fill="var(--action)"/>`,
  inside: `<path d="M0 0H960V600H0Z" fill="var(--ink)"/><path d="M60 600V380Q60 40 480 40T900 380V600Z" fill="var(--block)"/>`
};

// Where the name sits in each scene, so it never crosses two colors it cannot both be read on.
const SCENE_NAME = {
  horizon: "color:var(--ground);bottom:4vh",
  macro: "right:auto;bottom:auto;top:0;padding:4vh 3vw 3vh 4vw;left:0;background:var(--ground)",
  crowd: "right:auto;left:0;bottom:0;padding:3vh 4vw;background:var(--ground)",
  letters: "bottom:auto;top:5vh;font-size:calc(min(16vw, 32vh) * var(--type-size))",
  inside: "color:var(--block-ink);text-align:center;bottom:30vh"
};

function starterBody(look, state) {
  const rows = Array.from({ length: Math.max(4, Math.min(state.rows.length, 8)) }, (_, i) => state.rows[i % state.rows.length]);
  const name = escapeHtml(state.name);
  const words = (row, tag = "h2") => `<${tag}>${escapeHtml(row.title)}</${tag}>${row.note ? `<p>${escapeHtml(row.note)}</p>` : ""}`;
  const button = "<button>Go</button>";
  const list = (cls, items, each) => `<ul class="${cls}">\n${items.map((row, i) => `  ${each(row, i)}`).join("\n")}\n</ul>`;
  const main = '<button class="main">The main action</button>';
  const head = `<header class="head"><h1>${name}</h1><p>One line that says what to do here.</p>${main}</header>`;
  const figures = '<p class="figure"><b>12</b> Now</p>\n<p class="figure"><b>48</b> Best</p>';
  const tools = (cls = "") => `<div class="tools"><button${cls}>Go</button></div>`;
  const fields = '<label>What <input name="what" autofocus></label><label>How much <input name="much"></label>';
  const seek = '<label>Find <input type="search" name="find" autofocus></label>';
  const table = `<table><thead><tr><th>Name</th><th>What to compare</th><th></th></tr></thead><tbody>\n${rows.map((row) => `<tr><td>${escapeHtml(row.title)}</td><td>${escapeHtml(row.note)}</td><td class="number">${button}</td></tr>`).join("\n")}\n</tbody></table>`;
  switch (look.layout) {
    case "agenda": return `${head}\n<main class="body">\n${list("rows agenda", rows, (row, i) => `<li${i ? "" : ' class="now"'}><span class="when">${escapeHtml(row.note || row.title)}</span><div><h2>${escapeHtml(row.title)}</h2></div>${button}</li>`)}\n</main>`;
    case "split": return `<div class="split">\n<header class="side"><h1>${name}</h1><p>One line that says what to do here.</p><p class="figure"><b>${rows.length}</b> The number that matters</p>${main}</header>\n<main class="body">\n${list("rows", rows, (row) => `<li><div>${words(row)}</div>${button}</li>`)}\n</main>\n</div>`;
    case "counted": return `${head}\n<main class="body">\n${list("rows counted", rows, (row, i) => `<li><div>${words(row)}</div><div class="dots" role="img" aria-label="${Math.max(1, 8 - i * 2)} of 10">${Array.from({ length: 10 }, (_, n) => `<i${n < Math.max(1, 8 - i * 2) ? ' class="taken"' : ""}></i>`).join("")}</div>${button}</li>`)}\n</main>`;
    case "ledger": return `<header class="head ledger-bar"><h1>${name}</h1><p class="figure"><b>${rows.length}</b> The number that matters</p>${main}</header>\n<main class="body">\n${list("rows ledger", rows, (row) => `<li><div>${words(row)}</div>${button}</li>`)}\n</main>`;
    case "lead": return `<header class="head"><h1>${name}</h1><p>One line that says what to do here.</p></header>\n<main class="body">\n<section class="lead"><div>${words(rows[0])}</div>${main}</section>\n${list("rows", rows.slice(1), (row) => `<li><div>${words(row)}</div>${button}</li>`)}\n</main>`;
    case "cards": return `${head}\n<main class="body">\n${list("rows cards", rows, (row, i) => `<li${i ? "" : ' class="now"'}><div>${words(row)}</div>${button}</li>`)}\n</main>`;
    case "index": return `${head}\n<main class="body">\n${list("rows index", rows, (row) => `<li><div>${words(row)}</div>${button}</li>`)}\n</main>`;
    case "turn": return `<main class="turn">\n<section class="side"><h1>${name}</h1><div>${words(rows[0])}</div>${main}</section>\n<section class="body"><h2>Then</h2>\n${list("rows", rows.slice(1), (row) => `<li><div>${words(row)}</div></li>`)}\n</section>\n</main>`;
    case "entry": return `<header class="head"><h1>${name}</h1></header>\n<main class="body entry">\n<form class="panel">${fields}${main}</form>\n<section><h2>Last entries</h2>\n${list("rows", rows, (row) => `<li><div>${words(row)}</div>${button}</li>`)}\n</section>\n</main>`;
    case "till": return `<header class="head"><h1>${name}</h1></header>\n<main class="body till">\n<form class="panel line">${fields}${main}</form>\n${list("rows", rows, (row) => `<li><div>${words(row)}</div>${button}</li>`)}\n</main>`;
    case "slip": return `<main class="slip">\n<section class="side"><h1>${name}</h1><form>${fields}${main}</form></section>\n<section class="body"><h2>Last entries</h2>\n${list("rows", rows, (row) => `<li><div>${words(row)}</div>${button}</li>`)}\n</section>\n</main>`;
    case "finder": return `<header class="head"><h1>${name}</h1></header>\n<main class="body finder">\n<form class="seek" role="search">${seek}</form>\n${table}\n</main>`;
    case "drawer": return `<header class="head"><h1>${name}</h1></header>\n<main class="body drawer">\n<form class="seek" role="search">${seek}<label>Kind <select name="kind"><option>All</option></select></label></form>\n${table}\n</main>`;
    case "register": return `<header class="head ledger-bar"><h1>${name}</h1><input type="search" aria-label="Find" placeholder="Find"></header>\n<main class="body register">\n${table}\n</main>`;
    case "wall": return `<main class="wall">\n<h1>${name}</h1>\n<p class="huge"><b>12</b> what the number counts</p>\n<ul class="more">${rows.slice(0, 3).map((row, i) => `<li><b>${i + 3}</b>${escapeHtml(row.title)}</li>`).join("")}</ul>\n</main>`;
    case "tiles": return `<header class="head"><h1>${name}</h1></header>\n<main class="body">\n${list("tiles", rows.slice(0, 6), (row, i) => `<li${i ? "" : ' class="now"'}><b>${i * 3 + 4}</b>${escapeHtml(row.title)}</li>`)}\n</main>`;
    case "meters": return `<header class="head"><h1>${name}</h1></header>\n<main class="body">\n${list("meters", rows, (row, i) => `<li${i ? "" : ' class="now"'}><span>${escapeHtml(row.title)}</span><b>${90 - i * 12}%</b><span class="bar"><i style="--part: ${90 - i * 12}%"></i></span></li>`)}\n</main>`;
    case "reader": return `<main class="body reader">\n<p class="where">Part 1 of ${rows.length}</p>\n<h1>${escapeHtml(rows[0].title)}</h1>\n<p>The first thought in plain words, then the example that runs through all parts.</p>\n<button class="main">Next part</button>\n</main>`;
    case "stations": return `<header class="head"><h1>${name}</h1><p>One line that says what you can do at the end.</p></header>\n<main class="body">\n${list("stations", rows, (row, i) => `<li${i > 1 ? "" : ` class="${i ? "now" : "done"}"`}><h2>${escapeHtml(row.title)}</h2>${i === 1 ? "<p>The open part, with room to read.</p>" + main : ""}</li>`)}\n</main>`;
    case "chapter": return `<header class="head"><h1>${name}</h1></header>\n<main class="body chapter">\n<nav aria-label="Parts">${rows.map((row, i) => `<a href="#${i + 1}"${i ? "" : ' aria-current="true"'}>${escapeHtml(row.title)}</a>`).join("")}</nav>\n<article><h2>${escapeHtml(rows[0].title)}</h2><p>One thought to a screen, with its example.</p>${main}</article>\n</main>`;
    case "stage": return `<main class="stage">\n<header class="bar"><h1>${name}</h1>${figures}</header>\n<canvas class="board"></canvas>\n${tools()}\n</main>`;
    case "desk": return `<main class="desk">\n<div class="side"><h1>${name}</h1>${figures}\n${tools()}</div>\n<div class="body"><canvas class="board"></canvas></div>\n</main>`;
    case "frame": return `<main class="frame side">\n<h1>${name}</h1>\n${figures}\n<canvas class="board"></canvas>\n${tools()}\n</main>`;
    default: return `<main class="scene">\n<svg viewBox="0 0 960 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[look.layout]}</svg>\n<h1${SCENE_NAME[look.layout] ? ` style="${SCENE_NAME[look.layout]}"` : ""}>${name}</h1>\n</main>`;
  }
}

function starterPage(look, state, css) {
  return `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(state.name)}</title>\n<link rel="stylesheet" href="${css}"></head>\n<body>\n${starterBody(look, state)}${PAGE_IDS.has(look.layout) && !["wall", "tiles", "meters"].includes(look.layout) ? '\n<p class="notice" role="status"></p>' : ""}\n</body>\n</html>\n`;
}

function previewHtml(state) {
  const panels = state.looks.map((look, i) => `<section><h2>Look ${i + 1}: ${escapeHtml(look.thing)}, ${escapeHtml(look.type)}</h2><p>${escapeHtml(look.idea)}</p><div><iframe title="Look ${i + 1}, laptop" src="look-${i + 1}.html" width="1120" height="700"></iframe><iframe title="Look ${i + 1}, phone" src="look-${i + 1}.html" width="360" height="700"></iframe></div></section>`).join("\n");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Three looks for ${escapeHtml(state.name)}</title>
<style>${fontFace(BODY.family, BODY.file, "fonts")}
body{margin:0;padding:24px;background:#777;color:#fff;font:18px/1.4 "${BODY.family}",sans-serif}section{margin:0 0 48px}h2{font-size:20px;margin:0}p{margin:4px 0 12px}div{display:flex;gap:20px;overflow-x:auto}iframe{border:0;flex:none}</style>
<p>Three starting points: color, type and arrangement, not the finished page. Say which one you want, or what to change.</p>
${panels}</html>\n`;
}

function copyFonts(files, folder) {
  fs.mkdirSync(folder, { recursive: true });
  for (const name of [...files.map((file) => `${file}.woff2`), "OFL.txt"]) fs.copyFileSync(path.join(FONTS, name), path.join(folder, name));
}

function options(argv) {
  const known = new Set(["--name", "--things", "--rows", "--kind", "--mood", "--task", "--seed", "--pick", "--out"]);
  const found = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!known.has(argv[i]) || argv[i + 1] === undefined) return null;
    found[argv[i].slice(2)] = argv[i + 1];
  }
  return found;
}

const USAGE = `Usage: node scripts/uca-look.cjs --name "<product>" --things "<thing> #hex, <thing> #hex, <thing> #hex" [--rows "<title>, <when or how much>; ..."] [--kind page|board|scene] [--mood calm|bold] [--task queue|enter|find|watch|learn] [--out <folder of the page>]
       node scripts/uca-look.cjs --pick <1-3> --out <folder of the page>
With --out: the first look at once, as look.css and fonts. Without: three looks from the subject's own things, with a
preview; then --pick writes the picked one.`;

function pick(found, root, io) {
  const file = path.join(root, WORK, "looks.json");
  if (!fs.existsSync(file)) {
    io.err("No looks yet: run it with --name and --things first.");
    return 1;
  }
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  const look = state.looks[Number(found.pick) - 1];
  if (!look) {
    io.err(`--pick takes 1 to ${state.looks.length}.`);
    return 2;
  }
  const out = path.resolve(root, found.out || ".");
  copyFonts([typeOf(look).file, BODY.file], path.join(out, "fonts"));
  fs.writeFileSync(path.join(out, "look.css"), lookCss(look));
  const page = path.join(out, "index.html");
  // One command for the whole look prints the page instead of writing it: several hosts refuse to write over a file the
  // model has not read, which cost a call of its own.
  const started = !found.once && !fs.existsSync(page);
  if (started) fs.writeFileSync(page, starterPage(look, state, "look.css"));
  fs.writeFileSync(path.join(root, WORK, "picked.json"), `${JSON.stringify(look, null, 2)}\n`);
  const shown = path.relative(root, path.join(out, "look.css")).split(path.sep).join("/");
  io.out(`Wrote ${shown} (colors, type and the "${look.layout}" layout) and fonts/ beside it. Variables: ${Object.keys(look.colors).map((name) => `--${name}`).join(", ")}, --display, --text${look.mood ? ", --round, --page" : ""}; add no other color.${look.mood ? `\nIt also styles forms, messages (.good, .bad, .quiet), .panel, dialog and .rows: write only the CSS that is missing. Full color stays in one place (.side or .head). Change the content width with --page, so titles and lists stay on one edge.${state.kind === "board" ? " Give on-screen direction keys the class touch: they are hidden where there is a mouse and room, and the board keeps the window." : ""}` : ""}
Layout: ${look.idea}${look.made ? `\nMade: ${look.made}. That is the one strong idea; keep the rest calm.` : ""}
The first glance answers five things: where am I (the name; the open tab has aria-current), what is this (one line), what matters most (one large number or row), what can I do next (${look.layout && ["wall", "tiles", "meters"].includes(look.layout) ? "nothing: a screen to look at from afar has no buttons, its settings are on another page" : "one filled button, the others outlines"}), what just happened (class "notice").
${found.once ? "Start the main screen from this page, real content in place of the samples." : started ? `Wrote ${path.posix.join(path.posix.dirname(shown), "index.html")}, a working start in this layout: edit it into the main screen, do not replace it.` : "There is an index.html already: move its main screen onto the markup below."} Keep its classes when a script renders the real data, so that look.css reaches it. The layout is a start, not a rule: change it where the task asks for another. If the layout cannot hold the main task, say so and arrange for the task.

${found.once ? starterPage(look, state, "look.css") : starterBody(look, state)}`);
  io.out(stepsHint(root));
  return 0;
}

// What a build asked for with calls of its own right after the pick: the folder, and a line per requirement for the
// steps file. The lines are printed, not written: several hosts refuse to write over a file the model has not read.
function stepsHint(root) {
  fs.mkdirSync(path.join(root, ".uca-workspace"), { recursive: true });
  const finish = path.join(__dirname, "uca-finish.cjs");
  const plan = path.join(root, ".uca", "chain", "plan.md");
  const wanted = fs.existsSync(finish) && fs.existsSync(plan) ? [...require(finish).requirements(fs.readFileSync(plan, "utf8"))] : [];
  const twice = (wanted.length && /same person twice\W+([^\n]{3,120})/i.exec(fs.readFileSync(plan, "utf8"))) || null;
  return `\nNode ${process.version}. Next, in one reply: .uca-workspace/steps.txt (the folder is there)${wanted.length ? ` with these lines, each followed by its steps, and the app's files:\n${wanted.map(([id, text]) => `# ${id} ${text}`).join("\n")}${twice ? `\nWhere the form is sent, send it once more as the same person: ${twice[1].trim()}` : ""}` : " and the app's files."}\nSteps lines: click <selector>; type <selector> <text>; upload <selector> <file>; press <key>; reload; open </path>; device <name> <width>; answer <text>; expect seen <text> (a message that is on screen); expect text [#id] <text>; expect visible <selector>; expect count <selector> <n>.`;
}

function run(argv, root = process.cwd(), io = { out: (text) => console.log(text), err: (text) => console.error(text) }) {
  if (argv.includes("--help")) {
    io.out(USAGE);
    return 0;
  }
  const found = options(argv);
  if (found && found.pick) return pick(found, root, io);
  const kind = (found && found.kind) || "page";
  const mood = (found && found.mood) || "calm";
  if (!found || !found.name || !found.things || !LAYOUTS[kind] || !MOODS[mood] || (found.task && !TASKS[found.task])) {
    io.err(USAGE);
    return 2;
  }
  const things = strengthened(parseThings(found.things));
  const problem = problemWith(things);
  if (problem) {
    io.err(problem);
    return 1;
  }
  const seed = found.seed === undefined ? require("node:crypto").randomInt(1, 1e6) : Number(found.seed);
  if (!Number.isInteger(seed)) {
    io.err("--seed takes a whole number.");
    return 2;
  }
  const rows = String(found.rows || found.name).split(";").map((text) => text.trim()).filter(Boolean).map((text) => {
    const [title, ...rest] = text.split(",");
    return { title: title.trim(), note: rest.join(",").trim() };
  });
  const state = { name: found.name, kind, seed, rows: rows.length ? rows : [{ title: found.name, note: "" }], looks: makeLooks(things, kind, seed, mood, found.task) };
  const work = path.join(root, WORK);
  if (found.out && kind !== "scene") {
    // The light path (v0.4.1): no choice of three, the first look goes straight to the page's folder.
    fs.mkdirSync(work, { recursive: true });
    fs.writeFileSync(path.join(work, "looks.json"), `${JSON.stringify(state, null, 2)}\n`);
    return pick({ pick: 1, out: found.out, once: true }, root, io);
  }
  copyFonts([...new Set([...state.looks.map((look) => typeOf(look).file), BODY.file])], path.join(work, "fonts"));
  fs.writeFileSync(path.join(work, "looks.json"), `${JSON.stringify(state, null, 2)}\n`);
  state.looks.forEach((look, i) => {
    fs.writeFileSync(path.join(work, `look-${i + 1}.css`), lookCss(look));
    fs.writeFileSync(path.join(work, `look-${i + 1}.html`), starterPage(look, state, `look-${i + 1}.css`));
  });
  fs.writeFileSync(path.join(work, "preview.html"), previewHtml(state));
  fs.mkdirSync(path.join(root, ".uca", "chain"), { recursive: true });
  state.looks.forEach((look, i) => io.out(`Look ${i + 1}: ${look.ground} ${look.thing} ground ${look.colors.ground}, buttons ${look.colors.action}, ${look.type}. ${look.idea}`));
  io.out(`Preview: ${WORK.split(path.sep).join("/")}/preview.html (seed ${seed}). Put the three, each with its layout, in the plan for the user to pick; no pick means look 1. Then: node scripts/uca-look.cjs --pick <n> --out <folder of the page>\nNode ${process.version}. The folder for .uca/chain/plan.md is there: write the plan, then check it.`);
  return 0;
}

if (require.main === module) process.exitCode = run(process.argv.slice(2));

module.exports = { strengthened, MAKES, GROUNDS, LAYOUTS, TASKS, PAGE_TYPES, TYPES, contrast, distance, isTrainedGround, lookCss, makeLooks, parseThings, problemWith, run, starterBody, starterPage, toLch };
