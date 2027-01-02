#!/usr/bin/env node
"use strict";

// Page check: open a page the way its user would, run a few written steps, and report in plain text.
//
//   node scripts/uca-page-check.cjs <page.html | http://localhost:PORT/path> [--steps steps.txt] [--widths 390,1280]
//
// A steps file has one step per line ("#" starts a comment). The model writes the user's own steps here,
// so the checks stay specific to the task; this script only runs them:
//   click <selector>               type <selector> <text>        press <key>          wait <ms, at most 2000>
//   expect text <text>             expect text <selector> <text> (a selector starts with #, . or [)
//   (text checks pass when only letter case differs, since CSS can change it on screen, and say so)
//   expect seen <text>             (inside the part of the page the user sees now, without scrolling)
//   expect visible <selector>      expect count <selector> <n>   expect focus <selector>
//   expect fits                    (the open page on a big screen, 1920x1080: no text is below or above the edge or in a
//                                   part that has to be scrolled, because nobody scrolls a projector)
//   device <name> [width]          (a second device: its own browser, cookies and storage, such as the owner's laptop;
//                                   later steps run there; "device <name>" again goes back to a device already opened;
//                                   the first device is "main")
//   open <path>                    (another page of the same local site, such as /owner)
//   upload <selector> <file>       (gives a file input that file, such as the CSV the user imports; from the project folder)
//   reload                         (loads the page again, to see that what was saved is still there)
//   answer <text>                  (the text for the next prompt dialog; confirm and alert dialogs are accepted)
//   frame <ms>                     (a picture of the page with every CSS, Web Animations and SVG animation set to
//                                   <ms> from its own start and paused there, saved in .uca-workspace/frames/; the
//                                   clock is set, not waited for, so a frozen headless clock does not matter;
//                                   an animation a script draws itself is not moved, and the report says so)
//   motion reduce                  (the page asks for reduced motion from here on, then reloads)
//
// Built in, at each width: text that cannot be read against what is behind it, "Invalid Date", "NaN", "undefined" or
// "[object Object]" on the page, fields lying on each other, page errors, console errors, horizontal overflow, images without alt, form controls
// and buttons without a name, and a note when a clicked button keeps keyboard focus (Space or Enter would press
// it again, a common pause or restart bug in games).
//
// Uses Playwright when it is already installed, otherwise an installed Chrome, Edge or Chromium (UCA_BROWSER names
// another path); it never installs anything. Without any browser it runs static checks on a local HTML file and says
// the steps were not run. It opens local pages only: a file, or localhost,
// 127.0.0.1 or [::1]. It prints selectors, counts and positions, not page text, apart from text the steps name and,
// when a text check on a named element fails, up to 40 characters of that one element's text; when "expect seen" finds
// nothing, up to 80 characters of the page's status or alert area. When a step names an element the page does not have,
// it lists up to 6 that it has: their id or name, or a button's label.
// Exit codes: 0 every check passed, 1 a check failed, 2 usage error, 3 the page could not be opened.

const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const MAX_WAIT_MS = 2000;
const MAX_FRAME_MS = 60000;
const MAX_FRAMES = 8;
const MAX_STEPS = 150;
const MAX_LINES = 20;
const DEFAULT_WIDTHS = [390, 1280];
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
const SHOWN_TEXT = 40;
// What to do when no browser can start: a model's own browser script costs many requests and is not a check either.
const NO_BROWSER_NEXT = "Do not write your own browser script: list the steps under Still unknown for the user to try, or install Playwright only with the user's agreement.";
// Every accepted line, as the help and the error for an unknown line print them.
const FORMS = [
  "  click <selector>",
  "  type <selector> <text>            (in a select: the option's text)",
  "  upload <selector> <file>          (a file input; the path is from the project folder)",
  "  press <key>",
  `  wait <ms, at most ${MAX_WAIT_MS}>`,
  "  expect text <text>                (anywhere on the page)",
  "  expect text <selector> <text>     (in that element; the selector starts with #, . or [)",
  "  expect seen <text>                (inside the window without scrolling: use it for \"it worked\" messages)",
  "  expect fits                       (the open page as a big screen, 1920x1080: every text on it without scrolling)",
  "  expect visible <selector>",
  "  expect count <selector> <n>",
  "  expect focus <selector>",
  "  (each expect text, seen, visible and count looks again for up to 3 s, so no wait is needed after a click)",
  "  device <name> [width]             (a second device with its own cookies and storage; \"main\" is the first)",
  "  open <path>                       (another page of the same local site, such as /owner)",
  "  reload                            (the same page again, to see that what was saved is still there)",
  "  answer <text>                     (text for the next prompt dialog; confirm dialogs are accepted)",
  `  frame <ms, at most ${MAX_FRAME_MS}>              (a picture with every animation set to that time, in .uca-workspace/frames/)`,
  "  motion reduce                     (the page asks for reduced motion from here on, then reloads)"
];

function usage() {
  return `uca-page-check — open a local page like its user, run written steps, report in plain text

  node scripts/uca-page-check.cjs <page.html | http://localhost:PORT/path> [--steps steps.txt] [--widths 390,1280]

Steps file, one per line:
${FORMS.join("\n")}

Local pages only. Uses Playwright if it is installed, otherwise an installed Chrome, Edge or Chromium;
with no browser, static checks only, and the steps are not run.
Exit codes: 0 passed, 1 a check failed, 2 usage error, 3 the page could not be opened.`;
}

function parseArgs(argv) {
  const options = { target: null, steps: null, widths: DEFAULT_WIDTHS };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--steps") {
      if (i + 1 >= argv.length) throw new Error("--steps needs a file");
      options.steps = argv[(i += 1)];
    } else if (arg === "--widths") {
      if (i + 1 >= argv.length) throw new Error("--widths needs numbers, such as 390,1280");
      const widths = argv[(i += 1)].split(",").map((item) => Number(item.trim()));
      if (!widths.length || widths.some((width) => !Number.isInteger(width) || width < 200 || width > 3840)) throw new Error("--widths takes whole numbers from 200 to 3840");
      options.widths = widths.slice(0, 3);
    } else if (arg.startsWith("-")) throw new Error(`Unknown option: ${arg}`);
    else if (options.target) throw new Error(`Only one page, got "${options.target}" and "${arg}"`);
    else options.target = arg;
  }
  if (!options.target) throw new Error("A page is required: a local HTML file or a localhost address");
  return options;
}

// A local page only: never a live site.
function resolveTarget(target, cwd = process.cwd()) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) {
    let url;
    try {
      url = new URL(target);
    } catch {
      throw new Error(`Not a valid address: ${target}`);
    }
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Only http, https or a file path");
    if (!LOCAL_HOSTS.has(url.hostname)) throw new Error(`Only local pages (localhost, 127.0.0.1, [::1]); not ${url.hostname}`);
    return { url: url.href, file: null };
  }
  const file = path.resolve(cwd, target);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error(`No such file: ${target}`);
  if (!/\.html?$/i.test(file)) throw new Error("A file target must be an .html page");
  return { url: pathToFileURL(file).href, file };
}

