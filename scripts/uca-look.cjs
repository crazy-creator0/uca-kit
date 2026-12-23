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
  tinted: ({ C, H }) => (H > 50 && H < 115 ? toHex(0.89, 0.14, H) : toHex(0.87, Math.min(0.1, Math.max(C, 0.075)), H))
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
      const hex = toHex(L, Math.max(color.C, 0.08), color.H);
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
  const other = picks([bg, action], 1.25, 0.3, first && first.item);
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
  // A deep yellow or orange is brown, so the deep ground goes to a thing of another color when there is one.
  const deepAt = grounds.indexOf("deep") % usable.length;
  const cooler = usable.findIndex((thing) => thing.color.H < 45 || thing.color.H > 115);
  if (cooler !== -1 && usable[deepAt].color.H >= 45 && usable[deepAt].color.H <= 115) [usable[deepAt], usable[cooler]] = [usable[cooler], usable[deepAt]];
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
body { background: var(--ground); color: var(--ink); font-family: var(--text); }
h1, h2, .display { font-family: var(--display); ${type.css} }
button, .action { background: var(--action); color: var(--action-ink); font: 700 1.05rem var(--text); border: 0; min-height: 44px; }
.block { background: var(--block); color: var(--block-ink); }
:focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
`;
}

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

// A rough drawing of each layout idea with the product's own words: arrangement, type and color, not the final page.
function drawing(look, name, rows) {
  const row = (i) => rows[i % rows.length];
  const head = (item) => `<b class="d">${escapeHtml(item.title)}</b>`;
  const note = (item) => `<small>${escapeHtml(item.note)}</small>`;
  const title = (size) => `<div class="d" style="font-size:calc(${size}px * var(--size))">${escapeHtml(name)}</div>`;
  const button = `<span class="a">${escapeHtml(row(0).title)}</span>`;
  const box = (style, inner, cls = "") => `<div class="${cls}" style="position:absolute;${style}">${inner}</div>`;
  switch (look.layout) {
    case "counted": return box("left:40px;top:28px", title(64)) + [0, 1, 2, 3].map((i) => box(`left:0;right:0;top:${130 + i * 118}px;height:118px;border-top:3px solid;display:flex;gap:24px;align-items:center;padding:0 40px`, `<div style="width:300px">${head(row(i))}<br>${note(row(i))}</div>${Array.from({ length: 9 }, (_, n) => `<i style="flex:1;height:70px;border:3px solid;background:${n < 8 - i * 2 ? "currentColor" : n === 8 - i * 2 ? "var(--block)" : "none"}"></i>`).join("")}`)).join("");
    case "next": return box("left:40px;top:36px;width:560px", `<p>${escapeHtml(name)}</p><div class="d" style="font-size:calc(140px * var(--size));overflow-wrap:anywhere">${escapeHtml(row(0).title)}</div><p style="font-size:24px;margin:20px 0">${escapeHtml(row(0).note)}</p>${button}`) + box("right:0;top:0;bottom:0;width:300px;display:grid", [1, 2, 3].map((i) => `<div style="padding:24px;border-bottom:3px solid;align-content:center;display:grid">${head(row(i))}${note(row(i))}</div>`).join(""), "b");
    case "axis": return box("left:40px;top:28px", title(54)) + box("left:0;right:0;top:330px;border-top:5px solid", "") + [0, 1, 2, 3].map((i) => box(`left:${40 + i * 225}px;${i % 2 ? "top:350px" : `top:${315 - 150 - i * 15}px`};width:${150 + ((i * 37) % 60)}px;height:${150 + i * 15}px;padding:16px`, head(row(i)) + "<br>" + note(row(i)), i === 0 ? "a2" : "b")).join("");
    case "place": return box("left:40px;top:28px", title(54)) + box("left:40px;right:40px;top:130px;bottom:40px;border:5px solid", "") + [[70, 160, 260, 180], [370, 160, 180, 180], [590, 160, 300, 400], [70, 380, 480, 180]].map(([x, y, w, h], i) => box(`left:${x}px;top:${y}px;width:${w}px;height:${h}px;padding:18px`, head(row(i)) + "<br>" + note(row(i)), i === 2 ? "a2" : "b")).join("");
    case "sentence": return box("left:40px;top:36px;right:40px", `<p>${escapeHtml(name)}</p><div class="d" style="font-size:calc(76px * var(--size));line-height:1.35"><u>${escapeHtml(row(0).title)}</u><br><u>${escapeHtml(row(0).note)}</u></div><p style="margin-top:28px">${button}</p>`) + box("left:0;right:0;bottom:0;height:170px;padding:0 40px;display:flex;gap:40px;align-items:center", [1, 2, 3].map((i) => `<div style="flex:1">${head(row(i))}<br>${note(row(i))}</div>`).join(""), "b");
    case "wall": return box("left:0;top:0;width:580px;height:400px;padding:36px", `${title(86)}<p style="margin:20px 0">${escapeHtml(row(0).note)}</p>${button}`) + box("left:580px;top:0;right:0;height:230px;padding:28px", head(row(1)) + "<br>" + note(row(1)), "b") + box("left:580px;top:230px;right:0;bottom:0;padding:28px", head(row(2)) + "<br>" + note(row(2)), "a2") + box("left:0;top:400px;width:580px;bottom:0;padding:28px;background:var(--ink);color:var(--ground)", head(row(3)) + "<br>" + note(row(3)));
    case "horizon": return box("left:560px;top:70px;width:210px;height:210px;border-radius:50%", "", "a2") + `<svg viewBox="0 0 960 600" style="position:absolute;inset:0"><path d="M0 330Q200 220 420 320T960 260V600H0Z" fill="var(--block)"/><path d="M0 460Q260 360 520 450T960 420V600H0Z" fill="var(--ink)"/></svg>` + box("left:40px;bottom:34px;color:var(--ground)", title(92));
    case "macro": return box("left:330px;top:-140px;width:900px;height:900px;border-radius:50%", "", "b") + box("left:560px;top:90px;width:460px;height:460px;border-radius:50%", "", "a2") + box("left:40px;top:40px;width:420px", title(100));
    case "crowd": return `<div style="position:absolute;inset:0;display:grid;grid-template-columns:repeat(8,1fr);gap:10px;padding:10px">${Array.from({ length: 40 }, (_, i) => `<i style="border-radius:50% 0;background:var(--${i === 21 ? "action" : "block"})"></i>`).join("")}</div>` + box("left:0;bottom:0;padding:18px 40px;background:var(--ground)", title(76));
    case "letters": return box("left:20px;top:60px;right:0", `<div class="d" style="font-size:calc(210px * var(--size));overflow-wrap:anywhere">${escapeHtml(name)}</div>`) + box("left:-40px;right:-40px;top:300px;height:90px;transform:rotate(-7deg)", "", "a2");
    default: return box("inset:0;background:var(--ink)", "") + box("left:60px;right:60px;top:40px;height:760px;border-radius:50% 50% 0 0", "", "b") + box("left:0;right:0;top:230px;text-align:center;color:var(--block-ink)", title(96));
  }
}

function previewHtml(state) {
  const panels = state.looks.map((look, i) => {
    const type = typeOf(look);
    const vars = Object.entries(look.colors).map(([name, hex]) => `--${name}:${hex}`).join(";");
    return `<section><h2>Look ${i + 1}: ${escapeHtml(look.thing)}, ${escapeHtml(type.name)}</h2><div class="p" style="${vars};--size:${type.size};--f:'${type.family}'"><style>.p${i} .d{${type.css}}</style><div class="p${i}">${drawing(look, state.name, state.rows)}</div></div><p>${escapeHtml(look.idea)}</p></section>`;
  }).join("\n");
  const faces = [...new Set(state.looks.map((look) => typeOf(look).file))].map((file) => fontFace(TYPES.find((type) => type.file === file).family, file, "fonts")).join("\n");
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Three looks for ${escapeHtml(state.name)}</title>
<style>${faces}
${fontFace(BODY.family, BODY.file, "fonts")}
*{box-sizing:border-box}body{margin:0;padding:24px;background:#777;color:#fff;font:18px/1.4 "${BODY.family}",sans-serif}section{max-width:960px;margin:0 auto 48px}h2{font-size:20px;margin:0 0 10px}
.p{position:relative;width:960px;height:600px;overflow:hidden;background:var(--ground);color:var(--ink)}.p p{margin:0 0 12px}.d{font-family:var(--f);display:inline-block}b.d{font-size:calc(28px * var(--size))}
.a,.a2{background:var(--action);color:var(--action-ink)}.a{display:inline-block;padding:14px 24px;font-weight:700}.b{background:var(--block);color:var(--block-ink)}small{font-size:16px}u{text-decoration-thickness:4px;text-underline-offset:8px}</style>
<p style="max-width:960px;margin:0 auto 24px">Three rough drawings: color, type and arrangement, not the finished page. Say which one you want, or what to change.</p>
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
  fs.writeFileSync(path.join(root, WORK, "picked.json"), `${JSON.stringify(look, null, 2)}\n`);
  const shown = path.relative(root, path.join(out, "look.css")).split(path.sep).join("/");
  io.out(`Wrote ${shown} and fonts/ beside it. Link it first; use its variables (${Object.keys(look.colors).map((name) => `--${name}`).join(", ")}, --display, --text) and add no other color.\nLayout: ${look.idea} If it cannot hold the main task, keep the colors and type and arrange for the task.`);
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
  fs.writeFileSync(path.join(work, "preview.html"), previewHtml(state));
  state.looks.forEach((look, i) => io.out(`Look ${i + 1}: ${look.ground} ${look.thing} ground ${look.colors.ground}, buttons ${look.colors.action}, ${look.type}. ${look.idea}`));
  io.out(`Preview: ${WORK.split(path.sep).join("/")}/preview.html (seed ${seed}). Put the three in the plan for the user to pick; no pick means look 1. Then: node scripts/uca-look.cjs --pick <n> --out <folder of the page>`);
  return 0;
}

if (require.main === module) process.exitCode = run(process.argv.slice(2));

module.exports = { GROUNDS, LAYOUTS, TYPES, contrast, distance, isTrainedGround, lookCss, makeLooks, parseThings, problemWith, run, toLch };
