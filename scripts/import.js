/** GM: add parts to the harvest list from a JSON file. */
import { ID } from "./items.js";
import { RARITIES, esc, mergeParts, parseImport, setImported } from "./rules.js";

const KEY = "imported";
const saved = () => game.settings.get(ID, KEY);
const label = n => `${n} part${n === 1 ? "" : "s"}`;

/** What the example file looks like. The blank entry is ignored, so it can be left in. */
export const TEMPLATE = {
  help: {
    howTo: "Fill in the blank entry under \"parts\", and copy it for each part you want. Then import this file from the module settings. This help section is ignored.",
    name: "What the part is called. If it matches a part already on the list, yours replaces it.",
    creatures: "Names of the creatures that have it. * stands for any words, as in \"Young * Dragon\".",
    rarity: Object.values(RARITIES).map(r => r.label.toLowerCase()).join(", "),
    makes: "Optional. What it's used for.",
    text: "Optional. A line of description.",
    img: "Optional. Path to a picture.",
    two: "true if a very good roll gives two. Not used if you set a quantity.",
    alive: "true if it can also be taken from a sleeping or unconscious creature.",
    dc: "Optional. A number, to use instead of the usual DC for its rarity.",
    quantity: "Optional. How many a success gives: a number, or dice in quotes such as \"1d4\".",
    price: "Optional. What each one is worth in gp, such as 25 or 0.5. Without it, the rarity sets the price.",
    onlyUseTheseParts: "true switches off the built-in list, so only imported parts are used.",
    example: {
      name: "Griffon pinion", creatures: ["Griffon", "Hippogriff"], rarity: "uncommon", makes: "Potion of Flying",
      text: "Still catches the wind.", img: "icons/commodities/materials/feather-white.webp", two: false, alive: false, dc: 14, quantity: "1d4", price: 20
    }
  },
  onlyUseTheseParts: false,
  parts: [{ name: "", creatures: [""], rarity: "common", makes: "", text: "", img: "", two: false, alive: false, dc: null, quantity: null, price: null }]
};

export function downloadTemplate() {
  const save = foundry.utils.saveDataToFile ?? globalThis.saveDataToFile;
  save(JSON.stringify(TEMPLATE, null, 2), "application/json", "simple-harvest-template.json");
}

/** Check and save the text of a JSON file. Nothing is saved if anything in it is wrong. */
export async function importParts(text, { replace = false } = {}) {
  const { parts, only, errors } = parseImport(text);
  if (!game.user.isGM) errors.unshift("Only a GM can import parts.");
  if (errors.length) return { count: 0, errors };
  await game.settings.set(ID, KEY, { parts: replace ? parts : mergeParts(saved().parts, parts), only });
  return { count: parts.length, errors };
}

export async function openImport() {
  if (!game.user.isGM) return ui.notifications.warn("Only a GM can import parts.");
  let errors = [];
  while (true) {
    const have = saved().parts.length;
    const problems = errors.length ? `<p><strong>Nothing was imported. Fix these and try again:</strong></p>
      <ul>${errors.slice(0, 10).map(e => `<li>${esc(e)}</li>`).join("")}${errors.length > 10 ? `<li>and ${errors.length - 10} more</li>` : ""}</ul>` : "";
    const buttons = [
      { action: "import", label: "Import", icon: "fa-solid fa-file-import", default: true,
        callback: (event, button) => ({ file: button.form.elements.file.files[0], replace: button.form.elements.mode?.value === "replace" }) },
      { action: "template", label: "Download template", icon: "fa-solid fa-download" }
    ];
    if (have) buttons.push({ action: "clear", label: "Remove imported", icon: "fa-solid fa-trash" });
    buttons.push({ action: "cancel", label: "Close" });

    const result = await foundry.applications.api.DialogV2.wait({
      window: { title: "Import harvest parts", icon: "fa-solid fa-file-import" },
      classes: ["simple-harvest"],
      position: { width: 560 },
      content: `<p>Add your own parts and creatures from a JSON file. Download the template to see how to lay it out.</p>
        <p><small>You're welcome to use <a href="https://www.kickstarter.com/projects/immersiveadventures/loot-the-monster-a-hunters-guide-to-the-monster-manual" target="_blank" rel="noopener"><em>Loot the Monster: A Hunter's Guide to the Monster Manual</em></a> as a reference, but the copyright owners ask that their copyright be respected. Please don't share the book or files made from it.</small></p>
        ${problems}
        <div class="form-group"><label>JSON file</label><input type="file" name="file" accept=".json,application/json"></div>
        ${have ? `<div class="form-group"><label>You've already imported ${label(have)}</label><select name="mode">
          <option value="add">Add to them</option><option value="replace">Replace them</option></select></div>` : ""}`,
      buttons, rejectClose: false
    });

    errors = [];
    if (result === "template") { downloadTemplate(); continue; }
    if (result === "clear") {
      await game.settings.set(ID, KEY, { parts: [], only: false });
      return ui.notifications.info("Imported parts removed. The built-in list is back to normal.");
    }
    if (!result?.file) {
      if (result && typeof result === "object") { errors = ["Choose a JSON file first."]; continue; }
      return;
    }
    const done = await importParts(await result.file.text(), { replace: result.replace });
    if (!done.errors.length) return ui.notifications.info(`${label(done.count)} imported.`);
    errors = done.errors;
  }
}

export function registerImport() {
  game.settings.register(ID, KEY, {
    scope: "world", config: false, type: Object, default: { parts: [], only: false }, onChange: setImported
  });
  // Foundry's settings menu can only open an application, so this one just opens the dialog.
  class ImportMenu extends foundry.applications.api.ApplicationV2 {
    async render() { openImport(); return this; }
  }
  game.settings.registerMenu(ID, "importMenu", {
    name: "Your own parts", label: "Import from JSON", icon: "fa-solid fa-file-import", type: ImportMenu, restricted: true,
    hint: "Add parts and creatures from a file. You can download a blank template to fill in."
  });
}

/** Load what was imported earlier. */
export const loadImported = () => setImported(saved());
