/** Creating, stacking and combining the harvested items. */
import { RARITIES, coins, esc, priceOf } from "./rules.js";

export const ID = "simple-harvest-5e";

export function itemData(part, { damaged = false, quantity = 1 } = {}) {
  const { label } = RARITIES[part.rarity];
  const price = priceOf(part);
  const { id, name, rarity, makes = "", img, text = "", two, alive, dc, quantity: amount, price: worth } = part;
  const keep = JSON.parse(JSON.stringify({ id, name, rarity, makes, img, text, two, alive, dc, quantity: amount, price: worth }));
  const description = [
    text && `<p><em>${esc(text)}</em></p>`,
    makes && `<p><strong>Used for:</strong> ${esc(makes)}</p>`,
    `<p>${label} alchemical part.</p>`,
    damaged && "<p><strong>Damaged.</strong> Two of these make one good one.</p>"
  ].filter(Boolean).join("");
  return {
    name: damaged ? `${name} (damaged)` : name,
    type: "loot",
    img,
    system: {
      description: { value: description },
      type: { value: "material" },
      rarity,
      quantity,
      weight: { value: 0.5, units: "lb" },
      price: coins(damaged ? price / 4 : price)
    },
    flags: { [ID]: { part: keep, damaged } }
  };
}

const isStack = (item, partId, damaged) => {
  const flag = item.flags?.[ID];
  return flag?.part?.id === partId && !!flag.damaged === damaged;
};

/** Add parts to an actor, topping up a stack they already have. */
export async function addPart(actor, part, { damaged = false, quantity = 1 } = {}) {
  const stack = actor.items.find(i => isStack(i, part.id, damaged) && !i.system.container);
  if (stack) return stack.update({ "system.quantity": (Number(stack.system.quantity) || 0) + quantity });
  return actor.createEmbeddedDocuments("Item", [itemData(part, { damaged, quantity })]);
}

/** Turn every two damaged parts of one kind into one good one. Returns how many were made. */
export async function combineDamaged(actor, partId) {
  const stacks = actor.items.filter(i => isStack(i, partId, true));
  const have = stacks.reduce((n, i) => n + (Number(i.system.quantity) || 0), 0);
  const made = Math.floor(have / 2);
  if (!made) return 0;
  const part = stacks[0].flags[ID].part;
  const [keep, ...extra] = stacks;
  const remove = extra.map(i => i.id);
  if (have % 2) await keep.update({ "system.quantity": 1 });
  else remove.push(keep.id);
  if (remove.length) await actor.deleteEmbeddedDocuments("Item", remove);
  await addPart(actor, part, { quantity: made });
  return made;
}
