/** Pure rules and matching, with no Foundry calls, so they can be tested on their own. */
import { PARTS } from "./data.js";

export const RARITIES = {
  common: { label: "Common", dc: 10, price: 1 },
  uncommon: { label: "Uncommon", dc: 13, price: 15 },
  rare: { label: "Rare", dc: 16, price: 150 },
  veryRare: { label: "Very rare", dc: 19, price: 1000 },
  legendary: { label: "Legendary", dc: 22, price: 5000 }
};
const ORDER = Object.keys(RARITIES);

export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** "Grey Ooze (2)" and "gray ooze 2" both become "gray ooze". */
export function normalise(name) {
  return String(name ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\([^)]*\)/g, " ").replace(/\bgrey\b/g, "gray").replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+\d+\s*$/, "").trim();
}

/** "Young * Dragon" -> /^young .+ dragon$/ */
const matcher = creature => new RegExp(`^${creature.split("*").map(normalise)
  .flatMap((words, i) => i ? [".+", words] : [words]).filter(Boolean).join(" ")}$`);

const same = (a, b) => normalise(a.name) === normalise(b.name);

/** Two lists as one. Parts in the second replace parts of the same name in the first. */
export const mergeParts = (first, second) => [...first.filter(p => !second.some(q => same(p, q))), ...second];

let list = [];
let matchers = [];

/** Every part in use: the built-in list plus anything imported. */
export const allParts = () => list;

/** Use these imported parts as well as the built-in ones, or instead of them. */
export function setImported({ parts = [], only = false } = {}) {
  list = only && parts.length ? parts : mergeParts(PARTS, parts);
  matchers = list.map(part => ({ part, tests: part.creatures.map(matcher) }));
}
setImported();

/** Parts for the first of these names that is on the list. */
export function partsForNames(names) {
  for (const name of names.map(normalise)) {
    if (!name) continue;
    const found = matchers.filter(m => m.tests.some(t => t.test(name))).map(m => m.part);
    if (found.length) return found;
  }
  return [];
}

/** "10, 13, 16, 19, 22" -> DC for a rarity. Falls back to the defaults if the setting is incomplete. */
export function dcFor(part, setting) {
  if (part.dc) return part.dc;
  const list = String(setting ?? "").split(/[,\s]+/).filter(Boolean).map(Number);
  const valid = list.length === ORDER.length && list.every(n => Number.isInteger(n) && n > 0);
  return valid ? list[ORDER.indexOf(part.rarity)] : RARITIES[part.rarity].dc;
}

/** What a total gives you: two, one, damaged or ruined. */
export function outcome(total, dc, two) {
  if (total >= dc + 5 && two) return "two";
  if (total >= dc) return "one";
  if (total >= dc - 4) return "damaged";
  return "ruined";
}

/** Is this a whole number or a dice roll such as "2d6" or "max(1, floor(2d6 / 4))"? */
export function isAmount(value) {
  if (Number.isInteger(value)) return value > 0;
  const s = String(value ?? "").trim();
  if (!s || s.length > 60 || s.split("(").length !== s.split(")").length) return false;
  return /^(\d+d\d+|\d+|floor|ceil|max|min|[-+*/(), ])+$/.test(s) && /[1-9]/.test(s) && !/[-+*/(,]\s*$|^\s*[+*/,)]/.test(s);
}

/** 15 -> 15 gp, 0.5 -> 5 sp, 0.02 -> 2 cp. Always a whole number of coins. */
export function coins(gp) {
  const cp = Math.round(gp * 100);
  if (cp % 100 === 0) return { value: cp / 100, denomination: "gp" };
  if (cp % 10 === 0) return { value: cp / 10, denomination: "sp" };
  return { value: cp, denomination: "cp" };
}

/** What one of these is worth, in gp. */
export const priceOf = part => part.price ?? RARITIES[part.rarity].price;

const slug = s => normalise(s).replace(/ /g, "-");
const DEFAULT_IMG = "icons/commodities/biological/legs-insect-brown.webp";
const findRarity = text => ORDER.find(r => r.toLowerCase() === String(text).toLowerCase().replace(/[^a-z]/g, ""));

