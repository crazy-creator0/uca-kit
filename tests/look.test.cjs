"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const look = require("../scripts/uca-look.cjs");
const design = require("../scripts/uca-design-check.cjs");
const cli = require("../bin/cli.cjs");

const root = path.join(__dirname, "..");
const FONTS = path.join(root, ".agents", "skills", "design-taste-discovery", "fonts");
const SUBJECTS = {
  yoga: "marigold garland #F29A1F, rubber mat #1F6F78, copper bottle #B4552D, rose sherbet #E77A9B",
  tea: "kurinji flower #5B4B9A, brass kettle #C8922E, wet tea slope #3F7A3A, red tin roof #A63A2B",
  fees: "blue ink #2B4FA0, red margin line #D8434E, brown book cover #A9743F, neem leaf #4E7A33",
  pale: "cream shirt #F4EFE6, grey steel #888888, turmeric #E3A81B, sky #7FB7E6"
};

function inFolder(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-look-"));
  const lines = { out: [], err: [] };
  const io = { out: (text) => lines.out.push(text), err: (text) => lines.err.push(text) };
  try {
    return fn(dir, (...argv) => look.run(argv, dir, io), lines);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function eachLook(fn) {
  for (const [subject, text] of Object.entries(SUBJECTS)) for (const [kind, mood] of [["page", "calm"], ["page", "bold"], ["board", "calm"], ["board", "bold"], ["scene"]]) for (let seed = 1; seed <= 60; seed += 1) {
    const looks = look.makeLooks(look.parseThings(text), kind, seed, mood);
    fn(looks, `${subject} ${kind} ${mood || ""} seed ${seed}`);
  }
}

test("every look reads: text 7:1, buttons 3:1 on the ground, and text on each surface 4.5:1", () => {
  eachLook((looks, where) => {
    for (const { colors, mood } of looks) {
      assert.ok(look.contrast(colors.ink, colors.ground) >= 7, `${where}: ink`);
      assert.ok(look.contrast(colors.action, colors.ground) >= 3, `${where}: action`);
      for (const [text, surface] of [["action-ink", "action"], ["good", "ground"], ["bad", "ground"], ...(mood ? [["ink", "surface"], ["quiet", "ground"], ["quiet", "surface"], ["action", "surface"], ["brand-ink", "brand"], ["good", "surface"], ["bad", "surface"]] : [["block-ink", "block"]])]) assert.ok(look.contrast(colors[text], colors[surface]) >= 4.5, `${where}: ${text}`);
      for (const hex of Object.values(colors)) assert.match(hex, /^#[0-9a-f]{6}$/);
    }
  });
});

test("no look uses a ground models fall back on, and the check for that can fail", () => {
  eachLook((looks, where) => { for (const { colors, ground } of looks) assert.equal(look.isTrainedGround(ground === "band" ? colors.brand : colors.ground), false, `${where}: ${colors.ground}`); });
  for (const hex of ["#F4EFE6", "#FBF7EE", "#FFFFFF", "#0E1116", "#7C3AED"]) assert.equal(look.isTrainedGround(hex), true, hex);
});

test("the three looks differ in ground, typeface and layout; a seed repeats them and other seeds spread them", () => {
  const first = new Set();
  eachLook((looks, where) => {
    assert.equal(looks.length, 3);
    for (const key of ["ground", "layout"]) assert.equal(new Set(looks.map((item) => item[key])).size, 3, `${where}: ${key}`);
    assert.equal(new Set(looks.map((item) => item.type.split(",")[0])).size, 3, `${where}: type`);
    if (where.startsWith("yoga page calm")) first.add(looks[0].colors.ground + looks[0].colors.brand);
  });
  assert.ok(first.size >= 5, `only ${first.size} first grounds in 60 seeds`);
  const things = look.parseThings(SUBJECTS.yoga);
  assert.deepEqual(look.makeLooks(things, "page", 7), look.makeLooks(things, "page", 7));
});

test("things that cannot make a look are refused with what to change", () => {
  const problem = (text) => look.problemWith(look.parseThings(text));
  assert.match(problem("rubber mat, copper #B4552D"), /"rubber mat" needs a name and a hex color/);
  assert.match(problem("mat #1F6F78, copper #B4552D"), /2 thing\(s\) given; name 3 or 4/);
  assert.match(problem("paper #F4EFE6, ink #111111, mat #1F6F78"), /Fewer than two things/);
  assert.match(problem("clay #A5492C, brick #A63A2B, copper #B4552D"), /close to each other/);
  assert.match(problem("brass #C8922E, clay #C0621F, lime peel #B9C420"), /Every thing is yellow, orange or brown/);
  assert.equal(problem(SUBJECTS.yoga), null);
});

test("a calm page keeps to one hue and a button color, and a warm thing is a block of color, never the pale or dark ground", () => {
  eachLook((looks, where) => {
    for (const { mood, ground, colors } of looks.filter((item) => item.mood)) {
      const [page, brand] = [look.toLch(colors.ground), look.toLch(colors.brand)];
      if (ground !== "band") assert.ok(page.H <= 38 || page.H >= 112, `${where}: ground ${colors.ground}`);
      if (ground !== "band" && mood === "calm") assert.ok(Math.min(Math.abs(page.H - brand.H), 360 - Math.abs(page.H - brand.H)) < 15, `${where}: ${colors.ground} and ${colors.brand}`);
    }
  });
});

// 27 Dec 2026: "form { display: grid }" won over the browser's own rule for hidden, so a sign-in form stayed on screen after sign-in.
test("a hidden form or panel stays hidden in every look", () => {
  for (const one of look.makeLooks(look.parseThings("yoga mat #7a9e7e, wood floor #c8a27a, morning sun #f2b88c"), "page", 7)) assert.match(look.lookCss(one), /^\[hidden\] \{ display: none !important; \}$/m);
});

test("a page of rows starts with a message area that stays on screen", () => {
  for (const one of look.makeLooks(look.parseThings("yoga mat #7a9e7e, wood floor #c8a27a, morning sun #f2b88c"), "page", 7)) {
    assert.match(look.lookCss(one), /^\.notice \{ position: fixed;/m);
    assert.match(look.starterPage(one, { name: "Shop", rows: [{ title: "One", note: "first" }] }, "look.css"), /<p class="notice" role="status"><\/p>\n<\/body>/);
  }
});

// 27 Dec 2026, blind test: class="quiet" on a button gave grey text on the button color, and links kept the browser's blue on green.
test("a quiet button and a link take the text color around them", () => {
  const css = look.lookCss(look.makeLooks(look.parseThings("yoga mat #7a9e7e, wood floor #c8a27a, morning sun #f2b88c"), "page", 7)[0]);
  assert.match(css, /^button:is\(\.plain, \.quiet\) \{ background: none; color: inherit;/m);
  assert.match(css, /^a \{ color: inherit; \}$/m);
});

test("the command writes a preview with the product's own words, then look.css and only the fonts it uses", () => {
  inFolder((dir, run, lines) => {
    assert.equal(run("--name", "A <b> & Sons", "--things", SUBJECTS.yoga, "--rows", "Morning Flow, Sat 7:00; Slow <i>, Sun", "--seed", "3"), 0);
    const work = path.join(dir, ".uca-workspace", "look");
    let all = "";
    for (const name of fs.readdirSync(work).filter((name) => /\.(html|css)$/.test(name))) all += fs.readFileSync(path.join(work, name), "utf8");
    assert.match(all, /Morning Flow/);
    assert.doesNotMatch(all, /A <b>|Slow <i>/);
    assert.doesNotMatch(all, /https?:/);
    for (const [, file] of all.matchAll(/url\("fonts\/([\w-]+\.woff2)"\)/g)) assert.ok(fs.existsSync(path.join(work, "fonts", file)), file);
    for (const [, file] of all.matchAll(/(?:src|href)="(look-\d\.\w+)"/g)) assert.ok(fs.existsSync(path.join(work, file)), file);
    assert.match(lines.out.at(-1), /no pick means look 1/);
    assert.equal(run("--pick", "2", "--out", "public"), 0);
    const css = fs.readFileSync(path.join(dir, "public", "look.css"), "utf8");
    const used = [...css.matchAll(/url\("fonts\/([\w-]+\.woff2)"\)/g)].map((found) => found[1]).sort();
    const page = path.join(dir, "public", "index.html");
    assert.match(fs.readFileSync(page, "utf8"), /href="look\.css"/);
    fs.writeFileSync(page, "mine");
    assert.equal(run("--pick", "1", "--out", "public"), 0);
    assert.equal(fs.readFileSync(page, "utf8"), "mine", "a page that exists is never replaced");
    fs.rmSync(path.join(dir, "public"), { recursive: true });
    assert.equal(run("--pick", "2", "--out", "public"), 0);
    assert.deepEqual(fs.readdirSync(path.join(dir, "public", "fonts")).sort(), ["OFL.txt", ...used].sort());
    assert.deepEqual(design.checkText(css), []);
  });
});

test("with --out the look is one command: files written, the page printed and not written, no preview", () => {
  inFolder((dir, run, lines) => {
    assert.equal(run("--name", "A <b> & Sons", "--things", SUBJECTS.yoga, "--rows", "Morning Flow, Sat 7:00", "--seed", "3", "--out", "public"), 0);
    assert.deepEqual(fs.readdirSync(path.join(dir, "public")).sort(), ["fonts", "look.css"]);
    const out = lines.out.join("\n");
    assert.match(out, /<!doctype html>[\s\S]*href="look\.css"[\s\S]*Morning Flow[\s\S]*Steps lines:/);
    assert.doesNotMatch(out, /A <b>|working start|index\.html already/);
    assert.equal(fs.existsSync(path.join(dir, ".uca-workspace", "look", "preview.html")), false);
    assert.equal(run("--pick", "2", "--out", "public"), 0, "another look can still be picked later");
  });
});

test("every layout arrives built: its starter uses only classes and variables that look.css defines", () => {
  const seen = new Set();
  eachLook((looks) => {
    for (const item of looks) {
      if (seen.has(item.layout)) continue;
      seen.add(item.layout);
      const css = look.lookCss(item);
      const body = look.starterBody(item, { name: "Shop", rows: [{ title: "One", note: "first" }, { title: "Two", note: "" }] });
      for (const [, names] of body.matchAll(/class="([^"]+)"/g)) for (const name of names.split(" ")) assert.ok(css.includes(`.${name}`), `${item.layout}: .${name}`);
      for (const [, name] of `${body}${css}`.matchAll(/var\(--([\w-]+)/g)) assert.ok(css.includes(`--${name}:`) || body.includes(`--${name}:`), `${item.layout}: --${name}`);
      assert.match(css, /@media \(min-width: 760px\)|\.scene|\.stage/, item.layout);
    }
  });
  assert.equal(seen.size, Object.values(look.LAYOUTS).flat().length);
});

// 2 Jan 2027: the user's main task picks among arrangements made for it; chance still picks color, type and making.
test("the main task decides the arrangement: three for each task, built, mixed by chance, with nothing to press on a screen to watch", () => {
  const starter = { name: "Shop", rows: [{ title: "One", note: "first" }, { title: "Two", note: "" }, { title: "Three", note: "" }] };
  for (const [task, layouts] of Object.entries(look.TASKS)) {
    const seen = new Map(), first = new Set();
    for (let seed = 1; seed <= 40; seed += 1) {
      const looks = look.makeLooks(look.parseThings(SUBJECTS.yoga), "page", seed, "calm", task);
      first.add(`${looks[0].layout} ${looks[0].make} ${looks[0].type}`);
      for (const one of looks) { seen.set(one.layout, one); assert.ok(!(look.MAKES.find((make) => make.id === one.make).never || []).includes(one.layout)); }
    }
    assert.deepEqual([...seen.keys()].sort(), layouts.map(({ id }) => id).sort(), task);
    assert.ok(first.size >= 20, `${task}: ${first.size} mixes`);
    for (const one of seen.values()) {
      const css = look.lookCss(one), body = look.starterBody(one, starter);
      for (const [, names] of body.matchAll(/class="([^"]+)"/g)) for (const name of names.split(" ")) assert.ok(css.includes(`.${name}`), `${one.layout}: .${name}`);
      assert.doesNotMatch(css, /undefined|\$\{/);
      assert.equal(/<button|<input/.test(body), task !== "watch", one.layout);
      if (task === "enter") assert.match(body, /<form[^>]*>[\s\S]*autofocus[\s\S]*class="rows"/);
      if (task === "find") assert.match(body, /type="search"[\s\S]*<table>/);
    }
  }
  inFolder((dir, run) => { assert.equal(run("--name", "A", "--things", SUBJECTS.yoga, "--task", "dance"), 2); assert.equal(run("--name", "A", "--things", SUBJECTS.yoga, "--task", "find", "--out", "public"), 0); assert.match(fs.readFileSync(path.join(dir, "public", "look.css"), "utf8"), /Layout "(?:finder|drawer|register)"/); });
});

test("the look makes the folders and, at the pick, prints the steps file's requirement lines", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-look-"));
  const say = [];
  const io = { out: (text) => say.push(text), err: (text) => say.push(text) };
  assert.equal(look.run(["--name", "Yoga", "--things", "yoga mat #7a9e7e, cork block #c8a46e, brass bowl #a8842c", "--seed", "3"], dir, io), 0, say.join("\n"));
  assert.ok(fs.existsSync(path.join(dir, ".uca", "chain")));
  assert.match(say.join("\n"), new RegExp(`Node ${process.version.replace(/\./g, "\\.")}`));
  fs.writeFileSync(path.join(dir, ".uca", "chain", "plan.md"), "## Decided\n- R1 book a class\n- R2: see bookings\n");
  assert.equal(look.run(["--pick", "1", "--out", "public"], dir, io), 0);
  assert.match(say.join("\n"), /# R1 book a class\n# R2 see bookings\nSteps lines: click <selector>; type <selector> <text>; upload <selector> <file>;/);
  assert.ok(fs.existsSync(path.join(dir, ".uca-workspace")));
  assert.equal(fs.existsSync(path.join(dir, ".uca-workspace", "steps.txt")), false, "a file the model has not read would refuse its own write");
  fs.rmSync(dir, { recursive: true, force: true });
});

test("usage errors exit 2, a pick with no looks exits 1", () => {
  inFolder((dir, run) => {
    assert.equal(run(), 2);
    assert.equal(run("--name", "X"), 2);
    assert.equal(run("--bogus", "1"), 2);
    assert.equal(run("--name", "X", "--things", SUBJECTS.yoga, "--kind", "poster"), 2);
    assert.equal(run("--name", "X", "--things", SUBJECTS.yoga, "--seed", "x"), 2);
    assert.equal(run("--name", "X", "--things", SUBJECTS.yoga, "--mood", "loud"), 2);
    assert.equal(run("--pick", "1"), 1);
    assert.equal(run("--name", "X", "--things", SUBJECTS.yoga), 0);
    assert.equal(run("--pick", "4"), 2);
  });
});

test("the design check notices a page that left the picked look, and passes one that uses it", () => {
  inFolder((dir, run) => {
    run("--name", "X", "--things", SUBJECTS.yoga, "--seed", "3");
    run("--pick", "1", "--out", "public");
    const css = path.join(dir, "public", "look.css");
    assert.deepEqual(design.checkLook([css], dir), []);
    const start = path.join(dir, "public", "index.html");
    assert.deepEqual(design.checkLook([css, start], dir), []);
    const whole = [];
    design.run([dir, "--json"], { out: (text) => whole.push(text), err: () => {} });
    assert.equal(JSON.parse(whole[0]).filesChecked, 2, "the looks that were not picked are not read");
    const page = path.join(dir, "page.html");
    fs.writeFileSync(page, "<main class=\"cards\"></main>");
    assert.deepEqual(design.checkLook([page, css], dir), []);
    fs.writeFileSync(page, "<style>body{background:#ffffff}</style>");
    assert.equal(design.checkLook([page], dir)[0].rule, "look-not-used");
    fs.writeFileSync(page, "<style>a{color:#00ff00}b{color:#ff00ff}i{color:#0000ff}u{color:#ffff00}</style>");
    assert.equal(design.checkLook([page, css], dir)[0].rule, "off-look-colors");
  });
});

test("the fonts ship with their licence, one copyright line each, in standard and full, and not in lite", () => {
  const licence = fs.readFileSync(path.join(FONTS, "OFL.txt"), "utf8");
  assert.match(licence, /SIL OPEN FONT LICENSE Version 1\.1/);
  const files = fs.readdirSync(FONTS).filter((name) => name.endsWith(".woff2"));
  for (const name of files) {
    assert.match(licence, new RegExp(`^${name.replace(".", "\\.")}: Copyright \\d{4} `, "m"), name);
    assert.equal(fs.readFileSync(path.join(FONTS, name)).toString("latin1", 0, 4), "wOF2", name);
  }
  for (const type of [...look.TYPES, ...Object.values(look.PAGE_TYPES).flat()]) assert.ok(files.includes(`${type.file}.woff2`), type.file);
  for (const tier of ["lite", "standard", "full"]) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "uca-look-"));
    try {
      assert.equal(cli.installKit({ packageRoot: root, projectRoot: dir, platform: "generic", tier }).errors, 0);
      const has = tier !== "lite";
      assert.equal(fs.existsSync(path.join(dir, "scripts", "uca-look.cjs")), has, tier);
      for (const name of files) {
        const installed = path.join(dir, ".agents", "skills", "design-taste-discovery", "fonts", name);
        assert.equal(fs.existsSync(installed), has, `${tier}: ${name}`);
        if (has) assert.ok(fs.readFileSync(installed).equals(fs.readFileSync(path.join(FONTS, name))), name);
      }
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

test("no stored palette is left in the design skill for a model to copy", () => {
  const folder = path.join(root, ".agents", "skills", "design-taste-discovery");
  const texts = fs.readdirSync(folder, { recursive: true }).map(String).filter((name) => name.endsWith(".md"));
  assert.ok(texts.length >= 5);
  for (const name of texts) assert.doesNotMatch(fs.readFileSync(path.join(folder, name), "utf8"), /#[0-9A-Fa-f]{6}\b/, name);
});

test("each pack runs the script once, with the user's own brand first where a product can have one", () => {
  const pack = (name) => fs.readFileSync(path.join(root, ".agents", "packs", `${name}.md`), "utf8");
  // The small path makes its look inside uca-plan (30 Dec 2026); the plan carries the things and the rows.
  assert.match(pack("small-build"), /The user's brand or reference, else "Look: <thing> #hex, <thing> #hex, <thing> #hex"[^\n]*"Rows:/);
  for (const name of ["new-app"]) {
    assert.match(pack(name), /the user's brand or reference comes first/);
    assert.match(pack(name), /no pick is look 1/);
    // v0.4.1, the maintainer's choice of 26 Dec: a small app does not stop to choose between three looks.
    assert.match(pack(name), /after "go ahead", run once `node scripts\/uca-look\.cjs [^`]*--out <page folder>`/);
    assert.match(pack(name), /user who wants to choose/);
  }
  for (const name of ["new-app", "brand-piece"]) assert.equal(pack(name).split("scripts/uca-look.cjs").length, 2, name);
  assert.match(pack("brand-piece"), /--kind scene/);
  assert.match(pack("brand-piece"), /never a small mark on a plain ground/);
});

// 30 Dec 2026, the maintainer's list of about 90 styles, taken apart: a page takes its arrangement from one part and its
// making (edge, depth, corners, texture) from another, so two builds for one subject seldom meet.
test("arrangement and making are mixed: three looks never share a making, and forty seeds give at least 24 pairs", () => {
  const pairs = new Set();
  for (let seed = 1; seed <= 40; seed += 1) {
    const looks = look.makeLooks(look.parseThings(SUBJECTS.yoga), "page", seed);
    assert.equal(new Set(looks.map((one) => one.make)).size, 3);
    pairs.add(`${looks[0].layout} ${looks[0].make}`);
    for (const one of looks) assert.ok(!(look.MAKES.find((make) => make.id === one.make).never || []).includes(one.layout));
  }
  assert.ok(pairs.size >= 24, `${pairs.size} pairs`);
  // Only the look's own colors: their contrast is checked, a color written into a making would not be.
  for (const make of look.MAKES) assert.doesNotMatch(make.css, /#[0-9a-f]{3,6}\b/i, make.id);
});

test("pale things of the subject give a look too, in a stronger tone of their own hue", () => {
  const { makeLooks, parseThings, strengthened } = require("../scripts/uca-look.cjs");
  const things = strengthened(parseThings("Linen fabric #FAF6EF, Sage apron #829B83, Rose wool #E9D4D0"));
  assert.ok(things.every((thing) => /^#[0-9a-f]{6}$/i.test(thing.hex)));
  assert.equal(makeLooks(things, "page", 5, "calm").length, 3);
  const same = parseThings("mat #1F6F78, garland #F29A1F, paper #F4EFE6");
  assert.deepEqual(strengthened(same), same, "enough colors: nothing is changed");
});
