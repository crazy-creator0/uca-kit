#!/usr/bin/env node
"use strict";

// Turns three or four real things from the subject, each with its color, into three different looks, so the look does
// not come from the model's habits. Chance picks the ground, typeface and layout idea; the colors are computed from
// the things for contrast. No network, no packages. A user's own brand, reference or design system comes first: then
// this script is not needed.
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

// The grounds models fall back on: cream, off-white and white; near-black; purple-blue.
function isTrainedGround(hex) {
  const color = toLch(hex);
  return (color.L > 0.86 && color.C < 0.05) || (color.L < 0.26 && color.C < 0.05) || isPurpleBlue(color);
}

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
const BODY = { file: "familjen-grotesk", family: "Familjen Grotesk" };

const LAYOUTS = {
  page: [
    { id: "counted", idea: "Draw what runs out or adds up as that many shapes, one full-width band per item; the shapes are the control." },
    { id: "next", idea: "The next or current item fills two thirds of the screen at poster size with its action; the rest is a strip beside it." },
    { id: "axis", idea: "Time, distance or amount is an axis across the screen; items sit where they fall, sized by how long or how much." },
    { id: "place", idea: "The screen is a plan of the real place (floor, table, shelf, board); items sit where they are in life." },
    { id: "sentence", idea: "The main task is one large sentence the user completes, with the inputs inside it; the results answer below." },
    { id: "wall", idea: "Edge-to-edge tiles with no gaps, sized by importance; the biggest one holds the main action." }
  ],
  scene: [
    { id: "horizon", idea: "A scene fills the frame edge to edge in near, middle and far layers; the name stands inside it." },
    { id: "macro", idea: "One thing so close that it runs off three edges; the name takes the space left." },
    { id: "crowd", idea: "The thing repeated until it fills the frame; one is different, and becomes the mark." },
    { id: "letters", idea: "The name fills the frame, and the thing cuts through the letters." },
    { id: "inside", idea: "Looking out from inside the thing: its rim frames the whole screen." }
  ]
};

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

