/** The harvest itself: a player asks, the GM's game checks and records it, the player rolls, the GM's game hands over the part. */
import { ID, addPart, combineDamaged } from "./items.js";
import { RARITIES, dcFor, esc, outcome, partsForNames } from "./rules.js";

const SOCKET = `module.${ID}`;
const pending = new Map();
let gmQueue = Promise.resolve();

const setting = key => game.settings.get(ID, key);
const HELPLESS = ["dead", "unconscious", "sleeping"];

/** The sidebar actor behind a token, where the GM's own part list is kept. */
export const baseActor = token => token.baseActor ?? game.actors.get(token.actorId) ?? token.actor;

/** The parts this creature gives: the GM's own list if there is one, otherwise the built-in list. */
export function getParts(token) {
  const base = baseActor(token);
  const custom = base?.getFlag(ID, "parts");
  if (Array.isArray(custom)) return custom;
  return builtInParts(base, token);
}

export function builtInParts(base, token) {
  const source = base?._stats?.compendiumSource;
  let sourceName = null;
  try { sourceName = source ? fromUuidSync(source, { strict: false })?.name : null; } catch { /* compendium not installed */ }
  return partsForNames([base?.name, token?.name, base?.prototypeToken?.name, sourceName]);
}

export function isDead(token) {
  const actor = token.actor;
  const hp = actor?.system.attributes?.hp?.value;
  return !!actor && (actor.statuses.has("dead") || (typeof hp === "number" && hp <= 0));
}

const canTake = (token, part) => isDead(token)
  || (part.alive && HELPLESS.some(s => token.actor?.statuses.has(s)));

export const attempts = token => token.getFlag(ID, "attempts") ?? {};

export const partDC = part => dcFor(part, setting("dcs"));

/* ---------------------------- GM side ---------------------------- */

async function claim({ tokenUuid, actorUuid, partId }, user) {
  const { token, part, message } = await lookUp({ tokenUuid, actorUuid, partId }, user);
  if (message) return { ok: false, message };
  if (!user.isGM && !canTake(token, part)) return { ok: false, message: "That creature isn't dead yet." };
  const previous = attempts(token)[partId];
  if (previous?.state === "done") return { ok: false, message: `The ${part.name.toLowerCase()} has already been taken or ruined.` };
  if (previous?.state === "rolling" && previous.user !== user.id) return { ok: false, message: "Someone else is already working on that part." };
  await token.update({ [`flags.${ID}.attempts.${partId}`]: { state: "rolling", user: user.id } });
  return { ok: true };
}

async function finish({ tokenUuid, actorUuid, partId, total }, user) {
  const { token, actor, part, message } = await lookUp({ tokenUuid, actorUuid, partId }, user);
  if (message) return { ok: false, message };
  const current = attempts(token)[partId];
  if (current?.state !== "rolling" || current.user !== user.id) return { ok: false, message: "That harvest is no longer in progress." };
  if (!Number.isFinite(total)) { // the roll was cancelled
    await token.update({ [`flags.${ID}.attempts.${partId}`]: { state: "open", user: user.id } });
    await removeIfHarvested(token);
    return { ok: true, message: "" };
  }

  const result = outcome(total, partDC(part), part.two && !part.quantity);
  await token.update({ [`flags.${ID}.attempts.${partId}`]: { state: "done", user: user.id } });
  const got = result === "two" ? 2 : result === "one" ? await rollAmount(part) : 0;
  if (got) await addPart(actor, part, { quantity: got });
  else if (result === "damaged") await addPart(actor, part, { damaged: true });

  const what = `<strong>${esc(part.name)}</strong>`;
  const text = {
    two: `${esc(actor.name)} makes a perfect job of it: 2 × ${what}.`,
    one: `${esc(actor.name)} harvests ${got} × ${what}${/d/.test(part.quantity ?? "") ? ` (${esc(part.quantity)})` : ""}.`,
    damaged: `${esc(actor.name)} gets the ${what} out, but damages it. Two damaged ones make one good one.`,
    ruined: `The ${what} is ruined.`
  }[result];
  await ChatMessage.create({ speaker: ChatMessage.getSpeaker({ actor }), content: `<p>${text}</p>` });
  await removeIfHarvested(token);
  const minutes = Number(setting("minutes")) || 0;
  if (minutes > 0) await game.time.advance(minutes * 60);
  return { ok: true, message: "" };
}

/**
 * Take the creature off the map, if the GM's setting says so. Living creatures stay,
 * and so does a creature someone else is still rolling for, until they finish.
 */
async function removeIfHarvested(token) {
  const when = setting("removeToken");
  if (when === "never" || !isDead(token)) return;
  const tried = attempts(token);
  const states = Object.values(tried);
  if (states.some(a => a.state === "rolling" && game.users.get(a.user)?.active)) return;
  const harvested = when === "all"
    ? getParts(token).every(p => tried[p.id]?.state === "done")
    : states.some(a => a.state === "done");
  if (harvested) await token.delete();
}

