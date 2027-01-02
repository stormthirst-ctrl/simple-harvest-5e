/** Picking a creature on the map after clicking Harvest: switch to the target tool, then wait for a target. */

let active = null;

/** Stop picking, if we are. The player's earlier targets and tool come back; await it to know they're back. */
export const cancelPick = () => active?.(null);

/**
 * Let the user click a creature. Right-click or Escape cancels.
 * @param {string} hint                          Shown beside the cursor.
 * @param {(token: TokenDocument) => boolean} accept  Return false to keep waiting for another creature.
 * @returns {Promise<TokenDocument|null>}        The creature, or null if cancelled.
 */
export function pickCreature(hint, accept) {
  cancelPick();
  return new Promise(resolve => {
    const before = [...game.user.targets].map(t => t.id);
    const { control, tool } = ui.controls;
    const previous = { control: control?.name, tool: tool?.name };
    const listening = new AbortController();
    const label = document.createElement("div");
    label.className = "sh-pick";
    label.textContent = hint;
    document.body.append(label);

    const finish = token => {
      if (active !== finish) return;
      active = null;
      listening.abort();
      Hooks.off("targetToken", onTarget);
      Hooks.off("canvasTearDown", cancelPick);
      label.remove();
      let restored;
      if (canvas.ready) {
        if (!token) canvas.tokens.setTargets(before.filter(id => canvas.tokens.get(id)));
        // Put the old tool back, unless the user has already moved on to another one.
        if (previous.control && ui.controls.control?.name === "tokens" && ui.controls.tool?.name === "target") {
          restored = ui.controls.activate(previous);
        }
      }
      resolve(token);
      return restored;
    };

    // Wait a moment before looking, since dragging a box targets several creatures one by one.
    const onTarget = (user, token, targeted) => {
      if (user === game.user && targeted) setTimeout(check, 0);
    };
    const check = () => {
      if (active !== finish) return;
      const targets = [...game.user.targets];
      if (!targets.length) return;
      if (targets.length > 1) ui.notifications.warn("Target just one creature to harvest.");
      else if (accept(targets[0].document)) return finish(targets[0].document);
      canvas.tokens.setTargets([]);
    };

    active = finish;
    canvas.tokens.setTargets([]); // otherwise clicking a creature that's already targeted would untarget it
    Hooks.on("targetToken", onTarget);
    Hooks.on("canvasTearDown", cancelPick);

    // Dragging with the right button pans the map, so only a right-click that stays put cancels.
    let pressed = null;
    const on = (type, listener) => window.addEventListener(type, listener, { capture: true, signal: listening.signal });
    on("pointermove", event => {
      label.style.left = `${event.clientX + 20}px`;
      label.style.top = `${event.clientY}px`;
    });
    on("pointerdown", event => { if (event.button === 2) pressed = { x: event.clientX, y: event.clientY }; });
    on("pointerup", event => {
      if (event.button !== 2 || !pressed) return;
      const moved = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
      pressed = null;
      if (moved < 8) cancelPick();
    });
    on("keydown", event => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation(); // Foundry would open its menu
      cancelPick();
    });

    ui.controls.activate({ control: "tokens", tool: "target" });
  });
}
