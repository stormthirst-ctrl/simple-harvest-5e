/** Windows: choosing a part, and the GM's part editor. */
import { ID, itemData } from "./items.js";
import { RARITIES, allParts, esc, formatParts, parseParts } from "./rules.js";
import { attempts, baseActor, builtInParts, getParts, harvest, isDead, partDC } from "./harvest.js";
import { cancelPick, pickCreature } from "./pick.js";

const Dialog = () => foundry.applications.api.DialogV2;

/** The creature already chosen: the one you target, or for a GM the one selected (unless that is the harvester). */
function findCreature(harvester) {
  const targets = [...game.user.targets].map(t => t.document);
  if (targets.length) return targets.length === 1 ? targets[0] : null;
  const selected = canvas.tokens?.controlled ?? [];
  if (game.user.isGM && selected.length === 1 && selected[0].actor !== harvester) return selected[0].document;
  return null;
}

/** Whether this user can harvest the creature. Says why if not. */
function canHarvest(creature) {
  const no = message => { ui.notifications.warn(message); return false; };
  if (!creature.actor) return no("That token has no actor.");
  if (game.user.isGM) return true;
  const parts = getParts(creature);
  if (!isDead(creature) && !parts.some(p => p.alive)) return no("That creature isn't dead yet.");
  if (!parts.length) return no("There's nothing useful to take from this creature.");
  return true;
}

/** Use the creature already chosen if it can be harvested, otherwise let the user click one. */
async function chooseCreature(harvester) {
  await cancelPick(); // clicking Harvest again starts over
  const chosen = findCreature(harvester);
  if (chosen && canHarvest(chosen)) return chosen;
  if (!canvas.ready) return void ui.notifications.warn("Open a scene with the creature you want to harvest.");
  return pickCreature("Click the creature to harvest. Right-click to cancel.", canHarvest);
}

/** Characters this user can harvest with, best guess first. */
function findHarvesters(creature, preferred) {
  const selected = (canvas.tokens?.controlled ?? []).map(t => t.actor);
  const mine = game.actors.filter(a => a.type === "character" && (game.user.isGM ? a.hasPlayerOwner : a.isOwner));
  return [...new Set([preferred, ...selected, game.user.character, ...mine])]
    .filter(a => a?.isOwner && a.type === "character" && a !== creature.actor);
}

export async function openHarvest(token, { harvester } = {}) {
  const given = token?.document ?? token;
  const creature = given ?? await chooseCreature(harvester);
  if (!creature || (given && !canHarvest(given))) return;
  const parts = getParts(creature);
  const isGM = game.user.isGM;
  const harvesters = findHarvesters(creature, harvester);
  if (!harvesters.length && !isGM) return ui.notifications.warn("You don't have a character to harvest with.");

  const tried = attempts(creature);
  const showDC = isGM || game.settings.get(ID, "showDC");
  const free = parts.filter(p => tried[p.id]?.state !== "done");
  const rows = parts.map(p => {
    const done = !free.includes(p);
    const detail = [RARITIES[p.rarity].label, showDC && `DC ${partDC(p)}`, done && "already tried"].filter(Boolean).join(", ");
    return `<label class="sh-part${done ? " sh-done" : ""}">
      <input type="radio" name="part" value="${esc(p.id)}" ${done ? "disabled" : ""} ${p === free[0] ? "checked" : ""}>
      <img src="${esc(p.img)}" alt=""><span><strong>${esc(p.name)}</strong><br><small>${esc(detail)}</small></span></label>`;
  }).join("");
  const who = harvesters.map(a => `<option value="${esc(a.uuid)}">${esc(a.name)}</option>`).join("");

  const buttons = [];
  if (free.length && harvesters.length) buttons.push({
    action: "harvest", label: "Harvest", icon: "fa-solid fa-scissors", default: true,
    callback: (event, button) => ({
      actor: harvesters.find(a => a.uuid === button.form.elements.actor.value),
      part: parts.find(p => p.id === button.form.querySelector('input[name="part"]:checked')?.value)
    })
  });
  if (isGM) {
    buttons.push({ action: "edit", label: "Edit parts", icon: "fa-solid fa-pen" });
    if (Object.keys(tried).length) buttons.push({ action: "reset", label: "Reset", icon: "fa-solid fa-rotate-left" });
  }
  buttons.push({ action: "cancel", label: "Close" });

  const result = await Dialog().wait({
    window: { title: "Harvest", icon: "fa-solid fa-scissors" },
    classes: ["simple-harvest"],
    position: { width: 420 },
    content: `${harvesters.length ? `<div class="form-group"><label>Who is harvesting?</label><select name="actor">${who}</select></div>` : "<p>No player characters found to harvest with.</p>"}
      ${rows || "<p>Nothing on the list for this creature.</p>"}`,
    buttons, rejectClose: false
  });
  if (result === "edit") return editParts(baseActor(creature), creature);
  if (result === "reset") {
    await creature.unsetFlag(ID, "attempts");
    return ui.notifications.info("That creature can be harvested again.");
  }
  if (result?.part && result.actor) return harvest(creature, result.actor, result.part);
}