/** How many a success gives: one, unless the part has its own amount. Never less than one. */
async function rollAmount(part) {
  if (!part.quantity) return 1;
  try {
    const roll = await new Roll(String(part.quantity)).evaluate();
    return Math.max(1, Math.floor(roll.total) || 1);
  } catch (err) {
    console.error(`${ID} | "${part.quantity}" couldn't be rolled for ${part.name}`, err);
    return 1;
  }
}

async function lookUp({ tokenUuid, actorUuid, partId }, user) {
  const token = await fromUuid(tokenUuid);
  const actor = await fromUuid(actorUuid);
  if (!token?.actor || token.documentName !== "Token") return { message: "That creature is no longer there." };
  if (actor?.documentName !== "Actor" || !actor.testUserPermission(user, "OWNER")) return { message: "You can't harvest with that character." };
  const part = getParts(token).find(p => p.id === partId);
  return part ? { token, actor, part } : { message: "That creature doesn't have that part." };
}

const HANDLERS = { claim, finish };

function runAsGM(kind, data, user) {
  const job = gmQueue.then(async () => {
    try { return await HANDLERS[kind](data, user); }
    catch (err) {
      console.error(`${ID} | ${kind} failed`, err);
      return { ok: false, message: "Something went wrong. The GM can check the console (F12)." };
    }
  });
  gmQueue = job;
  return job;
}

/** Ask the active GM's game to do something. Runs directly if that's us. */
function ask(kind, data) {
  const gm = game.users.activeGM;
  if (!gm) return Promise.resolve({ ok: false, message: "A GM needs to be online to harvest." });
  if (gm.isSelf) return runAsGM(kind, data, game.user);
  return new Promise(resolve => {
    const requestId = foundry.utils.randomID();
    const timer = setTimeout(() => {
      pending.delete(requestId);
      resolve({ ok: false, message: "The GM's game didn't respond. Please try again." });
    }, 20000);
    pending.set(requestId, r => { clearTimeout(timer); resolve(r); });
    game.socket.emit(SOCKET, { action: "ask", kind, data, requestId, userId: game.user.id });
  });
}

export function registerSocket() {
  game.socket.on(SOCKET, async msg => {
    if (msg?.action === "ask") {
      if (!game.users.activeGM?.isSelf || !Object.hasOwn(HANDLERS, msg.kind)) return;
      const user = game.users.get(msg.userId);
      if (!user) return;
      const result = await runAsGM(msg.kind, msg.data, user);
      game.socket.emit(SOCKET, { action: "answer", requestId: msg.requestId, userId: msg.userId, result });
    } else if (msg?.action === "answer" && msg.userId === game.user.id) {
      pending.get(msg.requestId)?.(msg.result);
      pending.delete(msg.requestId);
    }
  });
}

/** Two damaged parts become one good one, however they reach the character (harvested, given or dragged). */
export function watchDamagedParts() {
  const check = item => {
    const flag = item.flags?.[ID];
    if (!flag?.damaged || !game.users.activeGM?.isSelf || item.parent?.documentName !== "Actor") return;
    const actor = item.parent;
    gmQueue = gmQueue.then(async () => {
      const made = await combineDamaged(actor, flag.part.id);
      if (!made) return;
      await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({ actor }),
        content: `<p>${esc(actor.name)} combines damaged parts into ${made} × <strong>${esc(flag.part.name)}</strong>.</p>`
      });
    }).catch(err => console.error(`${ID} | combining failed`, err));
  };
  Hooks.on("createItem", check);
  Hooks.on("updateItem", (item, changes) => {
    if (changes.system?.quantity !== undefined) check(item);
  });
}

/* --------------------------- Player side --------------------------- */

/** Claim the part, roll the check, then hand the total to the GM's game. */
export async function harvest(token, actor, part) {
  const data = { tokenUuid: token.uuid, actorUuid: actor.uuid, partId: part.id };
  const claimed = await ask("claim", data);
  if (!claimed.ok) return ui.notifications.warn(claimed.message);

  let total = null;
  try {
    const config = { skill: setting("skill") };
    if (setting("showDC")) config.target = partDC(part);
    const rolls = await actor.rollSkill(config, {}, { data: { flavor: `Harvesting: ${esc(part.name)} (${RARITIES[part.rarity].label})` } });
    const roll = Array.isArray(rolls) ? rolls[0] : rolls;
    total = roll?.total ?? null;
  } catch (err) {
    console.error(`${ID} | roll failed`, err);
    ui.notifications.error("The check couldn't be rolled. Nothing was harvested.");
  }
  const result = await ask("finish", { ...data, total });
  if (!result.ok) ui.notifications.warn(result.message);
}
