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

const MATCHERS = PARTS.map(part => ({
  part,
  tests: part.creatures.map(c => new RegExp(`^${c.split("*").map(normalise).join(" .+ ")}$`))
}));

/** Built-in parts for the first of these names that is on the list. */
export function partsForNames(names) {
  for (const name of names.map(normalise)) {
    if (!name) continue;
    const found = MATCHERS.filter(m => m.tests.some(t => t.test(name))).map(m => m.part);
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

const slug = s => normalise(s).replace(/ /g, "-");

/**
 * The GM's own list for a creature, one part per line:
 *   Name | rarity | makes | options      (options: two, alive, DC 15)
 * A line that just says "none" means the creature gives nothing.
 */
export function parseParts(text) {
  const parts = [];
  const errors = [];
  for (const line of String(text ?? "").split("\n").map(l => l.trim()).filter(Boolean)) {
    if (/^none$/i.test(line)) continue;
    const [name, rarityText = "", makes = "", options = ""] = line.split("|").map(s => s.trim());
    const rarity = ORDER.find(r => r.toLowerCase() === rarityText.toLowerCase().replace(/[^a-z]/g, "")) ?? (rarityText ? null : "common");
    if (!slug(name)) { errors.push(`"${line}" has no part name.`); continue; }
    if (!rarity) { errors.push(`"${rarityText}" is not a rarity (${name}).`); continue; }
    const known = PARTS.find(p => normalise(p.name) === normalise(name));
    const part = {
      id: known?.id ?? `custom-${slug(name)}`, name, rarity, makes,
      img: known?.img ?? "icons/commodities/biological/legs-insect-brown.webp",
      text: known?.text ?? ""
    };
    if (/\btwo\b/i.test(options)) part.two = true;
    if (/\balive\b/i.test(options)) part.alive = true;
    const dc = options.match(/\bdc\s*(\d+)/i);
    if (dc && Number(dc[1]) > 0) part.dc = Number(dc[1]);
    if (parts.some(p => p.id === part.id)) { errors.push(`${name} is listed twice.`); continue; }
    parts.push(part);
  }
  return { parts, errors };
}

/** The reverse of parseParts, for filling in the editor. */
export function formatParts(parts) {
  return parts.map(p => {
    const options = [p.two && "two", p.alive && "alive", p.dc && `DC ${p.dc}`].filter(Boolean).join(", ");
    return [p.name, RARITIES[p.rarity].label, p.makes, options].join(" | ").replace(/[\s|]+$/, "");
  }).join("\n");
}