/** GM: choose what a creature gives. Saved on the sidebar actor, so every token of it is covered. */
export async function editParts(actor, token) {
  if (!game.user.isGM) return ui.notifications.warn("Only a GM can edit harvest parts.");
  if (!actor) return ui.notifications.warn("Choose an actor to edit.");
  const custom = actor.getFlag(ID, "parts");
  let text = Array.isArray(custom) ? (formatParts(custom) || "none") : formatParts(builtInParts(actor, token));
  while (true) {
    const result = await Dialog().wait({
      window: { title: `Harvest parts: ${actor.name}`, icon: "fa-solid fa-pen" },
      classes: ["simple-harvest"],
      position: { width: 640 },
      content: `<p>One part per line: <code>Name | rarity | what it makes | options</code></p>
        <textarea name="parts" rows="7">${esc(text)}</textarea>
        <p><small>Rarities: common, uncommon, rare, very rare, legendary. Options: <code>two</code> (a very good roll gives two),
        <code>alive</code> (can be taken from a sleeping creature), <code>DC 15</code>, <code>amount 1d4</code> (how many a success gives), <code>price 25</code> (gp each). Write <code>none</code> if this creature gives nothing.</small></p>`,
      buttons: [
        { action: "save", label: "Save", icon: "fa-solid fa-check", default: true, callback: (e, b) => ({ text: b.form.elements.parts.value }) },
        { action: "default", label: "Use standard list", icon: "fa-solid fa-rotate-left" },
        { action: "cancel", label: "Cancel" }
      ],
      rejectClose: false
    });
    if (result === "default") {
      await actor.unsetFlag(ID, "parts");
      return ui.notifications.info(`${actor.name} uses the standard list.`);
    }
    if (!result?.text && result?.text !== "") return;
    text = result.text;
    if (!text.trim()) { ui.notifications.warn('Write "none" if this creature gives nothing.'); continue; }
    const { parts, errors } = parseParts(text);
    if (errors.length) { ui.notifications.warn(errors.join(" ")); continue; }
    await actor.setFlag(ID, "parts", parts);
    return ui.notifications.info(`Harvest parts saved for ${actor.name}.`);
  }
}

/** GM: put every part on the list in a sidebar folder, for shops, treasure or handing out by hand. */
export async function createItems() {
  if (!game.user.isGM) return ui.notifications.warn("Only a GM can create the items.");
  const name = "Harvested Parts";
  const folder = game.folders.find(f => f.type === "Item" && f.name === name) ?? await Folder.create({ name, type: "Item" });
  const have = new Set(game.items.filter(i => i.flags?.[ID] && !i.flags[ID].damaged).map(i => i.flags[ID].part.id));
  const missing = allParts().filter(p => !have.has(p.id)).map(p => ({ ...itemData(p), folder: folder.id }));
  if (missing.length) await Item.create(missing);
  ui.notifications.info(`${missing.length} parts added to the "${name}" folder.`);
}
