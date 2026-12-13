import { MODULE_ID, FLAG_KEY, SETTINGS, getSetting, registerSettings } from "./settings.js";
import {
  handleCreateChatMessage,
  handleMoveToken,
  handleTokenMove,
  resetCombatantTurn,
  syncCombatantActionLimits,
  syncCombatTokenPositions
} from "./tracker.js";
import { ActionTrackerHUD } from "./hud.js";

const hud = new ActionTrackerHUD();

Hooks.once("init", () => {
  registerSettings(() => hud.scheduleRender());
});

Hooks.once("ready", () => {
  const combat = game.combat ?? game.combats?.active;
  if (combat) syncCombatTokenPositions(combat);
  hud.render();
});

Hooks.on("combatStart", async (combat) => {
  if (game.users.activeGM?.isSelf && getSetting(SETTINGS.ENABLED)) {
    for (const combatant of combat.combatants) {
      await resetCombatantTurn(combatant);
    }
  }
  hud.scheduleRender();
});

Hooks.on("combatTurnChange", async (combat, _prior, current) => {
  if (game.users.activeGM?.isSelf && getSetting(SETTINGS.ENABLED)) {
    const nextCombatant = combat.combatants.get(current?.combatantId) ?? combat.combatant;
    if (nextCombatant) {
      await resetCombatantTurn(nextCombatant);
    }
  }
  hud.scheduleRender();
});

Hooks.on("createCombatant", async (combatant) => {
  if (
    game.users.activeGM?.isSelf &&
    getSetting(SETTINGS.ENABLED) &&
    combatant.combat?.started
  ) {
    await resetCombatantTurn(combatant);
  }
  hud.scheduleRender();
});

Hooks.on("updateCombatant", (_combatant, changed) => {
  if (
    changed?.flags?.[MODULE_ID]?.[FLAG_KEY] !== undefined ||
    changed?.hidden !== undefined ||
    changed?.defeated !== undefined
  ) {
    hud.scheduleRender();
  }
});

Hooks.on("deleteCombatant", () => hud.scheduleRender());
Hooks.on("deleteCombat", () => {
  hud.clearMovementHighlight();
  hud.scheduleRender();
});
Hooks.on("updateCombat", () => hud.scheduleRender());
Hooks.on("moveToken", (token, movement, operation) => {
  handleMoveToken(token, movement, operation);
  const combat = game.combat ?? game.combats?.active;
  if (combat?.started && combat.combatant?.tokenId === token.id) {
    hud.scheduleRender();
  }
});
Hooks.on("updateToken", (token, changes, options) => {
  handleTokenMove(token, changes, options);
  const combat = game.combat ?? game.combats?.active;
  if (combat?.started && combat.combatant?.tokenId === token.id) {
    hud.scheduleRender();
  }
});
Hooks.on("hoverToken", (token, hovered) => {
  hud.setHoveredToken(token, hovered);
});
Hooks.on("canvasTearDown", () => hud.clearMovementHighlight());
Hooks.on("canvasReady", () => {
  const combat = game.combat ?? game.combats?.active;
  if (combat) syncCombatTokenPositions(combat);
  hud.scheduleRender();
});
Hooks.on("renderCombatTracker", () => hud.scheduleRender());

Hooks.on("createChatMessage", (message) => {
  handleCreateChatMessage(message);
});

const onActorConditionOrEffectChange = (item) => {
  if (!getSetting(SETTINGS.ENABLED)) return;
  if (item?.type !== "condition" && item?.type !== "effect") return;
  if (item.parent?.documentName !== "Actor") return;
  // Microtask delay allows PF2e Rule Elements to finish granting/removing child conditions
  queueMicrotask(() => syncCombatantActionLimits(item.parent));
};

Hooks.on("createItem", onActorConditionOrEffectChange);
Hooks.on("updateItem", onActorConditionOrEffectChange);
Hooks.on("deleteItem", onActorConditionOrEffectChange);
