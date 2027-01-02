"use strict";

// Private things that have no shape of their own: a home address, a birth date, something about health, an ID number,
// bank details, a salary, a note about a person. Used by uca-open-data.cjs; it runs nothing by itself.
//
// 2 Jan 2027: only phone numbers and mail addresses counted, because their shape gives them away. The field that a value
// was typed into says the rest: its name, its label and the name it is kept under, in the languages forms are written in.

const fs = require("node:fs");
const path = require("node:path");

// Words as a form or a data field spells them: "geburtsDatum", "date_of_birth" and "Né le" become plain small words.
const plain = (text) => String(text).replace(/([a-z\d])([A-Z])/g, "$1 $2").normalize("NFD").replace(/\p{M}/gu, "").replace(/ß/g, "ss").replace(/[^\p{L}\p{N}]+/gu, " ").toLowerCase().trim();
const KINDS = {
  "birth date": /\bdob\b|birth|\bborn\b|gebu?rt|geboren|geb dat|naissance|\bnee? le\b|nacimiento|\bnacido|nascita|\bnato\b|nascimento|fodsels|fodelse|fodt|urodz|syntyma|\bjanam/,
  "bank details": /\biban\b|\bbic\b|\bbank|kontonummer|\bkonto\b|kontoverb|sort code|routing n|account n(?:umber|o|r)\b|compte bancaire|coordonnees bancaires|\brib\b|cuenta bancaria|numero de cuenta|conto corrente|conta bancaria|rekening|credit card|card number|kreditkarte/,
  "ID number": /passport|passeport|pasaporte|passaporto|reisepass|\bausweis|personalausweis|national id|\bid (?:card|number|no|nr)\b|identity (?:card|number)|identification number|social security|\bssn\b|aadhaar|\bpan (?:no|number|card)|driv\w+ licen|fuhrerschein|steuer ?(?:id|nummer)|tax (?:id|number)|sozialversicherung|versicherten(?:nummer|nr)|svnr|\bdni\b|\bnie\b|\bcpf\b|codice fiscale|\bbsn\b|personnummer|cpr (?:nr|nummer)|carte d identite|securite sociale|\bnir\b|identity doc|\bpesel\b/,
  "salary": /salar|salair|\bwages?\b|\bpay (?:per|rate)|\bpayroll|hourly (?:pay|rate)|gehalt|stundenlohn|\blohn|sueldo|nomina\b|stipendio|retribuzion|\bloon\b|\blon\b|\bincome\b|einkommen|\brevenu|\bingresos\b|remuneration|wynagrodz/,
  "health": /health|allerg|medic|diagnos|symptom|\billness|disease|disabilit|blood (?:type|group|pressure)|pregnan|injur|prescri|treatment|krank|gesundheit|diagnose|unvertraglich|blutgruppe|beschwerde|behinderung|\bsante\b|maladie|traitement|ordonnance|\bsalud\b|enfermedad|dolencia|\bsalute\b|malattia|patolog|\bsaude\b|doenca|gezondheid|ziekte|klachten|\bhelse|sykdom|sygdom|halsa|sjukdom/,
  "home address": /address|adress|anschrift|\bstrasse|\bstreet\b|\brue\b|domicil|wohnort|direccion|\bcalle\b|indirizzo|\bendereco|morada|\badres|straat|\bbostad|\bwhere (?:you|they) live/,
  "note about a person": /\bnot(?:e|es|iz|izen|a|as|at|ater)\b|remark|comment|bemerk|anmerk|observa|opmerking|annotazion|vermerk|\bassessment\b|beurteilung|\bcase (?:notes?|history)/
};
const PERSON = /\b(?:first|last|full|family|given|sur|sir) ?name|\bname\b(?! of the)|patient|member\b|guest|customer|client|\bchild|\bkid\b|student|pupil|tenant|resident|employee|worker|volunteer|donor|applicant|candidate|participant|parent|vorname|nachname|kund(?:e|in)|mitglied|bewohner|mieter|mitarbeiter|schuler|\bkind\b|gast\b|\bnom\b|prenom|eleve|locataire|salarie|nombre|apellido|cliente|socio|alumn|inquilin|emplead|\bnome\b|cognome|paziente|dipendente|\bnaam\b|klant|huurder|\bnavn\b|\bnamn\b|phone|mobil|\btel\b|telefon|\bmail\b|birth|geburt/;
// The same words about a thing or a place that everybody may know.
const PLACE = /shop|store|venue|event|branch|office|company|business|firm|restaurant|\bcafe|studio|club|market|school|church|museum|librar|hall|meeting|\bstop\b|station|filiale|\bladen|geschaft|betrieb|veranstalt|\bort\b|treffpunkt|boutique|magasin|\blieu\b|salle|evenement|tienda|local\b|negozio|sede\b|locale|loja|winkel|zaal|butik|kontor|ip address|web address|web ?site|pickup point|collection point|abholort/;
const NO_PERSON = {
  salary: /\bjobs?\b|vacanc|stelle(?:n|\b)|ausschreib|job offer|offre|oferta|posting|position/,
  health: /\bdish|menu\b|recipe|\bfood|\bcake|gericht|speise|rezept|\bplat\b|plato|piatto|ingredient|zutat|product|produkt|\bplant/,
  "bank details": /donat|spende|\bdon\b|donacion|club account|our account|vereinskonto/
};
const HOME = /\bhome\b|private|privat|\bwohn|domicil|resident|deliver|liefer|livraison|entrega|consegna|customer|kunde|patient|member|mitglied|tenant|mieter|\bwhere (?:you|they) live/;
const ASIDE = /private|privat|internal|intern\b|confidential|vertraulich|confidentiel|interno|interna|staff only|only staff|about (?:the|this) (?:person|guest|customer|member|child|patient|tenant)/;