function problemWith(things) {
  const bad = things.find((thing) => thing.problem);
  if (bad) return `"${bad.problem}" needs a name and a hex color, like "rubber mat #1F6F78".`;
  if (things.length < 3) return `${things.length} thing(s) given; name 3 or 4 real things from the subject.`;
  const usable = things.filter((thing) => thing.color.C >= 0.045 && !isPurpleBlue(thing.color));
  if (usable.length < 2) return "Fewer than two things have a color that can fill a page (greys, creams and purple-blue cannot). Name others: what people there touch, wear, eat or stand on.";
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

function makeLooks(things, kind, seed) {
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
const typeOf = (look) => TYPES.find((type) => type.name === look.type);

function fontFace(family, file, folder) {
  const range = file === "anybody" ? "font-weight: 100 900; font-stretch: 50% 150%;" : file === "gabarito" ? "font-weight: 400 900;" : file === "familjen-grotesk" ? "font-weight: 400 700;" : file === "caprasimo" ? "font-weight: 400;" : "font-weight: 800;";
  return `@font-face { font-family: "${family}"; src: url("${folder}/${file}.woff2") format("woff2"); ${range} font-display: swap; }`;
}

function lookCss(look) {
  const type = typeOf(look);
  const colors = Object.entries(look.colors).map(([name, hex]) => `  --${name}: ${hex};`).join("\n");
  return `/* Look from uca-look: ground from "${look.thing.replace(/\*\//g, "")}". Change colors here, not in the pages. */
${fontFace(type.family, type.file, "fonts")}
${fontFace(BODY.family, BODY.file, "fonts")}
:root {
${colors}
  --display: "${type.family}", "Arial Black", sans-serif;
  --text: "${BODY.family}", "Trebuchet MS", sans-serif;
  --type-size: ${type.size};
}
*, *::before, *::after { box-sizing: border-box; }
body { margin: 0; background: var(--ground); color: var(--ink); font: 1.0625rem/1.4 var(--text); }
p { margin: .3em 0 0; }
h1, h2, .display { margin: 0; font-family: var(--display); ${type.css} }
h2 { font-size: calc(clamp(1.5rem, 2.4vw, 2.1rem) * var(--type-size)); }
button, .action { background: var(--action); color: var(--action-ink); font: 700 1.05rem var(--text); border: 0; min-height: 44px; padding: .7rem 1.2rem; cursor: pointer; }
.block { background: var(--block); color: var(--block-ink); --good: var(--block-ink); --bad: var(--block-ink); }
.block button { background: var(--block-ink); color: var(--block); }
:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }

/* Layout "${look.layout}": ${look.idea} */
${LAYOUT_CSS[look.layout] || SCENE_CSS}
`;
}

// Each layout idea as working CSS and a starter page with the product's own rows, so the idea arrives built, not
// described. The CSS is phone first; the wide arrangement starts at 760px.
const BIG = (min, vw, max) => `calc(clamp(${min}rem, ${vw}vw, ${max}rem) * var(--type-size))`;
const LAYOUT_CSS = {
  counted: `h1 { font-size: ${BIG(2.6, 7, 6)}; padding: 1.25rem clamp(1rem, 3vw, 3rem) .75rem; }
.bands { list-style: none; margin: 0; padding: 0; }
.bands > li { display: grid; gap: .75rem 1.5rem; padding: 1.1rem clamp(1rem, 3vw, 3rem); border-top: 3px solid; align-items: center; }
.units { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 5px; }
.units > * { height: clamp(2.75rem, 9vh, 5.5rem); border: 3px solid var(--ink); }
.units > .taken { background: var(--ink); }
.units > .next { background: var(--block); }
@media (min-width: 760px) { .bands > li { grid-template-columns: minmax(12rem, 1fr) 3fr auto; } }`,
  next: `main { min-height: 100svh; display: grid; }
.lead { padding: clamp(1.25rem, 3.5vw, 3.5rem); align-content: center; display: grid; gap: 1.25rem; justify-items: start; }
.lead h1 { font-size: ${BIG(3.6, 13, 12)}; overflow-wrap: anywhere; }
.lead p { font-size: clamp(1.15rem, 2vw, 1.6rem); margin: 0; }
.lead button { font-size: 1.4rem; padding: 1rem 1.75rem; }
.strip { list-style: none; margin: 0; padding: 0; display: grid; }
.strip > li { padding: 1.25rem clamp(1.25rem, 2.5vw, 2rem); border-bottom: 3px solid; align-content: center; }
@media (min-width: 760px) { main { grid-template-columns: 2fr 1fr; } }`,
  axis: `h1 { font-size: ${BIG(2.6, 7, 6)}; padding: 1.25rem clamp(1rem, 3vw, 3rem) .75rem; }
.axis { list-style: none; margin: 0; padding: 0 clamp(1rem, 3vw, 3rem) 2rem; display: grid; gap: 6px; border-top: 5px solid; }
.axis > li { padding: 1rem; min-height: calc(var(--long) * 3rem); }
@media (min-width: 760px) { .axis { grid-template-columns: repeat(12, 1fr); grid-auto-rows: minmax(8.5rem, auto); } .axis > li { grid-column: var(--at) / span var(--long); min-height: 0; } }`,
  place: `h1 { font-size: ${BIG(2.6, 7, 6)}; padding: 1.25rem clamp(1rem, 3vw, 3rem) .75rem; }
.plan { list-style: none; margin: 0 clamp(1rem, 3vw, 3rem) 2rem; padding: 10px; display: grid; gap: 10px; border: 6px solid; }
.plan > li { padding: 1rem; min-height: 6rem; }
@media (min-width: 760px) { .plan { grid-template: repeat(6, minmax(5.5rem, 13vh)) / repeat(12, 1fr); } .plan > li { grid-column: var(--x) / span var(--w); grid-row: var(--y) / span var(--h); min-height: 0; } }`,
  sentence: `body { min-height: 100svh; display: grid; grid-template: 1fr auto / minmax(0, 1fr); }
.ask { min-width: 0; padding: clamp(1.25rem, 4vw, 4rem); align-content: center; display: grid; grid-template-columns: minmax(0, 1fr); gap: 1.5rem; justify-items: start; }
.ask h1 { font-size: ${BIG(2, 5.5, 5)}; line-height: 1.25; }
.ask :is(input, select) { font: inherit; color: inherit; background: none; border: 0; border-bottom: .07em solid; padding: 0; max-width: 100%; border-radius: 0; field-sizing: content; }
.ask > * { max-width: 100%; }
.ask button { font-size: 1.4rem; padding: 1rem 1.75rem; }
.answers { list-style: none; margin: 0; padding: 1.75rem clamp(1.25rem, 4vw, 4rem); display: grid; gap: 1.25rem 2.5rem; }
@media (min-width: 760px) { .answers { grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); } }`,
  wall: `.wall { list-style: none; margin: 0; padding: 0; min-height: 100svh; display: grid; grid-auto-rows: minmax(9rem, auto); }
.wall > li { padding: clamp(1.1rem, 2.5vw, 2.25rem); }
.wall > li:nth-child(4n + 2) { background: var(--block); color: var(--block-ink); }
.wall > li:nth-child(4n + 3) { background: var(--action); color: var(--action-ink); }
.wall > li:nth-child(4n + 4) { background: var(--ink); color: var(--ground); }
.wall button { margin-top: 1.25rem; }
.wall > li:first-child h1 { font-size: ${BIG(3.2, 8.5, 9)}; overflow-wrap: anywhere; }
@media (min-width: 760px) { .wall { grid-template-columns: 1fr 1fr 1.2fr; } .wall > li:first-child { grid-column: span 2; grid-row: span 2; } .wall > li:nth-child(4n + 4) { grid-column: span 3; } }`
};
// The class each layout is recognized by; a page without it left the layout.
const MARK = { counted: "bands", next: "strip", axis: "axis", place: "plan", sentence: "ask", wall: "wall" };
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
  const spots = [[1, 1, 5, 3], [6, 1, 3, 3], [9, 1, 4, 6], [1, 4, 8, 3]];
  switch (look.layout) {
    case "counted": return `<h1>${name}</h1>\n${list("bands", rows, (row, i) => `<li><div>${words(row)}</div><div class="units">${Array.from({ length: 10 }, (_, n) => `<i${n < 8 - i * 2 ? ' class="taken"' : n === Math.max(0, 8 - i * 2) ? ' class="next"' : ""}></i>`).join("")}</div>${button}</li>`)}`;
    case "next": return `<main>\n<section class="lead"><p>${name}</p>${words(rows[0], "h1")}${button}</section>\n${list("strip block", rows.slice(1), (row) => `<li>${words(row)}</li>`)}\n</main>`;
    case "axis": return `<h1>${name}</h1>\n${list("axis", rows, (row, i) => `<li class="block" style="--at:${1 + ((i * 3) % 9)};--long:${3 + (i % 2)}">${words(row)}</li>`)}`;
    case "place": return `<h1>${name}</h1>\n${list("plan", rows.slice(0, 4), (row, i) => `<li class="block" style="--x:${spots[i][0]};--y:${spots[i][1]};--w:${spots[i][2]};--h:${spots[i][3]}">${words(row)}</li>`)}`;
    case "sentence": return `<form class="ask"><p>${name}</p><h1><input aria-label="first" value="${escapeHtml(rows[0].title)}"> <input aria-label="second" value="${escapeHtml(rows[0].note || rows[1].title)}"></h1>${button}</form>\n${list("answers block", rows.slice(1, 4), (row) => `<li>${words(row)}</li>`)}`;
    case "wall": return list("wall", [{ title: state.name, note: rows[0].title }, ...rows.slice(0, 3)], (row, i) => `<li>${words(row, i ? "h2" : "h1")}${i ? "" : button}</li>`);
    default: return `<main class="scene">\n<svg viewBox="0 0 960 600" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SCENES[look.layout]}</svg>\n<h1${SCENE_NAME[look.layout] ? ` style="${SCENE_NAME[look.layout]}"` : ""}>${name}</h1>\n</main>`;
  }
}

function starterPage(look, state, css) {
  return `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(state.name)}</title>\n<link rel="stylesheet" href="${css}"></head>\n<body>\n${starterBody(look, state)}\n</body>\n</html>\n`;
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
  const known = new Set(["--name", "--things", "--rows", "--kind", "--seed", "--pick", "--out"]);
  const found = {};
  for (let i = 0; i < argv.length; i += 2) {
    if (!known.has(argv[i]) || argv[i + 1] === undefined) return null;
    found[argv[i].slice(2)] = argv[i + 1];
  }
  return found;
}

const USAGE = `Usage: node scripts/uca-look.cjs --name "<product>" --things "<thing> #hex, <thing> #hex, <thing> #hex" [--rows "<title>, <detail>; ..."] [--kind page|scene]
       node scripts/uca-look.cjs --pick <1-3> --out <folder of the page>
Three looks from the subject's own things, with a preview; then the picked one as look.css and fonts.`;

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
  const started = !fs.existsSync(page);
  if (started) fs.writeFileSync(page, starterPage(look, state, "look.css"));
  fs.writeFileSync(path.join(root, WORK, "picked.json"), `${JSON.stringify(look, null, 2)}\n`);
  const shown = path.relative(root, path.join(out, "look.css")).split(path.sep).join("/");
  io.out(`Wrote ${shown} (colors, type and the "${look.layout}" layout) and fonts/ beside it. Variables: ${Object.keys(look.colors).map((name) => `--${name}`).join(", ")}, --display, --text; add no other color.
Layout: ${look.idea}
${started ? `Wrote ${path.posix.join(path.posix.dirname(shown), "index.html")}, a working start in this layout: edit it into the main screen, do not replace it.` : "There is an index.html already: move its main screen onto the markup below."} Keep its list and item classes when a script renders the real data, one item per <li>, and keep it full width; the design check looks for them. If the layout cannot hold the main task, say so and arrange for the task.

${starterBody(look, state)}`);
  return 0;
}

