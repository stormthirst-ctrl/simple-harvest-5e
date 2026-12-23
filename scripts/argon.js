/** A Harvest button for Argon - Combat HUD. Does nothing if Argon isn't installed. */
import { ID } from "./items.js";
import { openHarvest } from "./ui.js";

export function registerArgon() {
  Hooks.on("argonInit", CoreHUD => {
    if (game.system.id !== "dnd5e" || !game.settings.get(ID, "argonButton")) return;
    const { MAIN } = CoreHUD.ARGON;

    // Argon picks its templates by parent class name, so these must extend its classes directly.
    class HarvestButton extends MAIN.BUTTONS.ActionButton {
      get label() { return "Harvest"; }
      get icon() { return `modules/${ID}/icons/harvest.svg`; }
      async _onLeftClick() { await openHarvest(null, { harvester: this.actor }); }
    }

    class HarvestPanel extends MAIN.ActionPanel {
      get label() { return "Harvest"; }
      async _getButtons() { return this.actor?.type === "character" ? [new HarvestButton()] : []; }
    }

    CoreHUD.defineMainPanels([HarvestPanel]);
  });
}
