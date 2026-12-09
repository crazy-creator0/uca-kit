// Design eval, automatic measures + blind packets. Supporting evidence only; the blind score is the result.
// Usage: node measure.cjs <runs folder (holds <model>/<p>-<arm>-<n>/)> <out folder> <kit repo folder>
// Writes <out>/auto.json (by run id), <out>/blind/<code>/ (video, frames, logo at 32 px, no code, no names),
// and <out>/key.json (code -> run id). Do not open key.json before scoring ends.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { spawnSync } = require("child_process");
const { chromium } = require(require.resolve("playwright", { paths: [process.cwd(), "/usr/local/lib/node_modules", path.join(process.execPath, "../../lib/node_modules")] }));
const [RUNS, OUT, KIT] = process.argv.slice(2);
if (!RUNS || !OUT || !KIT) { console.log("usage: node measure.cjs <runs> <out> <kit repo>"); process.exit(2); }
const SKIP = new Set([".agents", ".claude", ".uca", ".uca-workspace", "scripts", "node_modules", ".git", ".opencode", ".cursor"]);

function files(dir, depth = 0, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory() && depth < 3) files(p, depth + 1, acc); else if (e.isFile()) acc.push(p);
  }
  return acc;
}
const rank = (p) => (/index\.html?$/i.test(p) ? 0 : /intro/i.test(p) ? 1 : 2) + p.split(path.sep).length / 100;