// Words models use for a step this check already has: read as that step, not refused (each refusal cost a round).
const SAME_STEP = [[/^(?:goto|go to|visit|navigate(?: to)?)\s+/i, "open "], [/^open\s+https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?=\/|$)/i, "open "], [/^open\s*$/i, "open /"], [/^(?:fill|select|choose)\s+/i, "type "]];
const unquoted = (text) => (/^(["'])[^"']+\1$/.test(text) ? text.slice(1, -1) : text);

function parseSteps(text) {
  const steps = [];
  const errors = [];
  const unknown = [];
  text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").split("\n").forEach((raw, index) => {
    let line = raw.trim();
    if (!line || line.startsWith("#")) return;
    for (const [pattern, word] of SAME_STEP) line = line.replace(pattern, word);
    const number = index + 1;
    let match;
    if ((match = /^click\s+(.+)$/.exec(line))) steps.push({ number, kind: "click", selector: match[1] });
    else if ((match = /^type\s+(\S+)\s+(.+)$/.exec(line))) steps.push({ number, kind: "type", selector: match[1], text: unquoted(match[2]) });
    else if ((match = /^upload\s+(\S+)\s+(.+)$/.exec(line))) steps.push({ number, kind: "upload", selector: match[1], file: match[2] });
    else if (/^reload$/.test(line)) steps.push({ number, kind: "reload" });
    else if ((match = /^press\s+(\S+)$/.exec(line))) steps.push({ number, kind: "press", key: match[1] });
    else if ((match = /^wait\s+(\d+)$/.exec(line))) {
      const ms = Number(match[1]);
      if (ms > MAX_WAIT_MS) errors.push(`line ${number}: wait is at most ${MAX_WAIT_MS} ms`);
      else steps.push({ number, kind: "wait", ms });
    } else if ((match = /^expect\s+text\s+([#.[]\S*)\s+(.+)$/.exec(line))) steps.push({ number, kind: "expect-text-in", selector: match[1], text: unquoted(match[2]) });
    else if ((match = /^expect\s+text\s+(.+)$/.exec(line))) steps.push({ number, kind: "expect-text", text: unquoted(match[1]) });
    else if ((match = /^expect\s+seen\s+(.+)$/.exec(line))) steps.push({ number, kind: "expect-seen", text: unquoted(match[1]) });
    else if ((match = /^expect\s+visible\s+(.+)$/.exec(line))) steps.push({ number, kind: "expect-visible", selector: match[1] });
    else if ((match = /^expect\s+count\s+(.+)\s+(\d+)$/.exec(line))) steps.push({ number, kind: "expect-count", selector: match[1], count: Number(match[2]) });
    else if ((match = /^expect\s+focus\s+(.+)$/.exec(line))) steps.push({ number, kind: "expect-focus", selector: match[1] });
    else if (/^expect\s+fits$/.test(line)) steps.push({ number, kind: "expect-fits" });
    else if ((match = /^device\s+([\w-]+)(?:\s+(\d+))?$/.exec(line))) {
      const width = match[2] ? Number(match[2]) : null;
      if (width !== null && (width < 200 || width > 3840)) errors.push(`line ${number}: a device width is from 200 to 3840`);
      else steps.push({ number, kind: "device", name: match[1], width });
    } else if ((match = /^open\s+(\/\S*)$/.exec(line))) steps.push({ number, kind: "open", path: match[1] });
    else if ((match = /^answer\s+(.+)$/.exec(line))) steps.push({ number, kind: "answer", text: match[1] });
    else if ((match = /^frame\s+(\d+)$/.exec(line))) {
      const ms = Number(match[1]);
      if (ms > MAX_FRAME_MS) errors.push(`line ${number}: frame is at most ${MAX_FRAME_MS} ms`);
      else steps.push({ number, kind: "frame", ms });
    } else if (/^motion\s+reduce$/.test(line)) steps.push({ number, kind: "motion-reduce" });
    else unknown.push(`line ${number}: ${line.slice(0, 60)}`);
  });
  if (unknown.length) errors.push(`not a step: ${unknown.slice(0, 5).join("; ")}${unknown.length > 5 ? `; and ${unknown.length - 5} more` : ""}. Accepted lines:\n${FORMS.join("\n")}`);
  if (steps.filter((step) => step.kind === "frame").length > MAX_FRAMES) errors.push(`at most ${MAX_FRAMES} frame lines: pick the moments that matter`);
  if (steps.length > MAX_STEPS) errors.push(`at most ${MAX_STEPS} steps, got ${steps.length}`);
  return { steps, errors };
}

// A steps file ready to run: parsed, with every file to upload found. uca-check calls it before it starts the app, so
// a wrong line costs no round.
function readSteps(file, cwd) {
  const { steps, errors } = parseSteps(fs.readFileSync(file, "utf8"));
  const bases = [cwd, path.dirname(file), path.dirname(path.dirname(file))];
  for (const step of steps.filter((item) => item.kind === "upload")) {
    // A selector may hold spaces, as in "upload #import input[type=file] bank.csv": the split that names a real file wins.
    const words = `${step.selector} ${step.file}`.split(/\s+/);
    const choices = words.slice(1).flatMap((_, index) => bases.map((base) => ({ selector: words.slice(0, index + 1).join(" "), full: path.resolve(base, unquoted(words.slice(index + 1).join(" "))) })));
    const found = choices.find(({ full }) => fs.existsSync(full) && fs.statSync(full).isFile());
    if (found) Object.assign(step, found);
    else errors.push(`line ${step.number}: no such file to upload: ${step.file}`);
  }
  return { steps, errors };
}

function describe(step) {
  switch (step.kind) {
    case "click": return `click ${step.selector}`;
    case "type": return `type ${step.selector}`;
    case "upload": return `upload ${step.selector}`;
    case "reload": return "reload";
    case "press": return `press ${step.key}`;
    case "wait": return `wait ${step.ms}`;
    case "expect-text": return `expect text "${step.text}"`;
    case "expect-text-in": return `expect text ${step.selector} "${step.text}"`;
    case "expect-seen": return `expect seen "${step.text}"`;
    case "expect-visible": return `expect visible ${step.selector}`;
    case "expect-count": return `expect count ${step.selector} ${step.count}`;
    case "expect-focus": return `expect focus ${step.selector}`;
    case "expect-fits": return "expect fits";
    case "device": return `device ${step.name}${step.width ? ` ${step.width}` : ""}`;
    case "open": return `open ${step.path}`;
    case "answer": return "answer";
    case "frame": return `frame ${step.ms}`;
    case "motion-reduce": return "motion reduce";
    default: return step.kind;
  }
}

// Static checks need no browser: they read the HTML text of a local file.
function staticChecks(html) {
  const results = [];
  const tags = (name) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, "gi"))].map((match) => match[0]);
  const attr = (tag, name) => new RegExp(`\\s${name}\\s*=`, "i").test(tag);
  const ids = new Set([...html.matchAll(/\sid\s*=\s*["']([^"']+)["']/gi)].map((match) => match[1]));
  results.push({ ok: /<html\b[^>]*\slang\s*=/i.test(html), text: "the page declares a language (<html lang>)" });
  results.push({ ok: /<meta\b[^>]*name\s*=\s*["']viewport["']/i.test(html), text: "the page sets a viewport for phones" });
  const noAlt = tags("img").filter((tag) => !attr(tag, "alt")).length;
  results.push({ ok: noAlt === 0, text: noAlt ? `${noAlt} image(s) without alt` : "every image has alt" });
  const unlabeled = tags("input").filter((tag) => !/type\s*=\s*["']?(hidden|submit|button)/i.test(tag))
    .filter((tag) => !attr(tag, "aria-label") && !attr(tag, "aria-labelledby") && !(/\sid\s*=\s*["']([^"']+)/i.exec(tag) && new RegExp(`for\\s*=\\s*["']${(/\sid\s*=\s*["']([^"']+)/i.exec(tag) || [])[1]}["']`, "i").test(html))).length;
  results.push({ ok: unlabeled === 0, text: unlabeled ? `${unlabeled} input(s) without a label` : "every input has a label" });
  return { results, ids };
}

async function loadPlaywright() {
  if (process.env.UCA_PAGE_CHECK_NO_BROWSER === "1") return null;
  try {
    return require("playwright");
  } catch {
    return null;
  }
}

async function launch(playwright) {
  try {
    return await playwright.chromium.launch();
  } catch {
    try {
      return await playwright.chromium.launch({ channel: "chrome" });
    } catch {
      return null;
    }
  }
}

// Without Playwright: an installed Chrome, Edge or Chromium, driven over its own DevTools pipe. Nothing is installed.
// It offers the few calls the steps use, with Playwright's names, so the steps run the same way in either.
function browserCandidates(platform = process.platform, env = process.env) {
  const list = [];
  if (env.UCA_BROWSER) list.push({ name: "browser from UCA_BROWSER", file: env.UCA_BROWSER });
  if (platform === "win32") {
    const bases = [env.PROGRAMFILES, env["PROGRAMFILES(X86)"], env.LOCALAPPDATA].filter(Boolean);
    for (const [name, rest] of [["Chrome", "Google\\Chrome\\Application\\chrome.exe"], ["Edge", "Microsoft\\Edge\\Application\\msedge.exe"], ["Chromium", "Chromium\\Application\\chrome.exe"]]) {
      for (const base of bases) list.push({ name: `installed ${name}`, file: path.win32.join(base, rest) });
    }
  } else if (platform === "darwin") {
    for (const [name, app] of [["Chrome", "Google Chrome"], ["Edge", "Microsoft Edge"], ["Chromium", "Chromium"]]) {
      for (const base of ["/Applications", path.join(env.HOME || "", "Applications")]) list.push({ name: `installed ${name}`, file: `${base}/${app}.app/Contents/MacOS/${app}` });
    }
  } else {
    const dirs = (env.PATH || "").split(path.delimiter).filter(Boolean).concat(["/snap/bin"]);
    for (const [name, commands] of [["Chrome", ["google-chrome", "google-chrome-stable"]], ["Edge", ["microsoft-edge", "microsoft-edge-stable"]], ["Chromium", ["chromium", "chromium-browser"]]]) {
      for (const command of commands) for (const dir of dirs) list.push({ name: `installed ${name}`, file: path.join(dir, command) });
    }
  }
  return list;
}

function findBrowser(platform = process.platform, env = process.env, exists = (file) => { try { return fs.statSync(file).isFile(); } catch { return false; } }) {
  return browserCandidates(platform, env).find((candidate) => exists(candidate.file)) || null;
}

const KEYS = {
  Enter: [13, "Enter", "\r"], Tab: [9, "Tab"], Escape: [27, "Escape"], Backspace: [8, "Backspace"], Delete: [46, "Delete"],
  Space: [32, "Space", " "], " ": [32, "Space", " "], ArrowLeft: [37, "ArrowLeft"], ArrowUp: [38, "ArrowUp"], ArrowRight: [39, "ArrowRight"],
  ArrowDown: [40, "ArrowDown"], Home: [36, "Home"], End: [35, "End"], PageUp: [33, "PageUp"], PageDown: [34, "PageDown"]
};
const MODIFIERS = { Alt: [1, 18, "AltLeft"], Control: [2, 17, "ControlLeft"], Meta: [4, 91, "MetaLeft"], Shift: [8, 16, "ShiftLeft"] };

function keyDefinition(name) {
  if (KEYS[name]) {
    const [code, physical, text] = KEYS[name];
    return { key: name === "Space" ? " " : name, code: physical, keyCode: code, text };
  }
  if (/^F([1-9]|1[0-2])$/.test(name)) return { key: name, code: name, keyCode: 111 + Number(name.slice(1)) };
  if (name.length === 1) {
    const upper = name.toUpperCase();
    const code = /[a-z]/i.test(name) ? `Key${upper}` : /\d/.test(name) ? `Digit${name}` : "";
    return { key: name, code, keyCode: /[a-z\d]/i.test(name) ? upper.charCodeAt(0) : 0, text: name };
  }
  throw new Error(`unknown key "${name}"`);
}

// Runs in the page: Playwright's text=... and :has-text("...") forms, and plain CSS.
function findAll(selector) {
  const shown = (element) => (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
  let match = /^text=(?:"(.*)"|'(.*)'|(.*))$/s.exec(selector);
  if (match) {
    const want = (match[1] ?? match[2] ?? match[3]).toLowerCase();
    const all = [...document.querySelectorAll("body *")].filter((element) => shown(element).toLowerCase().includes(want));
    return all.filter((element) => !all.some((other) => other !== element && element.contains(other)));
  }
  match = /^(.*):has-text\((?:"(.*)"|'(.*)')\)$/s.exec(selector);
  if (match) {
    const want = (match[2] ?? match[3]).toLowerCase();
    return [...document.querySelectorAll(match[1] || "*")].filter((element) => shown(element).toLowerCase().includes(want));
  }
  return [...document.querySelectorAll(selector)];
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class DevtoolsPage {
  constructor(browser, sessionId, targetId, contextId, viewport) {
    Object.assign(this, { browser, sessionId, targetId, contextId, viewport, listeners: {}, loading: false, lastUrl: "about:blank" });
    this.keyboard = { press: (key) => this.press(key) };
    this.ownedContext = null;
  }

  send(method, params = {}) { return this.browser.send(method, params, this.sessionId); }
  on(name, handler) { (this.listeners[name] = this.listeners[name] || []).push(handler); }
  emit(name, value) { for (const handler of this.listeners[name] || []) handler(value); }
  viewportSize() { return { ...this.viewport }; }
  url() { return this.lastUrl; }
  context() { return { close: () => this.browser.closeContext(this.contextId) }; }
  waitForTimeout(ms) { return sleep(ms); }

  event(method, params) {
    if (method === "Page.loadEventFired") this.emit("load");
    else if (method === "Page.frameStartedLoading" && params.frameId === this.targetId) this.loading = true;
    else if (method === "Page.frameStoppedLoading" && params.frameId === this.targetId) { this.loading = false; this.emit("stopped"); }
    else if (method === "Page.frameNavigated" && !params.frame.parentId) this.lastUrl = params.frame.url;
    else if (method === "Page.navigatedWithinDocument" && params.frameId === this.targetId) this.lastUrl = params.url;
    else if (method === "Page.javascriptDialogOpening") {
      this.emit("dialog", {
        type: () => params.type,
        message: () => params.message,
        accept: (text) => this.send("Page.handleJavaScriptDialog", { accept: true, ...(text === undefined ? {} : { promptText: text }) })
      });
    } else if (method === "Runtime.exceptionThrown") {
      const details = params.exceptionDetails;
      const description = (details.exception && (details.exception.description || details.exception.value)) || details.text || "error";
      this.emit("pageerror", new Error(String(description).split("\n")[0].replace(/^[A-Z]\w*Error: /, "")));
    } else if (method === "Runtime.consoleAPICalled" && params.type === "error") {
      const text = params.args.map((arg) => ("value" in arg ? String(arg.value) : arg.description || "")).join(" ");
      this.emit("console", { type: () => "error", text: () => text });
    } else if (method === "Log.entryAdded" && params.entry.level === "error" && !/\/favicon\.ico(\?|$)/.test(params.entry.url || "")) {
      // Chrome asks for /favicon.ico on its own; Playwright's browser does not, so a missing one is not reported.
      this.emit("console", { type: () => "error", text: () => params.entry.text, location: () => ({ url: params.entry.url || "" }) });
    }
  }

  async setViewportSize({ width, height }) {
    this.viewport = { width, height };
    await this.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
  }

  async emulateMedia({ reducedMotion }) {
    await this.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reducedMotion === "reduce" ? "reduce" : "" }] });
  }

  async screenshot({ path: file }) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    fs.writeFileSync(file, Buffer.from(data, "base64"));
  }

  waitFor(name, timeout) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`Timeout ${timeout}ms exceeded`)), timeout);
      this.on(name, () => { clearTimeout(timer); resolve(); });
    });
  }

  async goto(url, { timeout = 15000 } = {}) {
    const loaded = this.waitFor("load", timeout);
    loaded.catch(() => {});
    const result = await this.send("Page.navigate", { url });
    if (result.errorText) throw new Error(`${result.errorText} at ${url}`);
    // "open /#3" on a page that is open already only moves within it: no load follows, and waiting for one looked like an
    // app that hangs. A build then mended what was not broken, and broke it (1 January 2027).
    if (!result.loaderId) return this.settle();
    await loaded;
  }

  async reload({ timeout = 15000 } = {}) {
    const loaded = this.waitFor("load", timeout);
    loaded.catch(() => {});
    await this.send("Page.reload");
    await loaded;
  }

  async evaluate(fn, arg) {
    const expression = `(${fn.toString()})(${arg === undefined ? "" : JSON.stringify(arg)})`;
    const result = await this.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
    if (result.exceptionDetails) {
      const error = result.exceptionDetails.exception;
      throw new Error(String((error && error.description) || result.exceptionDetails.text).split("\n")[0]);
    }
    return result.result.value;
  }

  // Finds the first element, scrolled into view; waits for it as Playwright does.
  async element(selector, timeout, act) {
    const until = Date.now() + timeout;
    let last = "not found";
    for (;;) {
      const found = await this.evaluate(`({ selector, act }) => {
        const findAll = ${findAll.toString()};
        const element = findAll(selector)[0];
        if (!element) return { state: "not found" };
        element.scrollIntoView({ block: "center", inline: "center" });
        const box = element.getBoundingClientRect();
        if (!box.width || !box.height || getComputedStyle(element).visibility === "hidden") return { state: "not visible" };
        if (element.disabled) return { state: "disabled" };
        if (act === "fill") {
          const tag = element.tagName;
          const direct = ["color", "date", "time", "datetime-local", "month", "range", "week"];
          if (tag === "INPUT" && direct.includes(element.type)) return { state: "ok", direct: true };
          if (tag !== "INPUT" && tag !== "TEXTAREA" && !element.isContentEditable) return { state: "not an input, textarea or editable element" };
          element.focus();
          if (element.select) element.select();
          else document.getSelection().selectAllChildren(element);
        }
        return { state: "ok", x: box.left + box.width / 2, y: box.top + box.height / 2 };
      }`, { selector, act });
      if (found.state === "ok") return found;
      last = found.state;
      if (Date.now() > until) throw new Error(`Timeout ${timeout}ms exceeded waiting for ${selector} (${last})`);
      await sleep(100);
    }
  }

  async settle() {
    await sleep(50);
    if (this.loading) await this.waitFor("stopped", 15000).catch(() => {});
  }

  async click(selector, { timeout = 3000 } = {}) {
    const { x, y } = await this.element(selector, timeout, "click");
    await this.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await this.send("Input.dispatchMouseEvent", { type: "mousePressed", x, y, button: "left", buttons: 1, clickCount: 1 });
    await this.send("Input.dispatchMouseEvent", { type: "mouseReleased", x, y, button: "left", buttons: 0, clickCount: 1 });
    await this.settle();
  }

  async fill(selector, text, { timeout = 3000 } = {}) {
    const found = await this.element(selector, timeout, "fill");
    if (found.direct) {
      await this.evaluate(`({ selector, text }) => {
        const element = (${findAll.toString()})(selector)[0];
        element.value = text;
        element.dispatchEvent(new Event("input", { bubbles: true }));
        element.dispatchEvent(new Event("change", { bubbles: true }));
      }`, { selector, text });
    } else if (text) await this.send("Input.insertText", { text });
    else await this.press("Delete");
  }

  async selectOption(selector, { label, value }) {
    const chosen = await this.evaluate(`({ selector, label, value }) => {
      const element = (${findAll.toString()})(selector)[0];
      const option = [...element.options].find((item) => (label === undefined ? item.value === value : item.label.trim() === label));
      if (!option) return false;
      element.value = option.value;
      element.dispatchEvent(new Event("input", { bubbles: true }));
      element.dispatchEvent(new Event("change", { bubbles: true }));
      return true;
    }`, { selector, label, value });
    if (!chosen) throw new Error("no such option");
    await this.settle();
  }

  async setInputFiles(selector, file) {
    const { result } = await this.send("Runtime.evaluate", { expression: `(${findAll.toString()})(${JSON.stringify(selector)})[0]` });
    await this.send("DOM.setFileInputFiles", { files: [file], objectId: result.objectId });
    await this.settle();
  }

  async press(combo) {
    const parts = combo.split("+").filter(Boolean);
    const main = keyDefinition(parts.pop() || combo);
    let modifiers = 0;
    for (const name of parts) {
      if (!MODIFIERS[name]) throw new Error(`unknown modifier "${name}"`);
      const [bit, keyCode, code] = MODIFIERS[name];
      modifiers |= bit;
      await this.send("Input.dispatchKeyEvent", { type: "rawKeyDown", modifiers, key: name, code, windowsVirtualKeyCode: keyCode });
    }
    const text = modifiers & ~8 ? undefined : main.text;
    const base = { modifiers, key: main.key, code: main.code, windowsVirtualKeyCode: main.keyCode, nativeVirtualKeyCode: main.keyCode };
    await this.send("Input.dispatchKeyEvent", { ...base, type: text ? "keyDown" : "rawKeyDown", ...(text ? { text, unmodifiedText: text } : {}) });
    await this.send("Input.dispatchKeyEvent", { ...base, type: "keyUp" });
    for (const name of parts.reverse()) {
      const [bit, keyCode, code] = MODIFIERS[name];
      modifiers &= ~bit;
      await this.send("Input.dispatchKeyEvent", { type: "keyUp", modifiers, key: name, code, windowsVirtualKeyCode: keyCode });
    }
    await this.settle();
  }

  async isVisible(selector) {
    return this.evaluate(`(selector) => {
      const element = (${findAll.toString()})(selector)[0];
      if (!element) return false;
      const box = element.getBoundingClientRect();
      return Boolean(box.width && box.height) && getComputedStyle(element).visibility !== "hidden";
    }`, selector);
  }

  locator(selector) {
    return { count: () => this.evaluate(`(selector) => (${findAll.toString()})(selector).length`, selector) };
  }

  async close() {
    await this.send("Target.closeTarget", { targetId: this.targetId }).catch(() => {});
    if (this.ownedContext) await this.browser.closeContext(this.ownedContext);
  }
}

class DevtoolsBrowser {
  constructor(child, profile, name) {
    Object.assign(this, { child, profile, name, nextId: 1, waiting: new Map(), pages: new Map(), buffer: "", closed: false });
    child.stdio[4].on("data", (chunk) => this.receive(chunk));
    const ended = () => {
      this.closed = true;
      for (const { reject } of this.waiting.values()) reject(new Error("the browser closed"));
      this.waiting.clear();
    };
    child.on("exit", ended);
    child.on("error", ended);
  }

  receive(chunk) {
    this.buffer += chunk.toString("utf8");
    let end;
    while ((end = this.buffer.indexOf("\0")) !== -1) {
      const message = JSON.parse(this.buffer.slice(0, end));
      this.buffer = this.buffer.slice(end + 1);
      if (message.id && this.waiting.has(message.id)) {
        const { resolve, reject } = this.waiting.get(message.id);
        this.waiting.delete(message.id);
        if (message.error) reject(new Error(message.error.message));
        else resolve(message.result);
      } else if (message.sessionId && this.pages.has(message.sessionId)) this.pages.get(message.sessionId).event(message.method, message.params);
    }
  }

  send(method, params = {}, sessionId) {
    if (this.closed) return Promise.reject(new Error("the browser closed"));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.child.stdio[3].write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
    });
  }

  async newContext({ viewport = { width: 1280, height: 800 } } = {}) {
    const { browserContextId } = await this.send("Target.createBrowserContext", { disposeOnDetach: true });
    return { newPage: () => this.openPage(browserContextId, viewport), close: () => this.closeContext(browserContextId) };
  }

  async newPage(options = {}) {
    const context = await this.newContext(options);
    const page = await context.newPage();
    page.ownedContext = page.contextId;
    return page;
  }

  async openPage(contextId, viewport) {
    const { targetId } = await this.send("Target.createTarget", { url: "about:blank", browserContextId: contextId });
    const { sessionId } = await this.send("Target.attachToTarget", { targetId, flatten: true });
    const page = new DevtoolsPage(this, sessionId, targetId, contextId, viewport);
    this.pages.set(sessionId, page);
    await Promise.all([page.send("Page.enable"), page.send("Runtime.enable"), page.send("Log.enable"), page.setViewportSize({ width: viewport.width, height: viewport.height || 800 })]);
    return page;
  }

  async closeContext(contextId) {
    for (const [sessionId, page] of this.pages) if (page.contextId === contextId) this.pages.delete(sessionId);
    await this.send("Target.disposeBrowserContext", { browserContextId: contextId }).catch(() => {});
  }

  async close() {
    if (!this.closed) {
      const exited = new Promise((resolve) => this.child.once("exit", resolve));
      this.send("Browser.close").catch(() => {});
      await Promise.race([exited, sleep(3000)]);
      if (!this.closed) this.child.kill();
    }
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        fs.rmSync(this.profile, { recursive: true, force: true });
        return;
      } catch {
        await sleep(200);
      }
    }
  }
}

async function launchInstalled(found = findBrowser()) {
  if (!found) return null;
  const { spawn } = require("node:child_process");
  const profile = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "uca-page-check-browser-"));
  const args = ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-sync", "--disable-background-networking", "--disable-component-update", "--hide-scrollbars", "--mute-audio",
    "--no-sandbox", "about:blank"];
  let child;
  try {
    child = spawn(found.file, args, { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"], windowsHide: true });
  } catch {
    fs.rmSync(profile, { recursive: true, force: true });
    return null;
  }
  const browser = new DevtoolsBrowser(child, profile, found.name);
  try {
    await Promise.race([browser.send("Browser.getVersion"), sleep(15000).then(() => { throw new Error("no answer"); })]);
    return browser;
  } catch {
    await browser.close();
    return null;
  }
}

// Playwright first; then an installed Chrome, Edge or Chromium; null when neither can start.
async function openBrowser() {
  if (process.env.UCA_PAGE_CHECK_NO_BROWSER === "1") return null;
  const playwright = process.env.UCA_PAGE_CHECK_NO_PLAYWRIGHT === "1" ? null : await loadPlaywright();
  const browser = playwright ? await launch(playwright) : null;
  if (browser) return { browser, name: "Playwright" };
  const installed = await launchInstalled();
  return installed ? { browser: installed, name: `${installed.name} (no Playwright)` } : null;
}

// Built-in checks run inside the page; they return counts and selectors, never page text.
function pageFacts() {
  // A control has a name when one of the usual sources gives it words a screen reader can say.
  const named = (element) => Boolean(
    (element.getAttribute("aria-label") || "").trim() ||
    element.getAttribute("aria-labelledby") ||
    (element.getAttribute("title") || "").trim() ||
    (element.id && document.querySelector(`label[for="${CSS.escape(element.id)}"]`)) ||
    element.closest("label") ||
    (["BUTTON"].includes(element.tagName) || element.getAttribute("role") === "button" ? (element.textContent || "").trim() : "") ||
    (["submit", "button", "reset"].includes(element.type) && element.tagName === "INPUT" ? (element.value || "").trim() : "")
  );
  const unnamed = [...document.querySelectorAll("button, input:not([type=hidden]), select, textarea, [role=button]")].filter((element) => !named(element)).length;
  return {
    overflow: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
    // overflow-x hidden or clip on html or body stops the page scrolling sideways; the wide part is cut off instead.
    clipped: [document.documentElement, document.body].some((element) => element && ["hidden", "clip"].includes(getComputedStyle(element).overflowX)),
    imagesWithoutAlt: [...document.images].filter((image) => !image.hasAttribute("alt")).length,
    unnamed
  };
}

// What a person sees at once and no step asks: words nearly the color of what is behind them, a value the code failed to
// make, fields lying on each other (29 Dec 2026: five of 13 known faults in 12 finished apps were of these kinds, and the
// steps of all of them had passed). Returns short lines; the only page text in them is a label of up to 30 characters.
function sightFacts() {
  const found = [];
  const parse = (color) => {
    const parts = (/^rgba?\(([^)]+)\)$/.exec(color) || [])[1];
    if (!parts) return null;
    const [r, g, b, a = 1] = parts.split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r, g, b, a };
  };
  const light = ({ r, g, b }) => [r, g, b].map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4)).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
  const name = (element) => {
    const text = (element.innerText || element.value || "").replace(/\s+/g, " ").trim().slice(0, 30);
    return element.id ? `#${element.id}` : text ? `"${text}"` : element.getAttribute("name") ? `[name=${element.getAttribute("name")}]` : element.tagName.toLowerCase();
  };
  const shown = (element) => {
    for (let at = element; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (Number(style.opacity) < 0.6 || style.visibility === "hidden" || style.clipPath !== "none" || (style.clip && style.clip !== "auto")) return false;
    }
    const box = element.getBoundingClientRect();
    return box.width > 8 && box.height > 8;
  };
  // The color behind an element, or null when a picture, a gradient or a see-through layer makes it a guess.
  const behind = (element) => {
    for (let at = element; at; at = at.parentElement) {
      const style = getComputedStyle(at);
      if (style.backgroundImage !== "none" || style.backdropFilter && style.backdropFilter !== "none" || style.mixBlendMode !== "normal") return null;
      const color = parse(style.backgroundColor);
      if (!color) return null;
      if (color.a === 1) return color;
      if (color.a > 0 || (at !== document.body && /absolute|fixed/.test(style.position))) return null;
    }
    return { r: 255, g: 255, b: 255 };
  };
  const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  while (words.nextNode()) {
    const text = words.currentNode.textContent.trim();
    const element = words.currentNode.parentElement;
    if (!text || !element || element.closest("script, style, template, noscript, svg, [aria-hidden=true]") || !element.getClientRects().length) continue;
    const broken = element.closest("pre, code, textarea, option, [contenteditable]") ? null : /\bInvalid Date\b|\[object Object\]|(?<![\w-])(?:NaN|undefined)(?![\w-])/.exec(text);
    if (broken && shown(element)) found.push({ kind: "broken", what: broken[0], where: name(element) });
    if (seen.has(element) || !/[\p{L}\p{N}]/u.test(text)) continue;
    seen.add(element);
    if (element.closest(":disabled, [aria-disabled=true]") || !shown(element)) continue;
    const style = getComputedStyle(element);
    const ink = parse(style.color);
    const ground = behind(element);
    if (!ink || ink.a < 1 || !ground || style.textShadow !== "none" || style.webkitTextFillColor !== style.color) continue;
    const [high, low] = [light(ink), light(ground)].sort((a, b) => b - a);
    const ratio = (high + 0.05) / (low + 0.05);
    if (ratio < 2) found.push({ kind: "faint", where: name(element), ratio: ratio.toFixed(1) });
  }
  const fields = [...document.querySelectorAll("input:not([type=hidden]):not([type=radio]):not([type=checkbox]):not([type=range]), select, textarea, button")].filter(shown);
  // Placed on purpose (a clear button inside a search box, a dialog over the page) is not lying on each other by mistake.
  const placed = (element) => {
    for (let at = element; at && at !== document.body; at = at.parentElement) if (/absolute|fixed|sticky/.test(getComputedStyle(at).position) || at.tagName === "DIALOG") return at;
    return null;
  };
  for (let first = 0; first < fields.length; first += 1) for (let second = first + 1; second < fields.length; second += 1) {
    const [a, b] = [fields[first].getBoundingClientRect(), fields[second].getBoundingClientRect()];
    const wide = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const high = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    if (wide < 4 || high < 4 || fields[first].contains(fields[second]) || placed(fields[first]) !== placed(fields[second])) continue;
    found.push({ kind: "overlap", where: name(fields[first]), other: name(fields[second]) });
  }
  return found;
}
const SIGHT = {
  broken: "the page shows no broken value",
  faint: "all text can be read against what is behind it",
  overlap: "no field lies on another"
};
const sightLine = (item) => (item.kind === "broken" ? `${item.where} shows ${item.what}` : item.kind === "faint" ? `${item.where} is nearly the color behind it, contrast ${item.ratio}` : `${item.where} and ${item.other}`);
// Looked at again after a moment, so a color on its way to another one is not taken for the final one.
async function lookAt(page, session) {
  const known = session.sight;
  if (!known) return;
  const where = `${new URL(page.url()).pathname} at ${page.viewportSize().width}px`;
  const fresh = (items) => items.filter((item) => !known.has(`${item.kind} ${sightLine(item)}`));
  if (!fresh(await page.evaluate(sightFacts)).length) return;
  await page.waitForTimeout(400);
  for (const item of fresh(await page.evaluate(sightFacts))) known.set(`${item.kind} ${sightLine(item)}`, { ...item, page: where });
}

// Sets every animation the page declares to the same moment and pauses it there: CSS animations and transitions and
// Web Animations through getAnimations(), SVG <animate> through the SVG clock. Returns counts, never page text.
function seekAnimations(ms) {
  let animations = 0;
  for (const animation of document.getAnimations ? document.getAnimations() : []) {
    animation.pause();
    animation.currentTime = ms;
    animations += 1;
  }
  let svgs = 0;
  for (const svg of document.querySelectorAll("svg")) {
    if (svg.pauseAnimations && svg.querySelector("animate, animateTransform, animateMotion, set")) {
      svg.pauseAnimations();
      svg.setCurrentTime(ms / 1000);
      svgs += 1;
    }
  }
  return { animations, svgs, canvas: document.querySelectorAll("canvas").length };
}

function focusFacts() {
  const element = document.activeElement;
  if (!element || element === document.body) return { tag: "body", button: false };
  const name = element.id ? `#${element.id}` : element.tagName.toLowerCase();
  return { tag: name, button: element.tagName === "BUTTON" || element.getAttribute("role") === "button" };
}

// Every page accepts confirm and alert dialogs, and answers a prompt with the text an "answer" step gave.
function watchPage(page, session) {
  page.on("dialog", (dialog) => {
    const text = dialog.type() === "prompt" ? session.answer : undefined;
    if (dialog.type() === "prompt") session.answer = "";
    dialog.accept(text).catch(() => {});
  });
  page.on("pageerror", (error) => session.pageErrors.push(String(error.message || error).split("\n")[0].slice(0, 100)));
  page.on("console", (message) => {
    if (message.type() !== "error") return;
    const text = message.text().split("\n")[0].slice(0, 100);
    // A request the app refused on purpose (a full class: 409, a bad name: 400) is logged by the browser as an error.
    // It is a note, not a failure; a missing file (404) and server errors (5xx) still fail.
    const refused = /Failed to load resource: the server responded with a status of (4(?!04)\d\d)/.exec(text);
    // "Failed to load resource" does not say which file: name it, without its query.
    const address = /^Failed to load resource/.test(text) && message.location ? message.location().url.split("?")[0].slice(-80) : "";
    if (refused) session.refused.push(refused[1]);
    else session.consoleErrors.push(address ? `${text}: ${address}` : text);
  });
}

// An expect line waits for the page the way a person would: it looks again every 100 ms for up to 3 seconds, so text
// that arrives after a fetch is not a false failure. The last look is what the report shows.
const expectWait = () => Number(process.env.UCA_PAGE_CHECK_WAIT_MS) || 3000; // Shorter only in the kit's own tests.
async function settle(look, ok, wait = expectWait()) {
  const until = Date.now() + wait;
  let seen = await look();
  while (!ok(seen) && Date.now() < until) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    seen = await look();
  }
  return seen;
}

// Where the text is against the window: a message below or above it is on the page, yet the user never sees it (23 Dec:
// three of three booking apps passed "expect text Booked" with the message off screen).
function findSeen(text) {
  const wanted = text.toLowerCase();
  const shows = (element) => (element.innerText || "").toLowerCase().includes(wanted);
  let nearest = null;
  for (const element of document.body.querySelectorAll("*")) {
    if (!shows(element) || [...element.children].some(shows)) continue;
    if (getComputedStyle(element).visibility === "hidden") continue;
    const box = element.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    const off = box.top < 0 ? box.top : Math.max(0, box.bottom - innerHeight);
    // Half of a tall block is enough when its first line is in view; a short message must be whole, give or take 4 px.
    const inView = box.top >= -4 && (off <= 4 || (box.height > innerHeight / 2 && box.top < innerHeight / 2));
    if (inView && box.right > 0 && box.left < innerWidth) return { state: "seen" };
    if (nearest === null || Math.abs(off) < Math.abs(nearest)) nearest = Math.round(off);
  }
  if (nearest !== null) return { state: "off", off: nearest };
  // What a message area says instead, so a wrong class name in the step does not look like a missing message.
  const says = [...document.querySelectorAll("[role=status], [role=alert], [aria-live], output")].map((area) => (area.innerText || "").replace(/\s+/g, " ").trim()).filter(Boolean).pop() || "";
  return { state: shows(document.body) ? "off" : "none", off: 0, says };
}

// What a big screen does not show. 29 Dec 2026: in 3 of 3 pub quiz scoreboards the last teams were below the edge of the
// projector, and every check had passed at phone and laptop width. Text is looked for, not boxes: a background may be
// larger than the screen. Out of view means above or below the window, or cut by a part that scrolls or hides the rest.
const BIG_SCREEN = { width: 1920, height: 1080 };
function beyondScreen() {
  const cut = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.data.replace(/\s+/g, " ").trim();
    const parent = node.parentElement;
    if (!text || /^(?:SCRIPT|STYLE|NOSCRIPT|TEMPLATE|OPTION)$/.test(parent.tagName) || !parent.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const box = range.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    let top = 0;
    let bottom = innerHeight;
    let forReaders = false; // Text for screen readers only, or a skip link waiting for the keyboard.
    for (let element = parent; element && element !== document.body && element !== document.documentElement; element = element.parentElement) {
      const style = getComputedStyle(element);
      const edge = element.getBoundingClientRect();
      if ((edge.width <= 2 && edge.height <= 2) || (style.position === "absolute" && edge.right <= 0) || (/absolute|fixed/.test(style.position) && edge.bottom <= 0)) forReaders = true;
      if (style.overflowY !== "visible") { top = Math.max(top, edge.top); bottom = Math.min(bottom, edge.bottom); }
      if (style.position === "fixed") break;
    }
    const middle = (box.top + box.bottom) / 2;
    if (!forReaders && (middle > bottom || middle < top)) cut.push(text.slice(0, 40));
  }
  return { cut, tall: Math.max(document.documentElement.scrollHeight, document.body.scrollHeight) };
}

// A message on the other side of a list from the button that was pressed is in view while the list is short and gone when
// it is long (27 Dec 2026: seen with three classes, 150 px above the screen with eight). Held in place, focused or
// scrolled to by the page's own script, it stays in view. "from" is where the pressed button was, in page coordinates.
// Two ways a page loses what the user gave it, which no step shows (29 Dec 2026: with two tabs open, two invoices got the
// number INV-0001 and one was gone, in 2 of 2 builds; "abc" as a price was saved as 0.00 without a word in one).
async function losesData() {
  let code = "";
  for (const script of document.scripts) code += `\n${script.src ? await fetch(script.src).then((answer) => answer.text()).catch(() => "") : script.textContent}`;
  const found = [];
  if (/localStorage\.setItem\([^;]*JSON\.stringify/.test(code) && !/["'`]storage["'`]|onstorage/.test(code)) found.push("the data is kept in the browser and two open tabs overwrite each other: listen for the \"storage\" event, and load the stored data again there");
  const zero = /(?:parseFloat|parseInt|Number)\([^;()]{0,40}\.value[^;()]{0,20}\)\s*\|\|\s*0\b/.exec(code);
  if (zero) found.push(`a number typed wrong is taken as 0 without a word (${zero[0]}): keep what was typed, say what is wrong, and save nothing`);
  return found;
}
// A file import that takes a file with a column missing and empties that column in the stored data (29 Dec 2026: 3 of 3
// tuition tools said "Loaded 2 students" and the phones and fees were gone). The steps' own CSV is given again, each time
// without one column. It counts only when stored values of that column are gone and the page neither asked nor kept them.
function csvRows(text) {
  const mark = (text.split(/\r?\n/, 1)[0].match(/[,;\t]/) || [","])[0];
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const row = rows[rows.length - 1];
    if (quoted && text[i] === '"' && text[i + 1] === '"') row[row.length - 1] += text[i++];
    else if (text[i] === '"') quoted = !quoted;
    else if (!quoted && text[i] === mark) row.push("");
    else if (!quoted && text[i] === "\n") rows.push([""]);
    else if (quoted || text[i] !== "\r") row[row.length - 1] += text[i];
  }
  return { mark, rows: rows.filter((row) => row.some(Boolean)) };
}
// The good file, not the broken one a step gives to see it refused: most columns, then the one given first.
function fullestCsv(steps) {
  const width = (step) => (csvRows(fs.readFileSync(step.full, "utf8")).rows[0] || []).length;
  return steps.filter((step) => step.kind === "upload" && /\.csv$/i.test(step.full)).sort((a, b) => width(b) - width(a))[0];
}
async function emptiedColumn(page, step) {
  const { mark, rows } = csvRows(fs.readFileSync(step.full, "utf8").replace(/^\uFEFF/, ""));
  if (rows.length < 2 || rows.length > 2000 || rows[0].length < 2 || rows[0].length > 12) return null;
  const stored = () => page.evaluate(() => JSON.stringify(Object.values(localStorage)));
  const give = async (cut) => {
    const text = rows.map((row) => row.filter((cell, index) => index !== cut).map((cell) => (/["\n]/.test(cell) || cell.includes(mark) ? `"${cell.replace(/"/g, '""')}"` : cell)).join(mark)).join("\n");
    const file = path.join(fs.mkdtempSync(path.join(require("node:os").tmpdir(), "uca-import-")), path.basename(step.full));
    fs.writeFileSync(file, `${text}\n`);
    try {
      await page.setInputFiles("[data-uca-upload]", file);
      await page.waitForTimeout(250);
    } finally {
      fs.rmSync(path.dirname(file), { recursive: true, force: true });
    }
    return stored();
  };
  let asked = false;
  page.on("dialog", () => { asked = true; });
  for (let cut = 0; cut < rows[0].length; cut++) {
    const before = await give(-1);
    asked = false;
    const after = await give(cut);
    const values = [...new Set(rows.slice(1).map((row) => row[cut] || ""))].filter((value) => value.length > 2 && before.includes(value));
    if (!asked && values.length && after.length > 10 && values.every((value) => !after.includes(value))) return rows[0][cut];
  }
  return null;
}
const LEAVES = "in view now, but it scrolls away with the page: with a longer list the user will not see it. Hold a message in place (position: fixed, as class \"notice\" in look.css does); scroll to a form";
async function mayLeave({ text, from }) {
  const wanted = text.toLowerCase();
  const shows = (element) => (element.innerText || "").toLowerCase().includes(wanted);
  const message = [...document.body.querySelectorAll("*")].find((element) => shows(element) && ![...element.children].some(shows) && element.getClientRects().length);
  if (!message || message.closest("dialog, [role=dialog]") || (document.activeElement !== document.body && document.activeElement.contains(message))) return false;
  for (let element = message; element && element !== document.body; element = element.parentElement) if (/fixed|sticky/.test(getComputedStyle(element).position)) return false;
  // The app put the cursor in a field beside the message: the browser scrolled there, with a list of any length.
  const field = document.activeElement;
  if (field.matches("input, select, textarea") && Math.abs(field.getBoundingClientRect().top - message.getBoundingClientRect().top) < innerHeight / 2) return false;
  const at = message.getBoundingClientRect().top + scrollY;
  const between = [...document.querySelectorAll("ul, ol, tbody, [role=list], div, section")].some((list) => {
    if (list.contains(message)) return false;
    const rows = [...list.children].filter((row) => row.tagName === list.children[0].tagName && row.querySelector("button") && row.getClientRects().length);
    // One row is enough in a real list: the check's own data often has one class where the studio has eight.
    if (rows.length < (/^(UL|OL|TBODY)$/.test(list.tagName) || list.getAttribute("role") === "list" ? 1 : 2)) return false;
    const top = rows[0].getBoundingClientRect().top + scrollY;
    const bottom = rows[rows.length - 1].getBoundingClientRect().bottom + scrollY;
    return (at < top && from > top) || (at > bottom - 1 && from < bottom);
  });
  if (!between) return false;
  for (const script of document.scripts) {
    const code = script.src ? await fetch(script.src).then((answer) => answer.text()).catch(() => "") : script.textContent;
    if (/scrollIntoView|scrollTo\b/.test(code)) return false;
  }
  return true;
}

// Headless Chromium sometimes hands a file:// page an empty localStorage after a reload (26 Dec 2026, in some tries; none
// over http). What was stored is put back and the page loaded again; an app that clears its own store still fails.
async function reloadPage(page) {
  const stored = page.url().startsWith("file:") ? await page.evaluate(() => ({ ...localStorage })) : {};
  await page.reload({ waitUntil: "load", timeout: 15000 });
  for (let attempt = 0; attempt < 3 && Object.keys(stored).length; attempt += 1) {
    const lost = await page.evaluate((items) => {
      if (localStorage.length) return false;
      for (const [key, value] of Object.entries(items)) localStorage.setItem(key, value);
      return true;
    }, stored);
    if (!lost) return;
    await page.reload({ waitUntil: "load", timeout: 15000 });
  }
}

// What the page has instead of an element a step names, so the next edit of the steps file is the last one.
function pageHas(kind) {
  const wanted = { type: "input:not([type=hidden]):not([type=file]), textarea, select", upload: "input[type=file]", click: "button, a[href], [role=button], summary, input[type=submit]" }[kind] || "main [id], body > [id]";
  const names = [...document.querySelectorAll(wanted)].filter((element) => kind === "upload" || element.getClientRects().length).map((element) => {
    if (element.id) return `#${element.id}`;
    if (element.getAttribute("name")) return `[name=${element.getAttribute("name")}]`;
    const label = (element.innerText || element.value || "").replace(/\s+/g, " ").trim();
    return kind === "click" && label ? `text=${label.slice(0, 30)}` : "";
  });
  return [...new Set(names.filter(Boolean))].slice(0, 6);
}
async function whyNot(page, step) {
  const count = await page.locator(step.selector).count().catch(() => 0);
  if (count) return `${count === 1 ? "it is on the page" : `${count} match, the first is used`}, but hidden, disabled or covered`;
  const has = await page.evaluate(pageHas, step.kind);
  return `nothing matches; the page has ${has.length ? has.join(", ") : "no such element with an id or name"}`;
}
// The same words in another form ("+91 98400 12345" typed, "+919840012345" shown): say how the page writes it.
function findOtherForm({ selector, text }) {
  const plain = (value) => value.toLowerCase().replace(/[\s()\-.,'’"]+/g, "");
  const wanted = plain(text);
  const root = selector ? document.querySelector(selector) : document.body;
  if (!root || wanted.length < 3) return "";
  const line = (root.innerText || "").split("\n").find((item) => plain(item).includes(wanted));
  return line ? line.replace(/\s+/g, " ").trim().slice(0, 60) : "";
}

// The first glance: where am I, what is this, what can I do next, what just happened (30 Dec 2026, the maintainer's list).
// Only what can be counted; what matters most is a person's call.
function firstGlance() {
  const found = [];
  const inView = (item) => { const box = item.getBoundingClientRect(); return box.width > 0 && box.height > 0 && box.top < innerHeight && box.bottom > 0 && box.left < innerWidth && box.right > 0 && getComputedStyle(item).visibility !== "hidden"; };
  const headings = [...document.querySelectorAll("h1, h2, [role=heading]")].filter(inView);
  if (!headings.length || !document.title.trim() || /^(?:document|untitled|index|vite app|react app|home)$/i.test(document.title.trim())) found.push("where am I: give the page a name in <title> and a heading that is on the first screen");
  const open = (item) => item.matches("[aria-current]:not([aria-current=false]), [aria-selected=true], [aria-pressed=true], [disabled], .active, .current, .selected, .on");
  for (const group of document.querySelectorAll("nav, [role=tablist]")) {
    const tabs = [...group.querySelectorAll("a, button, [role=tab]")].filter(inView);
    if (tabs.length > 1 && !tabs.some(open) && !tabs.some((tab) => tab.parentElement !== group && open(tab.parentElement))) { found.push("where am I: no tab shows which one is open (aria-current on it)"); break; }
  }
  const usable = [...document.querySelectorAll("button, a[href], input:not([type=hidden]), select, textarea, [role=button]")].filter((item) => inView(item) && !item.disabled);
  if (!usable.length) found.push("what can I do next: nothing on the first screen can be pressed or filled in");
  const buttons = [...document.querySelectorAll("button, [role=button]")].filter((item) => inView(item) && !item.disabled && item.innerText.trim().length > 2 && !item.closest("nav, [role=tablist]"));
  const paint = (item) => getComputedStyle(item).backgroundColor;
  const filled = buttons.filter((item) => !/^(?:transparent|rgba\(.*, 0\))$/.test(paint(item)));
  if (filled.length > 4 && filled.length === buttons.length && new Set(filled.map(paint)).size === 1) found.push(`what can I do next: ${filled.length} buttons look equally important: fill the main one, make the others outlines`);
  if (document.querySelector("form, input:not([type=hidden]), textarea") && !document.querySelector("[role=status], [role=alert], [aria-live], output, dialog")) found.push("what just happened: there is no place for messages (an element with role=\"status\")");
  return found;
}

// At the end of the steps, with entries on the page: two different actions with the same strong fill compete.
function rivals() {
  const seen = [...document.querySelectorAll("button, [role=button]")].filter((item) => {
    const box = item.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && !item.disabled && item.innerText.trim().length > 1 && !item.closest("nav, [role=tablist], dialog, [aria-pressed]");
  });
  const groups = new Map();
  for (const item of seen) {
    const paint = getComputedStyle(item).backgroundColor;
    const [r, g, b, a = 1] = (paint.match(/[\d.]+/g) || []).map(Number);
    if (a < 0.5 || (Math.max(r, g, b) - Math.min(r, g, b) < 24 && r > 200)) continue; // no fill, or a pale grey
    if (!groups.has(paint)) groups.set(paint, new Map());
    groups.get(paint).set(item.innerText.trim().replace(/\s+/g, " ").slice(0, 24), item);
  }
  for (const labels of groups.values()) {
    const forms = new Set([...labels.values()].map((item) => item.form && item.type === "submit" ? item.form : null));
    if (labels.size > 1 && labels.size < 5 && (forms.has(null) || forms.size < labels.size)) return [`what can I do next: ${[...labels.keys()].map((label) => `"${label}"`).join(" and ")} have the same strong fill: fill only the main action, make the others outlines`];
  }
  return [];
}

// Steps run on the current device's page; "device" opens a separate browser context, as a second phone or laptop.
async function runSteps(main, steps, report, session = { answer: "", pageErrors: [], consoleErrors: [], refused: [] }) {
  let leaves = false;
  let pressed = null; // Where the last click was; null after a page is opened.
  let shownBefore = null; // What the page said before that click, until the first expect line after it.
  const devices = new Map([["main", main]]);
  let page = main;
  let deviceName = "main";
  // Once five steps have failed the page is not where the steps think it is: the rest look only briefly, so a wrong
  // steps file ends in seconds and not in minutes.
  let missed = 0;
  const patience = () => (missed < 5 ? expectWait() : 300);
  const ask = (look, ok) => settle(look, ok, patience());
  const failedBefore = report.failed;
  for (const step of steps) {
    missed = report.failed - failedBefore;
    const where = `line ${step.number}: ${describe(step)}`;
    if (session.before && await session.before(step, page) === "stop") break; // uca-twist looks on, and may end the run here.
    try {
      if (step.kind === "device") {
        if (!devices.has(step.name)) {
          if (!session.browser) throw new Error("a second device needs a browser");
          const context = await session.browser.newContext({ viewport: { width: step.width || main.viewportSize().width, height: 800 } });
          const opened = await context.newPage();
          if (session.reduced) await opened.emulateMedia({ reducedMotion: "reduce" });
          watchPage(opened, session);
          await opened.goto(session.url, { waitUntil: "load", timeout: 15000 });
          devices.set(step.name, opened);
        } else if (step.width) await devices.get(step.name).setViewportSize({ width: step.width, height: 800 });
        page = devices.get(step.name);
        pressed = null;
        deviceName = step.name;
        report.pass(where);
      } else if (step.kind === "open") {
        // A page opened as a file has no "/": that is the page itself, and "/week.html" is the file beside it.
        const file = (session.url || page.url()).startsWith("file:");
        const url = file ? new URL(step.path.replace(/^\//, "") || session.url || page.url(), session.url || page.url()) : new URL(step.path, session.url || page.url());
        if (session.url && url.origin !== new URL(session.url).origin) throw new Error("only pages of the same local site");
        await page.goto(url.href, { waitUntil: "load", timeout: 15000 });
        pressed = null;
        report.pass(where);
      } else if (step.kind === "frame") {
        const moved = await page.evaluate(seekAnimations, step.ms);
        await page.waitForTimeout(50);
        const dir = path.join(session.cwd || process.cwd(), ".uca-workspace", "frames");
        fs.mkdirSync(dir, { recursive: true });
        const file = path.join(dir, `frame-${step.ms}ms-${deviceName}-${page.viewportSize().width}${session.reduced ? "-reduced" : ""}.png`);
        await page.screenshot({ path: file });
        const shown = path.relative(session.cwd || process.cwd(), file).split(path.sep).join("/");
        report.pass(`${where}: ${moved.animations} animation(s) and ${moved.svgs} animated SVG(s) set to ${step.ms} ms, saved ${shown}`);
        if (!moved.animations && !moved.svgs) report.note(`line ${step.number}: no CSS, Web Animations or SVG animation found${moved.canvas ? " (a canvas draws by script, which frame does not move)" : ""}: the picture shows the page as it is now`);
      } else if (step.kind === "motion-reduce") {
        for (const opened of devices.values()) await opened.emulateMedia({ reducedMotion: "reduce" });
        session.reduced = true;
        await page.goto(page.url(), { waitUntil: "load", timeout: 15000 });
        report.pass(`${where}: reduced motion on, page reloaded`);
      } else if (step.kind === "answer") {
        session.answer = step.text;
        report.pass(where);
      } else if (step.kind === "click") {
        const from = await page.evaluate((selector) => {
          try {
            return document.querySelector(selector).getBoundingClientRect().top + scrollY;
          } catch {
            return null;
          }
        }, step.selector);
        shownBefore = await page.evaluate(() => document.body.innerText).catch(() => null);
        await page.click(step.selector, { timeout: patience() });
        pressed = from;
        const focus = await page.evaluate(focusFacts);
        report.pass(where);
        if (focus.button) report.note(`after line ${step.number}, keyboard focus stays on ${focus.tag}: Space or Enter will press it again`);
      } else if (step.kind === "type") {
        // "type #form [name=phone] 98400" and "type [placeholder="Your name"] Asha": a selector may hold spaces, so the
        // shortest one that names a field wins (23 Dec: this cost three of five Haiku builds a check round).
        const words = `${step.selector} ${step.text}`.split(" ");
        const choices = words.slice(1).map((_, index) => ({ selector: words.slice(0, index + 1).join(" "), text: words.slice(index + 1).join(" ") }));
        const at = await ask(() => page.evaluate((selectors) => selectors.findIndex((selector) => {
          try {
            const target = document.querySelector(selector);
            return Boolean(target) && (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || target.isContentEditable);
          } catch {
            return false;
          }
        }), choices.map((choice) => choice.selector)), (found) => found >= 0);
        const field = choices[at] || step;
        if (at >= 0 && await page.evaluate((selector) => document.querySelector(selector).tagName === "SELECT", field.selector)) {
          const options = await page.evaluate((selector) => [...document.querySelector(selector).options].map((option) => ({ label: option.label.trim(), value: option.value })), field.selector);
          const option = options.find((item) => item.label === field.text) || options.find((item) => item.value === field.text) || options.find((item) => item.label.toLowerCase().includes(field.text.toLowerCase()));
          if (!option) throw new Error(`no option "${field.text}"; it has ${options.slice(0, 6).map((item) => item.label).join(", ")}`);
          // The user has the select in front of them when they change it; so has every message that shows beside it.
          await page.evaluate((selector) => document.querySelector(selector).scrollIntoView({ block: "center" }), field.selector);
          await page.selectOption(field.selector, option.label ? { label: option.label } : { value: option.value });
          report.pass(where);
          continue;
        }
        await page.fill(field.selector, field.text, { timeout: patience() }).catch((error) => {
          if (/not an <?input|not an input|HTMLInputElement/i.test(String(error.message))) throw new Error(`${step.selector} is not a field; name one, such as #name or [name=phone]`);
          throw error;
        });
        report.pass(where);
      } else if (step.kind === "upload") {
        // The step may name the label or the drop area; the file goes to the input that belongs to it.
        const mark = await ask(() => page.evaluate((selector) => {
          const named = document.querySelector(selector);
          const input = named && (named.matches("input[type=file]") ? named : named.control || named.querySelector("input[type=file]"));
          if (!input || input.type !== "file") return false;
          for (const old of document.querySelectorAll("[data-uca-upload]")) old.removeAttribute("data-uca-upload");
          input.setAttribute("data-uca-upload", "");
          return true;
        }, step.selector), Boolean);
        if (!mark) throw new Error("no file input");
        await page.setInputFiles("[data-uca-upload]", step.full);
        report.pass(where);
      } else if (step.kind === "reload") {
        await reloadPage(page);
        report.pass(where);
      } else if (step.kind === "press") {
        await page.keyboard.press(step.key);
        report.pass(where);
      } else if (step.kind === "wait") {
        await page.waitForTimeout(step.ms);
        report.pass(where);
      } else if (step.kind === "expect-text") {
        const answers = shownBefore;
        shownBefore = null;
        const found = await ask(() => page.evaluate((text) => { const shown = document.body.innerText; return shown.includes(text) ? "exact" : shown.toLowerCase().includes(text.toLowerCase()) ? "case" : ""; }, step.text), (seen) => seen === "exact");
        if (found === "case") report.pass(`${where} (on screen in other letter case, as CSS can show it)`);
        else if (found) {
          report.pass(where);
          // The answer to a press, checked with "expect text": the same question as for "expect seen" (29 Dec 2026).
          if (!leaves && pressed !== null && answers !== null && !answers.includes(step.text) && await page.evaluate(mayLeave, { text: step.text, from: pressed })) {
            leaves = true;
            report.note(`${where}: ${LEAVES}`);
          }
        }
        else {
          const other = await page.evaluate(findOtherForm, { text: step.text });
          report.fail(where, other ? `the page writes it "${other}"` : "not on the page");
        }
      } else if (step.kind === "expect-text-in") {
        const found = await ask(() => page.evaluate(({ selector, text, max }) => {
          const target = document.querySelector(selector);
          if (!target) return { exists: false };
          const shown = (target.innerText || target.textContent || "").replace(/\s+/g, " ").trim();
          const match = shown.includes(text) ? "exact" : shown.toLowerCase().includes(text.toLowerCase()) ? "case" : "";
          return { exists: true, match, shown: shown.slice(0, max) + (shown.length > max ? "…" : "") };
        }, { selector: step.selector, text: step.text, max: SHOWN_TEXT }), (seen) => seen.exists && seen.match === "exact");
        if (!found.exists) report.fail(where, await whyNot(page, step));
        else if (found.match === "case") report.pass(`${where} (on screen in other letter case, as CSS can show it)`);
        else if (found.match) report.pass(where);
        else {
          const other = await page.evaluate(findOtherForm, step);
          report.fail(where, other ? `the page writes it "${other}"` : `${step.selector} shows "${found.shown}"`);
        }
      } else if (step.kind === "expect-seen") {
        const found = await ask(() => page.evaluate(findSeen, step.text), (seen) => seen.state === "seen");
        const side = found.off ? ` (${Math.abs(found.off)} px ${found.off < 0 ? "above" : "below"} the window)` : "";
        if (found.state === "seen" && !leaves && pressed !== null && await page.evaluate(mayLeave, { text: step.text, from: pressed })) {
          leaves = true;
          report.note(`${where}: ${LEAVES}`);
        }
        report.check(found.state === "seen", where, found.state === "off" ? `on the page but off screen${side}: the user does not see it` : `not on the page${found.says ? `; its message area says "${found.says.slice(0, SHOWN_TEXT * 2)}"` : ""}`);
      } else if (step.kind === "expect-visible") {
        const visible = await ask(() => page.isVisible(step.selector), Boolean);
        report.check(visible, where, visible ? "" : `not visible: ${await whyNot(page, step)}`);
      } else if (step.kind === "expect-fits") {
        const before = page.viewportSize();
        await page.setViewportSize(BIG_SCREEN);
        await page.waitForTimeout(150);
        const { cut, tall } = await page.evaluate(beyondScreen);
        await page.setViewportSize(before);
        report.check(!cut.length, where, `at ${BIG_SCREEN.width}x${BIG_SCREEN.height} ${cut.length} text(s) are out of view, such as "${cut[cut.length - 1]}"${tall > BIG_SCREEN.height ? `, and the page is ${tall} px tall` : ""}: nobody scrolls a big screen, so size the rows from the window's height and their number, or use columns`);
      } else if (step.kind === "expect-count") {
        const count = await ask(() => page.locator(step.selector).count(), (seen) => seen === step.count);
        report.check(count === step.count, where, `found ${count}`);
      } else if (step.kind === "expect-focus") {
        const focused = await page.evaluate((selector) => { const target = document.querySelector(selector); return Boolean(target) && document.activeElement === target; }, step.selector);
        const focus = await page.evaluate(focusFacts);
        report.check(focused, where, `focus is on ${focus.tag}`);
      }
    } catch (error) {
      const message = String(error.message || error).split("\n")[0].slice(0, 160);
      const lost = step.selector && /Timeout|exceeded|no file input/.test(message);
      const why = lost ? await whyNot(page, step).catch(() => "") : "";
      report.fail(where, why || message);
    }
    if (/^(click|open|device|reload|press|upload)$/.test(step.kind)) await lookAt(page, session).catch(() => {});
    if (session.after) await session.after(step, page);
  }
  await lookAt(page, session).catch(() => {});
  if (session.end) await session.end([...devices.values()]);
  for (const [name, opened] of devices) if (name !== "main") await opened.context().close().catch(() => {});
}

function makeReport() {
  const lines = [];
  let failed = 0;
  let passed = 0;
  let notes = 0;
  return {
    pass(text) { passed += 1; lines.push({ kind: "ok", text }); },
    fail(text, why) { failed += 1; lines.push({ kind: "FAIL", text: why ? `${text} (${why})` : text }); },
    check(ok, text, why) { if (ok) this.pass(text); else this.fail(text, why); },
    note(text) { notes += 1; lines.push({ kind: "note", text }); },
    heading(text) { lines.push({ kind: "", text }); },
    get failed() { return failed; },
    print(out) {
      // Failures and notes first, then as many passes as fit: the reader needs the problems.
      const important = lines.filter((line) => line.kind === "FAIL" || line.kind === "note" || line.kind === "");
      const shown = important.length > MAX_LINES ? important.slice(0, MAX_LINES) : lines.length > MAX_LINES ? important : lines;
      for (const line of shown) out(line.kind ? `${line.kind.padEnd(4)}  ${line.text}` : line.text);
      const hidden = lines.length - shown.length;
      // A cut list still names every failing step, so nothing downstream can take a hidden failure for a pass.
      const cut = important.slice(MAX_LINES).filter((line) => line.kind === "FAIL").map((line) => (/^line (\d+):/.exec(line.text) || [])[1]).filter(Boolean);
      if (cut.length) out(`Also failing, lines: ${cut.join(", ")}`);
      if (hidden > 0) out(`(${hidden} more line(s) not shown${cut.length ? "" : ", none of them a failing step"})`);
      const verdict = failed ? "FAILED" : this.staticOnly ? "STATIC ONLY (nothing was run in a browser)" : "PASSED";
      out(`${verdict}: ${passed} passed, ${failed} failed, ${notes} note(s).`);
    }
  };
}

async function main(argv = process.argv.slice(2), { out = console.log, err = console.error, cwd = process.cwd() } = {}) {
  if (argv.includes("--help") || argv.includes("-h")) {
    out(usage());
    return 0;
  }
  let options;
  let target;
  let steps = [];
  try {
    options = parseArgs(argv);
    target = resolveTarget(options.target, cwd);
    if (options.steps) {
      const stepsFile = path.resolve(cwd, options.steps);
      if (!fs.existsSync(stepsFile)) throw new Error(`No such steps file: ${options.steps}`);
      const parsed = readSteps(stepsFile, cwd);
      if (parsed.errors.length) throw new Error(`Steps file: ${parsed.errors.slice(0, 5).join("; ")}`);
      steps = parsed.steps;
    }
  } catch (error) {
    err(`Error: ${error.message}\n\nRun with --help for usage.`);
    return 2;
  }

  const report = makeReport();
  const opened = await openBrowser();
  const browser = opened && opened.browser;

  if (!browser) {
    if (!target.file) {
      err(`Error: no browser is available (no Playwright, Chrome, Edge or Chromium could start), and a localhost page cannot be read without one. ${NO_BROWSER_NEXT}`);
      return 3;
    }
    report.staticOnly = true;
    report.heading("static checks only: no browser (no Playwright, Chrome, Edge or Chromium could start); steps not run");
    const { results, ids } = staticChecks(fs.readFileSync(target.file, "utf8"));
    for (const result of results) report.check(result.ok, result.text);
    for (const step of steps.filter((item) => item.selector && /^#[\w-]+$/.test(item.selector))) {
      report.check(ids.has(step.selector.slice(1)), `line ${step.number}: ${step.selector} exists in the HTML (not run)`, "no element with that id");
    }
    if (steps.length) report.note(`${steps.length} step(s) not run. ${NO_BROWSER_NEXT}`);
    report.print(out);
    return report.failed ? 1 : 0;
  }

  report.heading(`browser: ${opened.name}`);
  const sight = new Map();
  const lost = new Set();
  try {
    for (const width of options.widths) {
      report.heading(`width ${width}px`);
      const page = await browser.newPage({ viewport: { width, height: 800 } });
      const session = { sight, browser, url: target.url, cwd, answer: "", pageErrors: [], consoleErrors: [], refused: [] };
      const { pageErrors, consoleErrors } = session;
      watchPage(page, session);
      try {
        await page.goto(target.url, { waitUntil: "load", timeout: 15000 });
      } catch (error) {
        err(`Error: the page could not be opened: ${String(error.message || error).split("\n")[0]}`);
        return 3;
      }
      // Steps run once, at the first width; the other widths check layout only.
      if (width === options.widths[0]) {
        await runSteps(page, steps, report, session);
        for (const line of await page.evaluate(firstGlance).catch(() => [])) report.note(`first glance, ${line}`);
      }
      for (const line of await page.evaluate(rivals).catch(() => [])) if (!lost.has(line)) { lost.add(line); report.note(`first glance, ${line}`); }
      const facts = await page.evaluate(pageFacts);
      if (facts.overflow > 0 && facts.clipped) report.note(`no sideways scroll, but ${facts.overflow}px of the page is cut off by overflow-x hidden or clip: make sure nothing the user needs is in it`);
      else report.check(facts.overflow === 0, "no horizontal overflow", `${facts.overflow}px wider than the window`);
      report.check(facts.imagesWithoutAlt === 0, "every image has alt", `${facts.imagesWithoutAlt} without alt`);
      report.check(facts.unnamed === 0, "every control has a name", `${facts.unnamed} without a label or text`);
      await lookAt(page, session).catch(() => {});
      report.check(pageErrors.length === 0, "no page errors", pageErrors[0]);
      report.check(consoleErrors.length === 0, "no console errors", consoleErrors[0]);
      for (const line of await page.evaluate(losesData).catch(() => [])) if (!lost.has(line)) {
        lost.add(line);
        report.note(`data can be lost: ${line}`);
      }
      const given = width === options.widths[0] && fullestCsv(steps);
      const column = given && await emptiedColumn(page, given).catch(() => null);
      if (column) report.note(`data can be lost: the file without its column "${column}" was taken as good, and what was stored from it is gone: refuse such a file and name the missing column, or keep the stored values`);
      if (session.refused.length) report.note(`the app refused ${session.refused.length} request(s) (status ${[...new Set(session.refused)].join(", ")}): fine if a step tests a refusal, else check why`);
      await page.close();
    }
    for (const [kind, text] of Object.entries(SIGHT)) {
      const items = [...sight.values()].filter((item) => item.kind === kind);
      if (items.length) report.fail(text, items.slice(0, 4).map((item) => `${sightLine(item)} on ${item.page}`).join("; ") + (items.length > 4 ? `; and ${items.length - 4} more` : ""));
    }
  } finally {
    await browser.close();
  }
  report.print(out);
  return report.failed ? 1 : 0;
}

if (require.main === module) main().then((code) => { process.exitCode = code; });

module.exports = { main, parseArgs, parseSteps, readSteps, resolveTarget, staticChecks, browserCandidates, findBrowser, keyDefinition, openBrowser, makeReport, runSteps, watchPage };
