import { MODULE_ID, FLAG_KEY, SETTINGS, getSetting } from "./settings.js";

const COMBAT_SKILL_ACTIONS = new Set([
  "administer-first-aid",
  "balance",
  "battle-medicine",
  "bon-mot",
  "climb",
  "coerce",
  "command-an-animal",
  "conceal-an-object",
  "create-a-diversion",
  "demoralize",
  "disable-device",
  "disarm",
  "escape",
  "feint",
  "force-open",
  "grapple",
  "hide",
  "high-jump",
  "long-jump",
  "palm-an-object",
  "perform",
  "pick-a-lock",
  "point-out",
  "recall-knowledge",
  "reposition",
  "request",
  "seek",
  "shove",
  "sneak",
  "steal",
  "swim",
  "treat-poison",
  "trip",
  "tumble-through"
]);

const REACTION_SKILL_ACTIONS = new Set([
  "aid",
  "arrest-a-fall",
  "grab-an-edge"
]);

const IGNORED_CONTEXT_TYPES = new Set([
  "damage-roll",
  "saving-throw",
  "flat-check",
  "initiative",
  "recovery-check",
  "counteract-check"
]);

/** Short-lived dedupe map: combatantId -> { key, timestamp } */
const recentActionCache = new Map();

/** Tracks each token's last known canvas coordinates on the GM client. */
const lastKnownTokenPositions = new Map();

/**
 * Record a token's current position for future movement delta calculations.
 * @param {TokenDocument} tokenDoc
 */
export function syncTokenPosition(tokenDoc) {
  if (!tokenDoc?.id) return;
  if (!Number.isFinite(tokenDoc.x) || !Number.isFinite(tokenDoc.y)) return;
  lastKnownTokenPositions.set(tokenDoc.id, { x: tokenDoc.x, y: tokenDoc.y });
}

/**
 * Record current positions for all combatants in a combat.
 * @param {Combat} combat
 */
export function syncCombatTokenPositions(combat) {
  if (!combat?.combatants) return;
  for (const combatant of combat.combatants) {
    if (combatant.token) syncTokenPosition(combatant.token);
  }
}

/**
 * Extract a numeric speed value from a PF2e speed entry (number, object, or string).
 * @param {*} entry
 * @returns {number}
 */
