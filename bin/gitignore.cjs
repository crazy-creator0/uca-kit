"use strict";

// The kit's block in .gitignore: hide the files the installer wrote from git, or show them again.
// Only lines between the two markers are ever written or removed; every other line is the user's.
// This module never runs git. Files already committed stay tracked until the user runs the
// `git rm --cached` command it prints.

const fs = require("node:fs");
const path = require("node:path");

const START = "# >>> UCA Kit (added by the kit installer; remove this block to share the kit with your team)";
const END = "# <<< UCA Kit";
// Folders that hold only kit files, so one line hides each. Anything else is listed file by file,
// because a folder such as scripts/ or .claude/ may also hold the user's own files.
const KIT_FOLDERS = [".agents/", ".uca/", ".uca-workspace/"];

function isGitRepo(projectRoot) {
  try {
    return fs.existsSync(path.join(projectRoot, ".git"));
  } catch {
    return false;
  }
}

// Lines for the block, from the paths the manifest records. Paths are anchored at the project root
// ("/AGENTS.md"), so a file with the same name deeper in the project is not hidden.
function blockLines(files) {
  const lines = new Set(KIT_FOLDERS.map((folder) => `/${folder}`));
  for (const file of files) {
    const posix = String(file).split(path.sep).join("/");
    if (KIT_FOLDERS.some((folder) => posix.startsWith(folder))) continue;
    lines.add(`/${posix}`);
  }
  return [...lines].sort();
}

function gitignorePath(projectRoot) {
  const file = path.join(projectRoot, ".gitignore");
  try {
    if (fs.lstatSync(file).isSymbolicLink()) throw new Error(".gitignore is a symbolic link; it is left alone");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return file;
}

function readText(file) {
  try {
    return fs.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

// The text with the kit's block taken out. An unfinished block (a start marker with no end) is
// left as it is, so a hand-edited file never loses lines.
function withoutBlock(text) {
  const lines = text.split(/\r?\n/);
  const start = lines.indexOf(START);
  if (start === -1) return { text, found: false };
  const end = lines.indexOf(END, start + 1);
  if (end === -1) return { text, found: false, broken: true };
  lines.splice(start, end - start + 1);
  // The block was added after one blank line; take that line out with it.
  if (start > 0 && lines[start - 1] === "" && (start === lines.length || lines[start] === "")) lines.splice(start - 1, 1);
  return { text: lines.join("\n"), found: true };
}

function hasBlock(projectRoot) {
  const text = readText(path.join(projectRoot, ".gitignore"));
  return text !== null && withoutBlock(text).found;
}

// Add or refresh the block. Returns what changed; writes nothing when dryRun is set.
function addBlock(projectRoot, files, { dryRun = false } = {}) {
  const file = gitignorePath(projectRoot);
  const before = readText(file);
  const current = before === null ? { text: "", found: false } : withoutBlock(before);
  if (current.broken) throw new Error(`.gitignore has "${START.slice(0, 16)}..." without "${END}"; fix it by hand first`);
  const lines = blockLines(files);
  const base = current.text.replace(/\s+$/, "");
  const next = `${base ? `${base}\n\n` : ""}${START}\n${lines.join("\n")}\n${END}\n`;
  if (!dryRun && next !== before) fs.writeFileSync(file, next, "utf8");
  return { file, lines, created: before === null, changed: next !== before };
}

// Take the block out. A .gitignore that held nothing but the block is deleted.
function removeBlock(projectRoot, { dryRun = false } = {}) {
  const file = gitignorePath(projectRoot);
  const before = readText(file);
  if (before === null) return { removed: false, deletedFile: false };
  const current = withoutBlock(before);
  if (!current.found) return { removed: false, deletedFile: false, broken: Boolean(current.broken) };
  const rest = current.text.replace(/\s+$/, "");
  if (!dryRun) {
    if (rest === "") fs.unlinkSync(file);
    else fs.writeFileSync(file, `${rest}\n`, "utf8");
  }
  return { removed: true, deletedFile: rest === "" };
}

// A plain check, not git's own matcher: does any line of .gitignore cover a root .env file?
function envIgnored(projectRoot) {
  const text = readText(path.join(projectRoot, ".gitignore"));
  if (text === null) return false;
  return text.split(/\r?\n/).map((line) => line.trim()).some((line) => /^\/?(\*\*\/)?(\.env|\.env\*|\*\.env|\.env\.\*)$/.test(line));
}

function untrackHint(lines) {
  return `Files you already committed stay in git until you run: git rm -r --cached --ignore-unmatch ${lines.map((line) => `"${line.replace(/^\//, "")}"`).join(" ")}`;
}

module.exports = { END, KIT_FOLDERS, START, addBlock, blockLines, envIgnored, hasBlock, isGitRepo, removeBlock, untrackHint, withoutBlock };