function run(argv, root = process.cwd(), io = { out: (text) => console.log(text), err: (text) => console.error(text) }) {
  if (argv.includes("--help")) {
    io.out(USAGE);
    return 0;
  }
  const found = options(argv);
  if (found && found.pick) return pick(found, root, io);
  const kind = (found && found.kind) || "page";
  if (!found || !found.name || !found.things || !LAYOUTS[kind]) {
    io.err(USAGE);
    return 2;
  }
  const things = parseThings(found.things);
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
  const state = { name: found.name, kind, seed, rows: rows.length ? rows : [{ title: found.name, note: "" }], looks: makeLooks(things, kind, seed) };
  const work = path.join(root, WORK);
  copyFonts([...new Set([...state.looks.map((look) => typeOf(look).file), BODY.file])], path.join(work, "fonts"));
  fs.writeFileSync(path.join(work, "looks.json"), `${JSON.stringify(state, null, 2)}\n`);
  state.looks.forEach((look, i) => {
    fs.writeFileSync(path.join(work, `look-${i + 1}.css`), lookCss(look));
    fs.writeFileSync(path.join(work, `look-${i + 1}.html`), starterPage(look, state, `look-${i + 1}.css`));
  });
  fs.writeFileSync(path.join(work, "preview.html"), previewHtml(state));
  state.looks.forEach((look, i) => io.out(`Look ${i + 1}: ${look.ground} ${look.thing} ground ${look.colors.ground}, buttons ${look.colors.action}, ${look.type}. ${look.idea}`));
  io.out(`Preview: ${WORK.split(path.sep).join("/")}/preview.html (seed ${seed}). Put the three, each with its layout, in the plan for the user to pick; no pick means look 1. Then: node scripts/uca-look.cjs --pick <n> --out <folder of the page>`);
  return 0;
}

if (require.main === module) process.exitCode = run(process.argv.slice(2));

module.exports = { GROUNDS, LAYOUTS, MARK, TYPES, contrast, distance, isTrainedGround, lookCss, makeLooks, parseThings, problemWith, run, starterBody, starterPage, toLch };
