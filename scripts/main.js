/**
 * Simple Harvest 5e: harvest alchemical parts from dead creatures with a skill check.
 */
import { ID } from "./items.js";
import { registerSocket, watchDamagedParts } from "./harvest.js";
import { registerArgon } from "./argon.js";
import { downloadTemplate, importParts, loadImported, openImport, registerImport } from "./import.js";
import { createItems, editParts, openHarvest } from "./ui.js";

Hooks.once("init", () => {
  const add = (key, data) => game.settings.register(ID, key, { scope: "world", config: true, ...data });
  add("skill", {
    name: "Skill for harvesting", type: String, default: "med",
    choices: { med: "Medicine", nat: "Nature", sur: "Survival", slt: "Sleight of Hand" }
  });
  add("dcs", {
    name: "DCs by rarity", type: String, default: "10, 13, 16, 19, 22",
    hint: "Five numbers: common, uncommon, rare, very rare, legendary."
  });
  add("showDC", {
    name: "Show DCs to players", type: Boolean, default: false,
    hint: "Players always see how rare a part is. This shows them the number too."
  });
  add("minutes", {
    name: "Minutes per attempt", type: Number, default: 0,
    hint: "Moves the world clock on after each attempt. 0 leaves the clock alone."
  });
  add("removeToken", {
    name: "Remove the creature's token", type: String, default: "never",
    choices: {
      never: "Never",
      first: "After the first attempt",
      all: "Once every part has been tried"
    },
    hint: "Deletes a dead creature's token from the map after harvesting, whether or not the check succeeds. Anything the creature is still carrying goes with it. Living creatures are never removed."
  });

  add("argonButton", {
    name: "Harvest button in Argon Combat HUD", type: Boolean, default: true, scope: "client", requiresReload: true,
    config: !!game.modules.get("enhancedcombathud")?.active,
    hint: "Adds a Harvest panel to the HUD for player characters."
  });

  registerImport();

  // For macros:  game.modules.get("simple-harvest-5e").api.openHarvest()
  game.modules.get(ID).api = { openHarvest, editParts, createItems, openImport, importParts, downloadTemplate };
});

Hooks.once("setup", registerArgon);

Hooks.once("ready", () => {
  loadImported();
  registerSocket();
  watchDamagedParts();
});

Hooks.on("getSceneControlButtons", controls => {
  const tools = controls.tokens?.tools;
  if (!tools) return;
  const name = "simple-harvest";
  tools[name] = {
    name,
    title: "Harvest a dead creature",
    icon: "fa-solid fa-scissors",
    order: Math.max(0, ...Object.values(tools).map(t => t.order ?? 0)) + 1,
    button: true,
    visible: true,
    onChange: () => openHarvest()
  };
});