/** Read an import file. Returns the parts, or a list of everything wrong with it. */
export function parseImport(text) {
  const fail = message => ({ parts: [], only: false, errors: [message] });
  let data;
  try { data = JSON.parse(String(text).replace(/^\uFEFF/, "")); }
  catch (err) { return fail(`This isn't valid JSON: ${err.message}`); }
  const entries = Array.isArray(data) ? data : data?.parts;
  if (!Array.isArray(entries)) return fail('The file needs a "parts" list. Download the template to see the layout.');

  const parts = [];
  const errors = [];
  const string = v => (typeof v === "string" ? v.trim() : "");
  entries.forEach((entry, i) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return errors.push(`Part ${i + 1} isn't laid out like the template.`);
    const name = string(entry.name);
    const creatures = [entry.creatures].flat().map(string).filter(Boolean);
    if (!name && !creatures.length) return; // an entry still blank from the template
    const where = name ? `"${name}"` : `Part ${i + 1}`;
    const problem = message => errors.push(`${where}: ${message}`);
    const before = errors.length;

    if (!slug(name)) problem("needs a name.");
    if (!creatures.length) problem("needs at least one creature.");
    for (const c of creatures) if (!normalise(c)) problem(`"${c}" isn't a creature name it can match.`);
    const rarity = findRarity(string(entry.rarity) || "common");
    if (!rarity) problem(`"${entry.rarity}" isn't a rarity. Use common, uncommon, rare, very rare or legendary.`);
    const img = string(entry.img);
    if (img && !/\.(webp|png|jpe?g|svg|gif|avif)$/i.test(img)) problem("img needs to be a picture file, such as a .webp or .png.");
    const dc = entry.dc === "" ? null : entry.dc ?? null;
    if (dc !== null && !(Number.isInteger(dc) && dc > 0)) problem("dc needs to be a whole number, or null.");
    for (const key of ["two", "alive"]) {
      if (![undefined, null, true, false].includes(entry[key])) problem(`${key} needs to be true or false, without quotes.`);
    }
    const blank = v => v === undefined || v === null || v === "";
    if (!blank(entry.quantity) && !isAmount(entry.quantity)) problem('quantity needs to be a whole number or dice, such as 3 or "1d4".');
    if (!blank(entry.price) && !(typeof entry.price === "number" && entry.price >= 0)) problem("price needs to be a number of gp, such as 15 or 0.5.");
    if (errors.length > before) return;

    const known = PARTS.find(p => same(p, { name }));
    const part = {
      id: known?.id ?? `custom-${slug(name)}`, name, rarity, creatures,
      makes: string(entry.makes), img: img || known?.img || DEFAULT_IMG, text: string(entry.text)
    };
    if (entry.two) part.two = true;
    if (entry.alive) part.alive = true;
    if (dc) part.dc = dc;
    if (!blank(entry.quantity)) part.quantity = String(entry.quantity).trim();
    if (!blank(entry.price)) part.price = entry.price;
    if (parts.some(p => same(p, part))) return problem("is in the file twice. List all its creatures in one entry.");
    parts.push(part);
  });
  if (!parts.length && !errors.length) errors.push("There are no parts filled in yet.");
  return { parts, only: data.onlyUseTheseParts === true, errors };
}

/**
 * The GM's own list for a creature, one part per line:
 *   Name | rarity | makes | options      (options: two, alive, DC 15, amount 1d4, price 25)
 * A line that just says "none" means the creature gives nothing.
 */
export function parseParts(text) {
  const parts = [];
  const errors = [];
  for (const line of String(text ?? "").split("\n").map(l => l.trim()).filter(Boolean)) {
    if (/^none$/i.test(line)) continue;
    const [name, rarityText = "", makes = "", options = ""] = line.split("|").map(s => s.trim());
    const rarity = findRarity(rarityText) ?? (rarityText ? null : "common");
    if (!slug(name)) { errors.push(`"${line}" has no part name.`); continue; }
    if (!rarity) { errors.push(`"${rarityText}" is not a rarity (${name}).`); continue; }
    const known = list.find(p => same(p, { name }));
    const part = {
      id: known?.id ?? `custom-${slug(name)}`, name, rarity, makes,
      img: known?.img ?? DEFAULT_IMG,
      text: known?.text ?? ""
    };
    if (/\btwo\b/i.test(options)) part.two = true;
    if (/\balive\b/i.test(options)) part.alive = true;
    const dc = options.match(/\bdc\s*(\d+)/i);
    if (dc && Number(dc[1]) > 0) part.dc = Number(dc[1]);
    const amount = options.match(/\bamount\s+(.+?)\s*(?=,\s*(?:two|alive|dc|price)\b|$)/i);
    if (amount && !isAmount(amount[1])) { errors.push(`"${amount[1]}" isn't an amount (${name}). Use a number or dice, such as 1d4.`); continue; }
    if (amount) part.quantity = amount[1];
    const price = options.match(/\bprice\s+(\d+(?:\.\d+)?)/i);
    if (price) part.price = Number(price[1]);
    if (parts.some(p => p.id === part.id)) { errors.push(`${name} is listed twice.`); continue; }
    parts.push(part);
  }
  return { parts, errors };
}

/** The reverse of parseParts, for filling in the editor. */
export function formatParts(parts) {
  return parts.map(p => {
    const options = [p.two && "two", p.alive && "alive", p.dc && `DC ${p.dc}`,
      p.quantity && `amount ${p.quantity}`, p.price !== undefined && `price ${p.price}`].filter(Boolean).join(", ");
    return [p.name, RARITIES[p.rarity].label, p.makes, options].join(" | ").replace(/[\s|]+$/, "");
  }).join("\n");
}