function parseSpeedEntry(entry) {
  if (typeof entry === "number") return Number.isFinite(entry) && entry > 0 ? entry : 0;
  if (typeof entry === "string") {
    const parsed = parseInt(entry, 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  }
  if (entry && typeof entry === "object") {
    const val = Number(entry.value ?? entry.total ?? entry.base);
    return Number.isFinite(val) && val > 0 ? val : 0;
  }
  return 0;
}

/**
 * Read an actor's speed in feet (compatible with PF2e v6-v8+ and non-land speeds).
 * Respects the token's selected movementAction (walk/fly/swim/climb/burrow/crawl) when available.
 * @param {Actor} actor
 * @param {TokenDocument|null} [tokenDoc=null]
 * @returns {number}
 */
export function getActorSpeed(actor, tokenDoc = null) {
  const targetActor = tokenDoc?.actor ?? actor;
  const speeds = targetActor?.system?.movement?.speeds ?? targetActor?.movement?.speeds;
  const moveAction = tokenDoc?.movementAction;
  const actionKeyMap = {
    walk: "land",
    fly: "fly",
    swim: "swim",
    climb: "climb",
    burrow: "burrow"
  };

  if (speeds) {
    if (moveAction === "crawl") {
      const crawl = parseSpeedEntry(speeds.land?.crawl ?? 5);
      if (crawl > 0) return crawl;
    }

    const preferredKey = actionKeyMap[moveAction];
    if (preferredKey && speeds[preferredKey] !== undefined) {
      const val = parseSpeedEntry(speeds[preferredKey]);
      if (val > 0) return val;
    }

    for (const key of ["land", "fly", "swim", "burrow", "climb", "travel"]) {
      const val = parseSpeedEntry(speeds[key]);
      if (val > 0) return val;
    }
  }

  const legacySpeed = targetActor?.system?.attributes?.speed;
  const legacyDirect = parseSpeedEntry(
    legacySpeed?.total ?? legacySpeed?.value ?? targetActor?.system?.details?.speed
  );
  if (legacyDirect > 0) return legacyDirect;

  if (Array.isArray(legacySpeed?.otherSpeeds)) {
    for (const other of legacySpeed.otherSpeeds) {
      const val = parseSpeedEntry(other);
      if (val > 0) return val;
    }
  }

  return 25;
}

/**
 * Measure grid distance between two token positions in scene units (feet).
 * @param {{ x: number, y: number }} p1
 * @param {{ x: number, y: number }} p2
 * @returns {number}
 */
export function measureGridDistance(p1, p2) {
  if (!canvas?.grid) return 0;
  if (typeof canvas.grid.measurePath === "function") {
    const res = canvas.grid.measurePath([p1, p2]);
    return Number(res?.distance) || 0;
  }
  if (typeof canvas.grid.measureDistance === "function") {
    return Number(canvas.grid.measureDistance(p1, p2, { gridSpaces: true })) || 0;
  }
  return 0;
}

/**
 * Clamp a number between min and max without relying on Foundry polyfills.
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Read a numeric PF2e condition value from an actor.
 * @param {Actor} actor
 * @param {string} slug
 * @returns {number}
 */
function getConditionValue(actor, slug) {
  if (!actor) return 0;
  const direct = actor.getCondition?.(slug);
  if (direct && !direct.isExpired) return Number(direct.value) || 1;
  const fromList = actor.itemTypes?.condition?.find(
    (c) => c.slug === slug && !c.isExpired
  );
  if (fromList) return Number(fromList.value) || 1;
  return 0;
}

/**
 * Compute max actions and reactions for an actor based on PF2e conditions.
 * @param {Actor} actor
 * @returns {{ maxActions: number, maxReactions: number }}
 */
export function computeTurnActionLimits(actor) {
  const slowed = getConditionValue(actor, "slowed");
  const stunned = getConditionValue(actor, "stunned");
  const quickened = getConditionValue(actor, "quickened") > 0 ? 1 : 0;
  const penalty = Math.max(slowed, stunned);
  const maxActions = Math.max(0, 3 + quickened - penalty);
  return { maxActions, maxReactions: 1 };
}

/**
 * Sync maxActions for any active combatant belonging to the given actor
 * when conditions or effects (e.g. Quickened, Slowed, Stunned) change.
 * @param {Actor} actor
 */
export async function syncCombatantActionLimits(actor) {
  if (!actor || !game.users.activeGM?.isSelf) return;
  const combat = game.combat ?? game.combats?.active;
  if (!combat?.started) return;

  const matching = combat.combatants.filter((c) => c.actorId === actor.id);
  if (!matching.length) return;

  const { maxActions } = computeTurnActionLimits(actor);
  for (const combatant of matching) {
    const current = getCombatantState(combatant);
    if (current.maxActions !== maxActions) {
      await updateCombatantState(combatant, { maxActions });
    }
  }
}

/**
 * Read the current action state from a combatant's flags.
 * @param {Combatant} combatant
 * @returns {{ actionsUsed: number, maxActions: number, reactionUsed: boolean, maxReactions: number, history: Array }}
 */
export function getCombatantState(combatant) {
  const stored = combatant?.getFlag(MODULE_ID, FLAG_KEY);
  if (stored) {
    return {
      actionsUsed: Number(stored.actionsUsed) || 0,
      maxActions: Number(stored.maxActions ?? 3),
      reactionUsed: Boolean(stored.reactionUsed),
      maxReactions: Number(stored.maxReactions ?? 1),
      history: Array.isArray(stored.history) ? stored.history : [],
      moveSession: stored.moveSession ?? null
    };
  }
  const limits = computeTurnActionLimits(combatant?.actor);
  return {
    actionsUsed: 0,
    maxActions: limits.maxActions,
    reactionUsed: false,
    maxReactions: limits.maxReactions,
    history: [],
    moveSession: null
  };
}

/**
 * Update a combatant's action state flag.
 * @param {Combatant} combatant
 * @param {Object} patch
 */
export async function updateCombatantState(combatant, patch) {
  if (!combatant) return;
  const current = getCombatantState(combatant);
  const maxActions = Math.max(0, Number(patch.maxActions ?? current.maxActions));
  const actionsUsed = clamp(
    Number(patch.actionsUsed ?? current.actionsUsed),
    0,
    maxActions
  );
  const next = {
    actionsUsed,
    maxActions,
    reactionUsed: patch.reactionUsed ?? current.reactionUsed,
    maxReactions: Math.max(0, Number(patch.maxReactions ?? current.maxReactions)),
    history: patch.history ?? current.history,
    moveSession:
      patch.moveSession !== undefined ? patch.moveSession : current.moveSession
  };
  await combatant.setFlag(MODULE_ID, FLAG_KEY, next);
}

/**
 * Reset a combatant's actions and reaction for the start of their turn.
 * @param {Combatant} combatant
 */
export async function resetCombatantTurn(combatant) {
  if (!combatant) return;
  if (combatant.token) syncTokenPosition(combatant.token);
  const limits = computeTurnActionLimits(combatant.actor);
  await combatant.setFlag(MODULE_ID, FLAG_KEY, {
    actionsUsed: 0,
    maxActions: limits.maxActions,
    reactionUsed: false,
    maxReactions: limits.maxReactions,
    history: [],
    moveSession: null
  });
}

/**
 * Spend actions or a reaction on a combatant and record it in history.
 * Any non-movement action closes an open dynamic movement window.
 * @param {Combatant} combatant
 * @param {{ type: "action"|"reaction", cost: number, label: string }} entry
 */
export async function spendCombatantAction(combatant, { type, cost, label }) {
  if (!combatant) return;
  const state = getCombatantState(combatant);
  const history = [
    ...state.history.slice(-9),
    {
      label: label || (type === "reaction" ? "Reaction" : "Action"),
      cost: type === "reaction" ? 1 : cost,
      type,
      timestamp: Date.now()
    }
  ];

  if (type === "reaction") {
    await updateCombatantState(combatant, {
      reactionUsed: true,
      history
    });
  } else {
    await updateCombatantState(combatant, {
      actionsUsed: state.actionsUsed + cost,
      history,
      moveSession: null
    });
  }
}

/**
 * Shared processor for token movement (ruler path, manual drag, and Ctrl+Z undo).
 * @param {{ tokenDoc: TokenDocument, prevPos: { x: number, y: number }, rulerDistance?: number, isUndo?: boolean }} params
 */
async function processTokenMovement({ tokenDoc, prevPos, curPosOverride, rulerDistance, isUndo }) {
  const combat = game.combat ?? game.combats?.active;
  if (!combat?.started || combat.combatant?.tokenId !== tokenDoc.id) return;
  if (!prevPos) return;

  const combatant = combat.combatant;
  const state = getCombatantState(combatant);
  const speed = getActorSpeed(combatant.actor, tokenDoc);

  const hasOpenSession = Boolean(state.moveSession);
  const anchor = hasOpenSession
    ? { x: state.moveSession.anchorX, y: state.moveSession.anchorY }
    : prevPos;
  const prevSpent = hasOpenSession ? Number(state.moveSession.actionsSpent) || 0 : 0;
  const segments = Array.isArray(state.moveSession?.segments)
    ? [...state.moveSession.segments]
    : [];

  const curPos = curPosOverride ?? { x: tokenDoc.x, y: tokenDoc.y };
  const matchUndoIdx = segments.findIndex(
    (s) => Math.abs(s.fromX - curPos.x) < 1 && Math.abs(s.fromY - curPos.y) < 1
  );

  if (isUndo || matchUndoIdx >= 0) {
    if (matchUndoIdx >= 0) {
      segments.splice(matchUndoIdx);
    } else if (segments.length > 0) {
      segments.pop();
    } else if (isUndo && state.history.at(-1)?.isMove) {
      // Fallback: if moveSession was already cleared but the last tracked entry was a move
      const undoneDist = Number.isFinite(rulerDistance) && rulerDistance > 0
        ? rulerDistance
        : measureGridDistance(prevPos, curPos);
      const refund = undoneDist <= 0.1 ? 0 : Math.ceil((undoneDist - 0.01) / speed);
      if (refund > 0) {
        const nextHistory = state.history.slice(0, -1);
        await updateCombatantState(combatant, {
          actionsUsed: Math.max(0, state.actionsUsed - refund),
          moveSession: null,
          history: nextHistory
        });
      }
      return;
    }
  } else {
    const directFromAnchor = measureGridDistance(anchor, curPos);
    if (
      segments.length === 1 &&
      directFromAnchor < segments[0].distance - 0.1
    ) {
      segments[0] = {
        fromX: anchor.x,
        fromY: anchor.y,
        toX: curPos.x,
        toY: curPos.y,
        distance: directFromAnchor
      };
    } else {
      const segDist =
        Number.isFinite(rulerDistance) && rulerDistance >= 0
          ? rulerDistance
          : measureGridDistance(prevPos, curPos);
      if (segDist > 0.1) {
        segments.push({
          fromX: prevPos.x,
          fromY: prevPos.y,
          toX: curPos.x,
          toY: curPos.y,
          distance: segDist
        });
      }
    }
  }

  const totalDistance = segments.reduce((sum, s) => sum + (Number(s.distance) || 0), 0);
  const neededActions =
    totalDistance <= 0.1 ? 0 : Math.ceil((totalDistance - 0.01) / speed);

  const baseActions = Math.max(0, state.actionsUsed - prevSpent);
  const maxMoveAllowed = Math.max(0, state.maxActions - baseActions);
  const clampedMoveActions = clamp(neededActions, 0, maxMoveAllowed);
  const nextActionsUsed = baseActions + clampedMoveActions;

  const nextMoveSession =
    segments.length === 0 || clampedMoveActions === 0
      ? null
      : {
          anchorX: anchor.x,
          anchorY: anchor.y,
          actionsSpent: clampedMoveActions,
          segments
        };

  let nextHistory = [...state.history];
  if (hasOpenSession && nextHistory.length && nextHistory[nextHistory.length - 1].isMove) {
    nextHistory.pop();
  }
  if (clampedMoveActions > 0) {
    nextHistory = [
      ...nextHistory.slice(-9),
      {
        label: `Stride (${Math.round(totalDistance)} ft)`,
        cost: clampedMoveActions,
        type: "action",
        isMove: true,
        timestamp: Date.now()
      }
    ];
  }

  await updateCombatantState(combatant, {
    actionsUsed: nextActionsUsed,
    moveSession: nextMoveSession,
    history: nextHistory
  });
}

/**
 * Handle Foundry v13+ moveToken hook, which includes exact ruler waypoint distance and undo state.
 * Runs only on the active GM client.
 * @param {TokenDocument} tokenDoc
 * @param {Object} movement
 * @param {Object} operation
 */
export async function handleMoveToken(tokenDoc, movement, operation) {
  if (!game.users.activeGM?.isSelf) return;

  const fallbackPrev = lastKnownTokenPositions.get(tokenDoc.id);
  const originPos =
    Number.isFinite(movement?.origin?.x) && Number.isFinite(movement?.origin?.y)
      ? { x: movement.origin.x, y: movement.origin.y }
      : fallbackPrev;
  const destPos =
    Number.isFinite(movement?.destination?.x) && Number.isFinite(movement?.destination?.y)
      ? { x: movement.destination.x, y: movement.destination.y }
      : { x: tokenDoc.x, y: tokenDoc.y };

  lastKnownTokenPositions.set(tokenDoc.id, destPos);

  if (!getSetting(SETTINGS.ENABLED) || !getSetting(SETTINGS.AUTO_TRACK_MOVEMENT)) {
    return;
  }
  if (movement?.method === "teleport") return;

  const isUndo = Boolean(
    operation?.isUndo || movement?.method === "undo"
  );
  const rulerDistance = Number(movement?.passed?.distance);

  await processTokenMovement({
    tokenDoc,
    prevPos: originPos,
    curPosOverride: destPos,
    rulerDistance: Number.isFinite(rulerDistance) ? rulerDistance : undefined,
    isUndo
  });
}

/**
 * Fallback handler for updateToken (Foundry v12 only; v13+ uses moveToken).
 * Runs only on the active GM client.
 * @param {TokenDocument} tokenDoc
 * @param {Object} changes
 * @param {Object} options
 */
export async function handleTokenMove(tokenDoc, changes, options) {
  if (!game.users.activeGM?.isSelf) return;
  if (changes.x === undefined && changes.y === undefined) return;

  // If Foundry's v13+ movement workflow will fire moveToken for this token, let handleMoveToken process it
  const movementOp = options?._movement?.[tokenDoc.id];
  if (movementOp?.passed?.waypoints?.length > 0) return;

  const prevPos = lastKnownTokenPositions.get(tokenDoc.id);
  syncTokenPosition(tokenDoc);

  if (!getSetting(SETTINGS.ENABLED) || !getSetting(SETTINGS.AUTO_TRACK_MOVEMENT)) {
    return;
  }
  if ((game.release?.generation ?? 12) < 13 && options?.teleport) return;

  const isUndo = Boolean(options?.isUndo);
  await processTokenMovement({
    tokenDoc,
    prevPos,
    rulerDistance: undefined,
    isUndo
  });
}

/**
 * Resolve the combatant in the active combat corresponding to a chat message.
 * @param {ChatMessage} message
 * @param {Combat} combat
 * @returns {Combatant|null}
 */
function resolveMessageCombatant(message, combat) {
  const tokenId = message.speaker?.token;
  if (tokenId) {
    const byToken = combat.combatants.find((c) => c.tokenId === tokenId);
    if (byToken) return byToken;
  }
  const actorId = message.speaker?.actor;
  if (actorId) {
    return combat.combatants.find((c) => c.actorId === actorId) ?? null;
  }
  return null;
}

/**
 * Parse a PF2e spell casting time string into action cost or reaction.
 * @param {string|number} rawTime
 * @returns {{ type: "action"|"reaction", cost: number }|null}
 */
function parseSpellTime(rawTime) {
  if (rawTime === undefined || rawTime === null) return null;
  const str = String(rawTime).trim().toLowerCase();
  if (str === "reaction") return { type: "reaction", cost: 1 };
  if (str === "free") return null;
  const match = str.match(/^(\d)/);
  if (match) {
    const cost = clamp(Number(match[1]), 1, 3);
    return { type: "action", cost };
  }
  return null;
}

/**
 * Prevent double-counting when an item card and its roll are posted simultaneously.
 * @param {string} combatantId
 * @param {string} key
 * @returns {boolean}
 */
function isDuplicateEvent(combatantId, key) {
  const now = Date.now();
  const prev = recentActionCache.get(combatantId);
  if (prev && prev.key === key && now - prev.timestamp < 1500) {
    return true;
  }
  recentActionCache.set(combatantId, { key, timestamp: now });
  return false;
}

/**
 * Extract a known combat/reaction skill action slug from PF2e chat context.
 * PF2e places action slugs in context.options as "action:<slug>" (e.g. "action:disarm").
 * @param {Object} context
 * @returns {string}
 */
function extractSkillActionSlug(context) {
  const direct = (context.action || context.slug || "").toLowerCase();
  if (COMBAT_SKILL_ACTIONS.has(direct) || REACTION_SKILL_ACTIONS.has(direct)) {
    return direct;
  }
  const options = Array.isArray(context.options) ? context.options : [];
  for (const opt of options) {
    if (typeof opt !== "string") continue;
    const match = opt.match(/^action:([a-z0-9-]+)(?::|$)/i);
    if (match) {
      const slug = match[1].toLowerCase();
      if (COMBAT_SKILL_ACTIONS.has(slug) || REACTION_SKILL_ACTIONS.has(slug)) {
        return slug;
      }
    }
  }
  return "";
}

/**
 * Inspect a newly created PF2e chat message and automatically update action tracking.
 * Runs only on the active GM client.
 * @param {ChatMessage} message
 */
export async function handleCreateChatMessage(message) {
  if (!game.users.activeGM?.isSelf) return;
  if (!getSetting(SETTINGS.ENABLED)) return;

  const combat = game.combat ?? game.combats?.active;
  if (!combat?.started) return;

  const combatant = resolveMessageCombatant(message, combat);
  if (!combatant) return;

  const pf2eFlags = message.flags?.pf2e ?? {};
  const context = pf2eFlags.context ?? {};
  const contextType = context.type ?? "";

  if (IGNORED_CONTEXT_TYPES.has(contextType)) return;
  if (
    context.options?.includes?.("action:free") ||
    context.options?.includes?.("self:action:trait:downtime") ||
    context.options?.includes?.("self:action:trait:exploration")
  ) {
    return;
  }

  const isActiveTurn = combat.combatant?.id === combatant.id;
  const resolveUuidSync = foundry.utils?.fromUuidSync ?? fromUuidSync;
  const item =
    message.item ??
    (pf2eFlags.origin?.uuid ? resolveUuidSync(pf2eFlags.origin.uuid) : null);
  const originKey = pf2eFlags.origin?.uuid || item?.uuid || context.identifier || contextType;

  // 1. Attack rolls / Strikes
  if (contextType === "attack-roll") {
    if (!getSetting(SETTINGS.AUTO_TRACK_STRIKES)) return;

    const isReaction =
      context.options?.includes?.("reaction") ||
      context.traits?.includes?.("reaction");

    if (!isActiveTurn && !isReaction) return;
    if (isDuplicateEvent(combatant.id, `attack:${originKey}`)) return;

    const label = item?.name || context.title || "Strike";
    await spendCombatantAction(combatant, {
      type: isReaction ? "reaction" : "action",
      cost: 1,
      label
    });
    return;
  }

  // 2. Combat Skill / Perception checks
  if (contextType === "skill-check" || contextType === "perception-check") {
    if (!getSetting(SETTINGS.AUTO_TRACK_SKILLS)) return;

    const slug = extractSkillActionSlug(context);
    if (!slug) return;

    const isReaction =
      REACTION_SKILL_ACTIONS.has(slug) ||
      context.options?.includes?.("reaction") ||
      context.traits?.includes?.("reaction");

    if (!isActiveTurn && !isReaction) return;
    if (isDuplicateEvent(combatant.id, `skill:${slug}`)) return;

    const cost = isReaction
      ? 1
      : clamp(Number(item?.system?.actions?.value) || 1, 1, 3);
    const label = context.title || item?.name || slug;
    await spendCombatantAction(combatant, {
      type: isReaction ? "reaction" : "action",
      cost,
      label
    });
    return;
  }

  // 3. Item / Feat / Action / Spell chat cards
  if ((!contextType || contextType === "spell-cast") && item) {
    if (!getSetting(SETTINGS.AUTO_TRACK_ITEMS)) return;

    if (item.type === "spell" || pf2eFlags.casting) {
      const parsed = parseSpellTime(item.system?.time?.value);
      if (!parsed) return;
      if (parsed.type === "action" && !isActiveTurn) return;
      if (isDuplicateEvent(combatant.id, `item:${item.uuid}`)) return;

      await spendCombatantAction(combatant, {
        type: parsed.type,
        cost: parsed.cost,
        label: item.name
      });
      return;
    }

    const actionType = item.system?.actionType?.value;
    if (actionType === "reaction") {
      if (isDuplicateEvent(combatant.id, `item:${item.uuid}`)) return;
      await spendCombatantAction(combatant, {
        type: "reaction",
        cost: 1,
        label: item.name
      });
      return;
    }

    if (actionType === "action" && isActiveTurn) {
      const cost = clamp(Number(item.system?.actions?.value) || 1, 1, 3);
      if (isDuplicateEvent(combatant.id, `item:${item.uuid}`)) return;
      await spendCombatantAction(combatant, {
        type: "action",
        cost,
        label: item.name
      });
    }
  }
}