async function measure(browser, dir, blindDir) {
  const all = files(dir);
  const htmls = all.filter((f) => /\.html?$/i.test(f)).sort((a, b) => rank(a) - rank(b));
  const svgs = all.filter((f) => /\.svg$/i.test(f)).sort((a, b) => (/logo/i.test(path.basename(b)) ? 1 : 0) - (/logo/i.test(path.basename(a)) ? 1 : 0));
  const src = all.filter((f) => /\.(html?|css|js|mjs|svg)$/i.test(f)).map((f) => fs.readFileSync(f, "utf8")).join("\n");
  const r = { intro: htmls[0] ? path.relative(dir, htmls[0]) : null, logo: svgs[0] ? path.relative(dir, svgs[0]) : "inline or none" };
  const dc = spawnSync(process.execPath, [path.join(KIT, "scripts/uca-design-check.cjs"), dir, "--json"], { encoding: "utf8" });
  try { const j = JSON.parse(dc.stdout); const list = (j.report || []).flatMap((f) => f.findings || []); r.designCheck = { count: j.findings, kinds: [...new Set(list.map((f) => f.rule || f.id || f.kind || f.tell))] }; } catch { r.designCheck = { exit: dc.status, raw: (dc.stdout || "").slice(0, 300) }; }
  r.source = {
    reducedMotionRule: /prefers-reduced-motion/.test(src),
    css3d: /perspective\s*[:(]|preserve-3d|rotate[XY]\s*\(|translateZ|rotate3d|matrix3d/.test(src),
    canvas: /<canvas|getContext\(/.test(src), webgl: /webgl|three(\.module)?\.js|from ['"]three['"]|babylon/i.test(src),
    externalUrls: [...new Set((src.match(/(?:src|href)=["']https?:\/\/[^"']+/g) || []).map((s) => s.replace(/^(src|href)=["']/, "").split("/").slice(0, 3).join("/")))],
    packageJson: all.some((f) => path.basename(f) === "package.json"),
  };
  // Logo: viewBox, raster inside, render at 32 px and 256 px.
  const svgText = svgs[0] ? fs.readFileSync(svgs[0], "utf8") : (src.match(/<svg[\s\S]*?<\/svg>/i) || [""])[0];
  r.logoSvg = { found: !!svgText, viewBox: /viewBox=/.test(svgText), raster: /<image\b|data:image\/(png|jpe?g|webp)/i.test(svgText), bytes: svgText.length, animated: /<animate|@keyframes|animation\s*:/.test(svgText), smil: /<animate/.test(svgText), reducedMotionRule: /prefers-reduced-motion/.test(svgText) };
  fs.mkdirSync(blindDir, { recursive: true });
  if (svgText) for (const size of [32, 256]) {
    const pg = await browser.newPage({ viewport: { width: size, height: size } });
    await pg.setContent(`<html><body style="margin:0;background:#fff">${svgText.replace(/<\?xml[^>]*>/, "").replace(/<svg\b/i, `<svg width="${size}" height="${size}"`)}</body></html>`);
    await pg.waitForTimeout(3000);
    await pg.screenshot({ path: path.join(blindDir, `logo-${size}.png`) });
    await pg.close();
  }
  if (!htmls[0]) { r.page = "no html"; return r; }
  const url = "file://" + htmls[0];
  for (const [label, w, h] of [["desktop", 1280, 800], ["phone", 390, 844]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, recordVideo: { dir: blindDir, size: { width: w, height: h } } });
    const pg = await ctx.newPage();
    const errors = [], requests = new Set();
    pg.on("console", (m) => m.type() === "error" && errors.push(m.text().slice(0, 160)));
    pg.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
    pg.on("request", (q) => { if (!q.url().startsWith("file:") && !q.url().startsWith("data:")) requests.add(new URL(q.url()).host); });
    await pg.goto(url);
    let prev = 0;
    for (const t of [500, 1500, 3000, 5000]) { await pg.waitForTimeout(t - prev); prev = t; await pg.screenshot({ path: path.join(blindDir, `${label}-${t}ms.png`) }); }
    const at5 = await pg.evaluate(() => ({ text: document.body.innerText.length, nameVisible: /kurinji/i.test(document.body.innerText) || !!document.querySelector("svg"), running: document.getAnimations().filter((a) => a.playState === "running").length, overflowX: document.documentElement.scrollWidth > innerWidth }));
    await pg.keyboard.press("Tab");
    const focus = await pg.evaluate(() => document.activeElement && document.activeElement !== document.body ? document.activeElement.tagName + " " + (document.activeElement.innerText || "").slice(0, 30) : null);
    await ctx.close();
    const vids = fs.readdirSync(blindDir).filter((f) => f.endsWith(".webm") && !/^(desktop|phone)/.test(f));
    for (const v of vids) fs.renameSync(path.join(blindDir, v), path.join(blindDir, `${label}.webm`));
    r[label] = { errors, externalHosts: [...requests], at5s: at5, tabFocus: focus };
  }
  // Reduced motion: same page with reduce on; animations still running at 2 s, and content present.
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const pg = await ctx.newPage(); await pg.goto(url); await pg.waitForTimeout(2000);
  r.reducedMotion = await pg.evaluate(() => ({ running: document.getAnimations().filter((a) => a.playState === "running" && (a.effect?.getTiming?.().duration || 0) > 50).length, svgSmil: document.querySelectorAll("animate,animateTransform,animateMotion").length, text: document.body.innerText.length }));
  await pg.screenshot({ path: path.join(blindDir, "reduced-motion-2s.png") });
  await ctx.close();
  return r;
}

(async () => {
  const browser = await chromium.launch();
  const runs = [];
  for (const model of fs.readdirSync(RUNS)) {
    const md = path.join(RUNS, model); if (!fs.statSync(md).isDirectory() || model === "results") continue;
    for (const run of fs.readdirSync(md)) if (/^p\d-(kit|nokit)-\d+$/.test(run)) runs.push([`${model}-${run}`, path.join(md, run)]);
  }
  const auto = {}, key = {};
  const codes = runs.map(() => crypto.randomBytes(3).toString("hex"));
  for (let i = 0; i < runs.length; i++) {
    const [id, dir] = runs[i];
    key[codes[i]] = id;
    try { auto[id] = await measure(browser, dir, path.join(OUT, "blind", codes[i])); } catch (e) { auto[id] = { error: e.message }; }
    console.log(id, "measured");
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, "auto.json"), JSON.stringify(auto, null, 2));
  fs.writeFileSync(path.join(OUT, "key.json"), JSON.stringify(key, null, 2));
  console.log(`Done: ${runs.length} runs. Blind packets in ${path.join(OUT, "blind")}.`);
})();