// "Allowed: birthdays are for everyone" in the plan: the app's own rule, and no finding.
const allowedLines = (planText) => [...planText.matchAll(/^[\s*#>-]*allowed\b[^:\n]{0,30}:\s*(.+)$/gim)].flatMap((match) => match[1].split(/;\s+/));

// What a field is called: its selector, its label, its hint, as the files of the app write them.
function labelsIn(sources) {
  const named = new Map();
  const add = (name, words) => { if (name && words) named.set(name, `${named.get(name) || ""} ${words.replace(/<[^>]*>|\$\{[^}]*\}/g, " ")}`); };
  const attribute = (tag, name) => (new RegExp(`\\b${name}=\\\\?["']([^"'\\\\]*)`, "i").exec(tag) || [])[1] || "";
  for (const text of sources) {
    for (const match of text.matchAll(/<label\b[^>]*\bfor=\\?["']([^"'\\]+)\\?["'][^>]*>([\s\S]{1,160}?)<\/label>/gi)) add(match[1], match[2]);
    for (const match of text.matchAll(/<label\b[^>]*>([\s\S]{0,200}?)(<(?:input|textarea|select)\b[^>]*>)/gi)) if (!/<\/label>/i.test(match[1])) { add(attribute(match[2], "id"), match[1]); add(attribute(match[2], "name"), match[1]); }
    for (const [tag] of text.matchAll(/<(?:input|textarea|select)\b[^>]*>/gi)) for (const name of [attribute(tag, "id"), attribute(tag, "name")]) add(name, ["id", "name", "placeholder", "aria-label", "autocomplete", "title"].map((each) => attribute(tag, each)).join(" "));
  }
  return named;
}
const SOURCE = /\.(?:html?|[cm]?js|jsx|ts|tsx|vue|svelte|py|rb|php|ejs|hbs|njk|pug)$/i;
function sourcesIn(dir, skip, from = dir, depth = 0) {
  const texts = [];
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const full = path.join(from, entry.name);
    if (entry.isDirectory()) { if (!skip.test(entry.name) && !entry.name.startsWith(".") && depth < 4) texts.push(...sourcesIn(dir, skip, full, depth + 1)); } else if (SOURCE.test(entry.name) && fs.statSync(full).size < 2000000) texts.push(fs.readFileSync(full, "utf8"));
  }
  return texts;
}

const kindOf = (about) => Object.keys(KINDS).find((kind) => KINDS[kind].test(about)) || "";
// A value that says something: "none" in the field for allergies is nobody's secret.
const says = (kind, value) => {
  if (/^(?:none|no|nothing|n\/?a|keine?|nein|aucune?|non|ning\w+|nessun\w*|geen|ingen|-+|test)$/i.test(value.trim()) || /@|^https?:/.test(value)) return false;
  if (kind === "birth date") return /\d{4}|\d\d?[./-]\d\d?[./-]\d\d/.test(value);
  if (kind === "salary") return value.replace(/\D/g, "").length >= 2;
  if (kind === "bank details" || kind === "ID number") return value.replace(/[^\p{L}\d]/gu, "").length >= 5 && /\d/.test(value);
  if (kind === "home address") return /\p{L}{3}/u.test(value) && /\s|\d/.test(value.trim());
  return /\p{L}{3}/u.test(value) && value.trim().length >= (kind === "health" ? 4 : 8);
};

// What the steps type about a person: value, kind, what the field is called, who typed it, and whether a person is meant.
function privateTyped(steps, typedIn, labels) {
  const items = [];
  const inside = new Set();
  let device = "main", form = [];
  const close = () => { const person = form.some((item) => PERSON.test(item.about)); for (const item of form) item.person = person; items.push(...form.filter((item) => item.kind)); form = []; };
  for (const line of steps.split(/\r?\n/)) {
    const [, word, rest = ""] = /^\s*(\w+)\s*(.*)$/.exec(line) || [];
    if (!word) continue;
    if (word === "device") device = rest.split(/\s+/)[0] || "main";
    if (word !== "type") { if (!/^expect|^wait/.test(word)) close(); continue; }
    const [{ field, value } = {}] = typedIn(line);
    if (!field) continue;
    if (/pass|\bpin\b|secret|kennwort|contrasen|mot de passe/i.test(plain(field))) { inside.add(device); continue; }
    const names = [...field.matchAll(/#([\w-]+)|\b(?:name|id)=["']?([\w-]+)/g)].map((match) => match[1] || match[2]);
    const about = plain([field.replace(/["'=[\]]/g, " "), ...names.map((name) => labels.get(name) || "")].join(" "));
    const kind = kindOf(about);
    form.push({ field, value, about, staff: inside.has(device), kind: kind && says(kind, value) ? kind : "" });
  }
  close();
  return items;
}

// The same value as other pages write it: 1990-04-12 is also 12.04.1990, 42000 is also 42,000.
function waysToWrite(value) {
  const day = /^(\d{4})-(\d\d)-(\d\d)$/.exec(value.trim());
  if (!day) return [value.trim().toLowerCase()];
  const [, year, month, date] = day;
  const [m, d] = [String(Number(month)), String(Number(date))];
  const ways = [`${year}-${month}-${date}`];
  for (const [a, b] of [[date, month], [d, m], [month, date], [m, d]]) for (const sign of [".", "/", "-", ". "]) ways.push(`${a}${sign}${b}${sign}${year}`);
  for (const tongue of ["en-US", "en-GB", "de", "fr", "es", "it", "nl", "pt"]) for (const length of ["long", "short", "numeric"]) ways.push(new Date(`${value.trim()}T12:00:00Z`).toLocaleDateString(tongue, { day: "numeric", month: length, year: "numeric", timeZone: "UTC" }).toLowerCase());
  return [...new Set(ways)];
}
// Where an answer holds the value: the name it has there, "" in plain text, null when it is not there.
function placeIn(body, item) {
  const ways = waysToWrite(item.value);
  const number = /^[\d.,\s€$£]+$/.test(item.value) && !/^\d{4}-/.test(item.value) ? item.value.replace(/[.,]\d\d$/, "").replace(/\D/g, "") : "";
  const packed = /bank|ID/.test(item.kind) ? item.value.replace(/[^\p{L}\d]/gu, "").toLowerCase() : "";
  const same = (text) => {
    const low = text.toLowerCase().replace(/\s+/g, " ");
    if (ways.some((way) => way.length < 6 && /^\p{L}+$/u.test(way) ? new RegExp(`(?<!\\p{L})${way}(?!\\p{L})`, "u").test(low) : low.includes(way)) && (!number || number.length > 4)) return true;
    if (packed && low.replace(/[^\p{L}\d]/gu, "").includes(packed)) return true;
    return Boolean(number) && [...low.matchAll(/\d[\d.,' ]*/g)].some(([part]) => part.trim().replace(/[.,]\d\d$/, "").replace(/\D/g, "") === number);
  };
  let data;
  try { data = JSON.parse(body); } catch { data = undefined; }
  if (data !== undefined && typeof data === "object") {
    let found = null;
    const walk = (value, way, near) => {
      if (found !== null || value === null || value === undefined) return;
      if (typeof value === "object") { const keys = Array.isArray(value) ? "" : plain(Object.keys(value).join(" ")); for (const [key, part] of Object.entries(value)) walk(part, Array.isArray(value) ? way : `${way} ${key}`, keys || near); return; }
      // A bare number counts only under a name that means it: 42 is also an age and a seat.
      if (same(String(value)) && (!number || number.length > 4 || kindOf(plain(way)) === item.kind || /\bpay\b|\bbetrag\b/.test(plain(way)))) found = { way: plain(way), near };
    };
    walk(data, "", "");
    return found;
  }
  return null;
}
const placeInPage = (text, item) => placeIn(JSON.stringify([text]), item);

// "find", "ask" or "": how sure it is that nobody but the staff may read this. "open": a page for visitors shows it.
function judge(item, { way = "", near = "", target = "" }, open) {
  const about = `${item.about} ${way} ${plain(target)}`;
  if (item.kind === "home address" && PLACE.test(about) && !HOME.test(item.about)) return "";
  if (NO_PERSON[item.kind] && NO_PERSON[item.kind].test(`${about} ${near}`)) return "";
  const person = item.person || PERSON.test(near);
  if (item.kind === "note about a person") return open ? "" : item.staff && person && (ASIDE.test(about) || !PLACE.test(about)) || ASIDE.test(item.about) ? "find" : "ask";
  if (item.kind === "home address") return HOME.test(about) || (person && !open) ? "find" : "ask";
  if (item.kind === "birth date") return open ? "ask" : "find";
  return !open || person ? "find" : "ask";
}

module.exports = { allowedLines, judge, kindOf, labelsIn, placeIn, placeInPage, plain, privateTyped, sourcesIn, waysToWrite };
