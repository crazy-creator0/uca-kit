"use strict";

// Keeps the documentation page honest: what it names must exist in the repository.

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
// Two pages: the first one, and "How to use" with everything one can say or run.
const page = fs.readFileSync(path.join(root, "demo", "index.html"), "utf8");
const usage = fs.readFileSync(path.join(root, "demo", "usage", "index.html"), "utf8");
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
const tiers = JSON.parse(fs.readFileSync(path.join(root, ".agents", "tiers.json"), "utf8"));
const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "");
const text = textOf(page) + textOf(usage);

test("each page is a well-formed, self-contained document", () => { for (const page of [fs.readFileSync(path.join(root, "demo", "index.html"), "utf8"), usage]) {
  assert.match(page, /^<!doctype html>/i);
  assert.match(page, /<html lang="en">/);
  assert.match(page, /<meta name="viewport"/);
  assert.match(page, /<title>[^<]+<\/title>/);
  assert.ok(!/<script[^>]+src=/i.test(page), "no external scripts");
  assert.ok(!/<link[^>]+href=/i.test(page), "no external stylesheets or fonts");
  // Plain links load nothing. The only outside pages are the official pages behind the dated free-model note
  // ("Slow computer?"), so a reader checks the current terms there instead of trusting a copy on this page.
  const allowed = new Set(["https://opencode.ai/docs/zen", "https://geminicli.com/docs/resources/quota-and-pricing"]);
  const external = [...page.matchAll(/https?:\/\/[^\s"'<)]+/g)].map((m) => m[0]).filter((url) => !url.startsWith("https://github.com/crazy-creator0/uca-kit") && !allowed.has(url));
  assert.deepEqual(external, []);
  }
  assert.match(usage, /Last checked \d{1,2} [A-Z][a-z]+ \d{4}\./, "the free-model note carries the date it was checked");
});

test("nothing moves by itself, and the fonts come from this site", () => {
  for (const html of [page, usage]) {
    assert.doesNotMatch(html, /@keyframes|\banimation:|scroll-behavior: smooth/, "what moves needs a pause button and a reduced-motion rule");
    for (const tag of html.match(/<svg\b[^>]*>/g) || []) assert.match(tag, /aria-hidden="true"/);
  }
  for (const [html, folder] of [[page, "demo"], [usage, "demo/usage"]]) for (const [, file] of html.matchAll(/url\("([^"]+)"\)/g)) assert.ok(fs.existsSync(path.join(root, folder, file)), file);
});

test("How to use names every command of uca.cjs and every word, and the links between the pages work", () => {
  const { COMMANDS, WORDS } = require(path.join(root, "scripts", "uca.cjs"));
  for (const name of Object.keys(COMMANDS)) assert.ok(usage.includes(`<code>${name}</code>`), `${name} is missing in the list of commands`);
  for (const [word] of WORDS) assert.ok(usage.includes(`<code>${word}</code>`), `${word} is missing`);
  for (const [, name] of usage.matchAll(/<code>node scripts\/uca\.cjs (\w+)/g)) assert.ok(name === "help" || Object.hasOwn(COMMANDS, name), `"${name}" is no command`);
  for (const [html, folder] of [[page, "demo"], [usage, "demo/usage"]]) {
    for (const [, link] of html.matchAll(/href="([^"#:]+)"/g)) assert.ok(fs.existsSync(path.join(root, folder, link, link.endsWith("/") ? "index.html" : "")), `${folder}: ${link}`);
    for (const [, id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes(`id="${id}"`), `#${id}`);
  }
});

test("the settings shown can be used as they stand", () => {
  const shown = [...usage.matchAll(/<code>(\{ "[\s\S]*?)<\/code>/g)].map((match) => JSON.parse(match[1].replace(/&lt;/g, "<")));
  assert.equal(shown.length, 2);
  assert.deepEqual(Object.assign({}, ...shown).maxFiles, require(path.join(root, "scripts", "uca-guard.cjs")).TASK_LIMITS);
});

test("every file path the page names exists in the repository", () => {
  const named = new Set([...text.matchAll(/<code>([^<]+)<\/code>/g)].map((m) => m[1]).filter((value) => /^(?:\.agents|\.uca|scripts|docs)\/[\w./-]+$/.test(value)));
  const generated = new Set([".uca/config.json", ".uca/backup/", "HANDOFF.md", ".agents/CORE.md"]);
  assert.ok(named.size >= 5);
  for (const file of named) if (!generated.has(file)) assert.ok(fs.existsSync(path.join(root, file)), `${file} is named on the page but does not exist`);
});

test("the install command matches the README and the tiers match tiers.json", () => {
  assert.ok(readme.includes("npx --yes github:crazy-creator0/uca-kit init . --platform generic"));
  assert.ok(text.includes("npx --yes github:crazy-creator0/uca-kit init . --platform generic"));
  for (const tier of Object.keys(tiers)) assert.ok(text.includes(`<code>${tier}</code>`) || text.includes(`<code>--tier ${tier}</code>`), `tier ${tier} missing from the page`);
});

test("the Senior Bar section lists as many checks as the script scores", () => {
  const { CHECKS } = require(path.join(root, "scripts", "uca-senior-check.cjs"));
  assert.equal(CHECKS.length, 16);
  assert.match(text, /The 16 scored checks/);
});

test("the guard's exit codes on the page match the script", () => {
  const { EXIT } = require(path.join(root, "scripts", "uca-guard.cjs"));
  assert.deepEqual(Object.values(EXIT).sort(), [0, 1, 2, 3, 4]);
  assert.match(text, /0 passed, 1 failed with no trigger yet, 2 usage or config error, 3 handoff written, 4 stop/);
});

test("the page says it was created with the kit, and makes no result claims", () => {
  assert.match(text, /Created with UCA Kit/);
  assert.match(text, /not proof that the kit improves results/);
  assert.ok(!/\b(guarantee[sd]?|proven|best[- ]in[- ]class|10x)\b/i.test(text.replace(/does not guarantee results/g, "").replace(/not guarantee/g, "")));
  assert.match(text, /With a small model it costs more/);
});

test("the video can be read as well as watched, and never starts by itself", () => {
  const video = page.match(/<video[\s\S]*?<\/video>/)[0];
  assert.match(video, /<video[^>]* controls[^>]* aria-label="[^"]+"/);
  assert.doesNotMatch(video, /autoplay|\bloop\b/);
  const files = [...video.matchAll(/(?:src|poster)="([^"]+)"/g)].map((match) => path.join(root, "demo", match[1]));
  assert.equal(files.length, 3, "poster, video and captions");
  for (const file of files) assert.ok(fs.statSync(file).size < 4e6, `${file} is there and small enough for a phone`);
  const captions = fs.readFileSync(files.find((file) => file.endsWith(".vtt")), "utf8");
  assert.match(captions, /^WEBVTT/);
  const script = page.match(/<ol class="script"[\s\S]*?<\/ol>/)[0].replace(/<[^>]+>/g, "").replace(/\s+/g, " ");
  const spoken = captions.split("\n").filter((line) => line && !/^WEBVTT|-->/.test(line)).join(" ");
  const missing = spoken.split(/(?<=[.?]) /).filter((sentence) => !script.includes(sentence) && !/uca-check, audit/.test(sentence));
  assert.deepEqual(missing, [], "every spoken sentence is also in the text under the video");
  assert.equal((script.match(/On screen:/g) || []).length, (page.match(/data-at=/g) || []).length, "every part says what is on screen");
});

test("each page names the version of this package", () => {
  for (const html of [page, usage]) assert.ok(html.includes(`v${require(path.join(root, "package.json")).version} ·`));
});
