# Simple Harvest 5e

Harvest alchemical parts from dead monsters in **D&D 5e** on Foundry VTT.

- Players click **Harvest a dead creature** in the token controls, click the creature and pick a part.
- The module rolls the check and puts the part straight into their inventory.
- The rarer the part, the harder the check, and the better the potion it's for.
- 61 parts built in, and you can set your own for any creature.
- Free, no dependencies, no other modules required.

## Recommended: Loot the Monster

If you want far more to harvest than the built-in list, I recommend buying **Loot the Monster: A Hunter's Guide to the Monster Manual** by Immersive Adventures. It covers monsters from across the 2014 and 2024 rules, with parts to take from each and items to craft from them.

- [Loot the Monster on Kickstarter](https://www.kickstarter.com/projects/immersiveadventures/loot-the-monster-a-hunters-guide-to-the-monster-manual) (the book's official page)
- [StoryForge](https://www.storyforgerpg.com), the publisher's site

You can enter parts from your own copy with **Edit parts** or a [JSON file](#importing-parts-from-a-file). This module doesn't include anything from the book and isn't affiliated with its publisher.

> **Copyright:** You're welcome to use *Loot the Monster: A Hunter's Guide to the Monster Manual* as a reference, but the copyright owners ask that their copyright be respected. Please use your own copy, and don't share the book or files made from it.

## Requirements

- Foundry VTT v13 or v14
- dnd5e system 5.x or 6.x (the built-in list is based on the 2014 "legacy" rules)

## Installing

In Foundry: **Add-on Modules > Install Module**, paste this manifest URL and click Install:

```
https://github.com/stormthirst-ctrl/simple-harvest-5e/releases/latest/download/module.json
```

Then enable **Simple Harvest 5e** in your world.

## Harvesting

1. In the token controls, click the scissors.
2. Click the dead creature. Right-click or press **Escape** to cancel.
3. Choose who is harvesting and which part to take, then roll.

If you already have the creature targeted, step 2 is skipped. A GM can also select it instead.

**A GM must be logged in**, because players can't change monsters themselves.

| Rarity | DC | Example |
| --- | --- | --- |
| Common | 10 | Stirge blood-sac, for a Potion of Healing |
| Uncommon | 13 | Hell hound fire gland, for a Potion of Fire Resistance |
| Rare | 16 | Troll marrow, for a Potion of Superior Healing |
| Very rare | 19 | Hydra heart's blood, for a Potion of Supreme Healing |
| Legendary | 22 | Adult dragon heart's blood |

| Result | What you get |
| --- | --- |
| Beat the DC by 5 or more | Two, if the creature could sensibly have two. Otherwise the same as meeting the DC |
| Meet the DC | One, or the part's own quantity if it has one |
| Miss by 4 or less | A damaged part. Two damaged parts of the same kind combine into a good one by themselves |
| Miss by 5 or more | Ruined |

Each part of a creature can be tried once. A cancelled roll doesn't count.

Giants' nails can also be clipped from a sleeping or unconscious giant.

### With Argon - Combat HUD

If you use **Argon - Combat HUD (DND5E)**, player characters also get a **Harvest** button in the HUD. It works the same way: click it, then click the creature. The character shown in the HUD is chosen for you. Each player can turn it off in the module settings. Argon is optional.

## For the GM

Open the harvest window on any creature to find two extra buttons:

- **Edit parts** sets what that creature gives. It's saved on the sidebar actor, so it covers every token of it. This is how you add homebrew creatures.
- **Reset** lets a creature be harvested again.

Parts are written one per line, for example:

```
Living marrow | rare | Potion of Superior Healing | two
Troll nose | common | A terrible smell | DC 12, amount 1d4, price 2
```

### Importing parts from a file

To add a lot at once, or share a list with another GM, use a JSON file:

1. In the module settings, click **Import from JSON**.
2. Click **Download template** and fill it in with any text editor. The template explains each field.
3. Open the same window again, choose your file and click **Import**.

```json
{
  "onlyUseTheseParts": false,
  "parts": [
    {
      "name": "Griffon pinion",
      "creatures": ["Griffon", "Hippogriff"],
      "rarity": "uncommon",
      "makes": "Potion of Flying",
      "quantity": "1d4",
      "price": 20
    }
  ]
}
```

- Your parts are added to the built-in list. A part with the same name as a built-in one replaces it.
- `quantity` is how many a success gives: a number, or dice in quotes. Without it, a success gives one, or two if `"two": true` and the roll beats the DC by 5.
- `price` is what each one is worth in gp. Without it, the rarity sets the price.
- Set `onlyUseTheseParts` to `true` to switch the built-in list off.
- If anything in the file is wrong, nothing is imported and the window lists what to fix.
- Imported parts are saved in the world, so updating the module doesn't touch them. **Remove imported** takes them out again.
- A list set with **Edit parts** still wins for that creature.

Creatures are recognised by name. If you rename one, the module still knows what it is from the compendium entry it came from.

Humanoids and most undead give nothing. Add them with **Edit parts** if your table wants that.

The module doesn't do brewing. The parts are ordinary loot items, so use whatever crafting rules you like.

## Settings

| Setting | Default |
| --- | --- |
| Skill for harvesting | Medicine |
| DCs by rarity | 10, 13, 16, 19, 22 |
| Show DCs to players | Off (they always see the rarity) |
| Harvest button in Argon Combat HUD | On (each player's own choice; only listed if Argon is active) |
| Minutes per attempt | 0, which leaves the world clock alone |
| Remove the creature's token | Never. Can be after the first attempt, or once every part has been tried |

### Removing the token

With **Remove the creature's token** on, a dead creature is deleted from the map after harvesting, whether or not the check succeeds.

- **After the first attempt** means the creature's other parts can't be harvested. Choose **Once every part has been tried** to allow them all.
- Anything the creature is still carrying goes with the token, so loot it first.
- A cancelled roll doesn't count, and living creatures are never removed.
- If another player is still rolling for a part, the token stays until they finish.

## For macro users

```js
const harvest = game.modules.get("simple-harvest-5e").api;
harvest.openHarvest();                             // same as the button
harvest.editParts(game.actors.getName("Troll"));   // GM: edit what an actor gives
harvest.createItems();                             // GM: put every part in an Items folder
harvest.openImport();                              // GM: the import window
```

## Customising

The built-in list is in `scripts/data.js`. Updating the module replaces any edits there, so use **Edit parts** or a JSON file instead.

## Licence

MIT. See [LICENSE](LICENSE).

This is an unofficial fan project, not affiliated with or endorsed by Wizards of the Coast. It contains creature names only, with no stat blocks or rules text.
