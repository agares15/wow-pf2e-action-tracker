import { MODULE_ID, SETTINGS, getSetting } from "./settings.js";
import {
  getActorSpeed,
  getCombatantState,
  measureGridDistance,
  updateCombatantState,
  resetCombatantTurn
} from "./tracker.js";

const MOVE_HIGHLIGHT_LAYER = "wow-pf2e-at-move";

const TEMPLATE_PATH = `modules/${MODULE_ID}/templates/action-hud.hbs`;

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
 * Render a Handlebars template in a Foundry v12/v13-compatible way.
 * @param {string} path
 * @param {Object} data
 * @returns {Promise<string>}
 */
async function renderTemplateCompat(path, data) {
  const fn = foundry.applications?.handlebars?.renderTemplate ?? renderTemplate;
  return fn(path, data);
}

/**
 * Singleton manager for the floating Action Tracker HUD.
 */
export class ActionTrackerHUD {
  constructor() {
    this.container = null;
    this._renderQueued = false;
    this._dragState = null;
    this._hoveredTokenId = null;
  }

  /** Ensure the root HUD container exists in the DOM and bind events once. */
  _ensureContainer() {
    if (this.container && document.body.contains(this.container)) return;
    this.container = document.createElement("div");
    this.container.id = "pf2e-action-tracker-hud";
    this.container.addEventListener("click", (ev) => this._onClick(ev));
    this.container.addEventListener("pointerdown", (ev) => this._onPointerDown(ev));
    this.container.addEventListener("dblclick", (ev) => this._onDoubleClick(ev));
    document.body.appendChild(this.container);
  }

  /** Schedule a debounced render on the next animation frame. */
  scheduleRender() {
    if (this._renderQueued) return;
    this._renderQueued = true;
    requestAnimationFrame(() => {
      this._renderQueued = false;
      this.render();
    });
  }

  /** Render or clear the floating HUD based on current combat state. */
  async render() {
    if (!game.ready) return;
    this._ensureContainer();

    try {
      const enabled = getSetting(SETTINGS.ENABLED);
      const combat = game.combat ?? game.combats?.active;

      if (!enabled || !combat?.started || !combat.combatant) {
        this.container.innerHTML = "";
        this.clearMovementHighlight();
        return;
      }

      const active = combat.combatant;
      const isGM = Boolean(game.user?.isGM);
      const isOwnTurn = Boolean(active.isOwner && !isGM);
      const showOnlyOwnTurn = getSetting(SETTINGS.SHOW_ONLY_OWN_TURN);

      // Respect hidden combatants for non-GM users (use Combatant#hidden, not #visible)
      const isHiddenFromPlayer = !isGM && Boolean(active.hidden) && !active.isOwner;
      if (isHiddenFromPlayer || (!isGM && showOnlyOwnTurn && !isOwnTurn)) {
        this.container.innerHTML = "";
        return;
      }

      if (!isGM && !isOwnTurn) {
        const isPartyMember = Boolean(
          active.actor?.hasPlayerOwner ||
            active.token?.disposition === CONST.TOKEN_DISPOSITIONS.FRIENDLY
        );
        if (isPartyMember && !getSetting(SETTINGS.SHOW_PARTY_ACTIONS)) {
          this.container.innerHTML = "";
          return;
        }
        if (!isPartyMember && !getSetting(SETTINGS.SHOW_ENEMY_ACTIONS)) {
          this.container.innerHTML = "";
          return;
        }
      }

      // Respect PF2e metagame "Tokens Determine NPC Name Visibility"
      let displayName = active.name;
      if (!isGM && !active.isOwner) {
        const tokenSetsName =
          game.settings.settings.has("pf2e.metagame_tokenSetsNameVisibility") &&
          Boolean(game.settings.get("pf2e", "metagame_tokenSetsNameVisibility"));
        if (tokenSetsName) {
          const canSeeName =
            typeof active.playersCanSeeName === "boolean"
              ? active.playersCanSeeName
              : [
                  CONST.TOKEN_DISPLAY_MODES.ALWAYS,
                  CONST.TOKEN_DISPLAY_MODES.HOVER
                ].includes(active.token?.displayName);
          if (!canSeeName) {
            displayName = game.i18n.localize("PF2E_AT.UnknownCombatant");
          }
        }
      }

      const state = getCombatantState(active);
      const remaining = Math.max(0, state.maxActions - state.actionsUsed);
      // Actions are spent from right to left
      const actionPips = Array.from({ length: state.maxActions }, (_, idx) => ({
        index: state.maxActions - idx,
        used: idx >= remaining
      }));

      // If a player is off-turn, show their own reaction availability badge
      let showOwnReactionBadge = false;
      let ownReactionUsed = false;
      if (!isGM && !isOwnTurn) {
        const owned = combat.combatants.find((c) => c.isOwner && !c.defeated);
        if (owned) {
          showOwnReactionBadge = true;
          ownReactionUsed = getCombatantState(owned).reactionUsed;
        }
      }

      const historyLines = state.history
        .map((h) => `• ${h.label} (${h.type === "reaction" ? "↺" : `${h.cost}A`})`)
        .join("\n");
      const historyTooltip = historyLines
        ? `${game.i18n.localize("PF2E_AT.RecentActions")}:\n${historyLines}`
        : game.i18n.localize("PF2E_AT.NoActionsYet");

      const savedPos = getSetting(SETTINGS.HUD_POSITION);
      const hasCustomPos =
        savedPos &&
        Number.isFinite(savedPos.left) &&
        Number.isFinite(savedPos.top);
      const customLeft = hasCustomPos
        ? clamp(savedPos.left, 8, Math.max(8, window.innerWidth - 120))
        : 0;
      const customTop = hasCustomPos
        ? clamp(savedPos.top, 8, Math.max(8, window.innerHeight - 60))
        : 0;
      const topOffset = hasCustomPos
        ? 0
        : this._computeAutoTopOffset(12);

      const rawScaleX =
        active.token?.texture?.scaleX ??
        active.actor?.prototypeToken?.texture?.scaleX ??
        1;
      const rawScaleY =
        active.token?.texture?.scaleY ??
        active.actor?.prototypeToken?.texture?.scaleY ??
        rawScaleX;
      const scaleX = Number.isFinite(rawScaleX)
        ? clamp(Math.abs(rawScaleX), 0.25, 3)
        : 1;
      const scaleY = Number.isFinite(rawScaleY)
        ? clamp(Math.abs(rawScaleY), 0.25, 3)
        : scaleX;

      const html = await renderTemplateCompat(TEMPLATE_PATH, {
        visible: true,
        isGM,
        isOwnTurn,
        topOffset,
        hasCustomPos,
        customLeft,
        customTop,
        activeCombatant: {
          id: active.id,
          name: displayName,
          img: active.img,
          scaleX,
          scaleY
        },
        actionPips,
        actionsUsed: state.actionsUsed,
        actionsRemaining: remaining,
        maxActions: state.maxActions,
        reactionUsed: state.reactionUsed,
        showOwnReactionBadge,
        ownReactionUsed,
        historyTooltip
      });

      this.container.innerHTML = html;
      this.updateMovementHighlight(combat, active, state);
    } catch (err) {
      console.error(`${MODULE_ID} | Failed to render HUD:`, err);
    }
  }

  /**
   * Handle GM click interactions on the HUD.
   * @param {MouseEvent} ev
   */
  async _onClick(ev) {
    if (!game.user.isGM) return;
    const btn = ev.target.closest("[data-action]");
    if (!btn) return;

    const combatant = game.combat?.combatant;
    if (!combatant) return;

    const action = btn.dataset.action;
    const state = getCombatantState(combatant);

    if (action === "set-pip") {
      const clickedIndex = Number(btn.dataset.index);
      const nextUsed =
        state.actionsUsed === clickedIndex ? clickedIndex - 1 : clickedIndex;
      await updateCombatantState(combatant, { actionsUsed: nextUsed, moveSession: null });
    } else if (action === "toggle-reaction") {
      await updateCombatantState(combatant, { reactionUsed: !state.reactionUsed });
    } else if (action === "inc-available") {
      await updateCombatantState(combatant, {
        actionsUsed: state.actionsUsed - 1,
        moveSession: null
      });
    } else if (action === "dec-available") {
      await updateCombatantState(combatant, {
        actionsUsed: state.actionsUsed + 1,
        moveSession: null
      });
    } else if (action === "inc-max") {
      await updateCombatantState(combatant, { maxActions: state.maxActions + 1 });
    } else if (action === "dec-max") {
      await updateCombatantState(combatant, {
        maxActions: Math.max(0, state.maxActions - 1)
      });
    } else if (action === "reset-turn") {
      await resetCombatantTurn(combatant);
    }
  }

  /**
   * Start dragging the HUD when grabbing the drag handle.
   * @param {PointerEvent} ev
   */
  _onPointerDown(ev) {
    if (ev.button !== 0) return;
    const handle = ev.target.closest(".pf2e-at-drag-handle");
    if (!handle) return;

    const pill = this.container.querySelector(".pf2e-at-pill");
    if (!pill) return;

    ev.preventDefault();
    const rect = pill.getBoundingClientRect();
    pill.classList.add("is-custom-pos", "is-dragging");
    pill.style.left = `${rect.left}px`;
    pill.style.top = `${rect.top}px`;

    this._dragState = {
      pill,
      offsetX: ev.clientX - rect.left,
      offsetY: ev.clientY - rect.top
    };

    const onMove = (moveEv) => {
      if (!this._dragState) return;
      const { pill: el, offsetX, offsetY } = this._dragState;
      const maxLeft = Math.max(8, window.innerWidth - el.offsetWidth - 8);
      const maxTop = Math.max(8, window.innerHeight - el.offsetHeight - 8);
      const left = clamp(moveEv.clientX - offsetX, 8, maxLeft);
      const top = clamp(moveEv.clientY - offsetY, 8, maxTop);
      el.style.left = `${Math.round(left)}px`;
      el.style.top = `${Math.round(top)}px`;
    };

    const onUp = async () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (!this._dragState) return;
      const { pill: el } = this._dragState;
      el.classList.remove("is-dragging");
      const left = parseInt(el.style.left, 10);
      const top = parseInt(el.style.top, 10);
      this._dragState = null;
      if (Number.isFinite(left) && Number.isFinite(top)) {
        await game.settings.set(MODULE_ID, SETTINGS.HUD_POSITION, { left, top });
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  /**
   * Compute a top-center Y offset that avoids overlapping #ui-top or other module bars.
   * @param {number} baseTop
   * @returns {number}
   */
  _computeAutoTopOffset(baseTop) {
    const existingPill = this.container?.querySelector(".pf2e-at-pill");
    const halfW = (existingPill?.offsetWidth || 360) / 2;
    const pillH = existingPill?.offsetHeight || 46;
    const centerX = window.innerWidth / 2;

    const candidates = document.querySelectorAll(
      "#ui-top > *, #ui-middle > *:not(#board):not(#hud), body > div:not(#interface):not(#pf2e-action-tracker-hud):not(.tooltip)"
    );

    const rects = [];
    for (const el of candidates) {
      if (el.offsetParent === null && getComputedStyle(el).position !== "fixed") continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0 || r.bottom <= 0 || r.top > 280) continue;
      if (r.width > window.innerWidth * 0.92 && r.height > window.innerHeight * 0.5) continue;
      if (r.right > centerX - halfW && r.left < centerX + halfW) {
        rects.push(r);
      }
    }

    let top = Number.isFinite(baseTop) ? baseTop : 12;
    for (let pass = 0; pass < 3; pass++) {
      let shifted = false;
      for (const r of rects) {
        if (r.bottom > top && r.top < top + pillH) {
          top = Math.ceil(r.bottom + 8);
          shifted = true;
        }
      }
      if (!shifted) break;
    }

    return clamp(top, 8, Math.max(8, window.innerHeight - pillH - 8));
  }

  /** Clear any movement range grid highlights. */
  clearMovementHighlight() {
    const gridLayer = canvas?.interface?.grid;
    if (gridLayer?.highlightLayers?.[MOVE_HIGHLIGHT_LAYER]) {
      gridLayer.clearHighlightLayer(MOVE_HIGHLIGHT_LAYER);
    }
  }

  /**
   * Track token hover state and refresh movement range highlight for the active token.
   * @param {Token} token
   * @param {boolean} hovered
   */
  setHoveredToken(token, hovered) {
    const tokenId = token?.id ?? token?.document?.id;
    if (!tokenId) return;

    if (hovered) {
      this._hoveredTokenId = tokenId;
    } else if (this._hoveredTokenId === tokenId && !token?.isDragging) {
      this._hoveredTokenId = null;
    } else {
      return;
    }

    const combat = game.combat ?? game.combats?.active;
    if (combat?.started && combat.combatant?.tokenId === tokenId) {
      const active = combat.combatant;
      this.updateMovementHighlight(combat, active, getCombatantState(active));
    } else if (!hovered) {
      this.clearMovementHighlight();
    }
  }

  /**
   * Highlight reachable grid squares when hovering the active combatant's token on their turn.
   * Updates dynamically with remaining movement distance as the token moves.
   * @param {Combat} combat
   * @param {Combatant} active
   * @param {Object} state
   */
  updateMovementHighlight(combat, active, state) {
    const gridLayer = canvas?.interface?.grid;
    if (!gridLayer || !canvas?.ready) return;

    this.clearMovementHighlight();

    if (!getSetting(SETTINGS.ENABLED) || !getSetting(SETTINGS.SHOW_MOVEMENT_HIGHLIGHT)) {
      return;
    }

    const isGM = Boolean(game.user?.isGM);
    const shouldShowForUser =
      active.isOwner && (!isGM || !active.actor?.hasPlayerOwner);
    if (!shouldShowForUser) return;

    const tokenObj = active.token?.object ?? canvas.tokens?.get(active.tokenId);
    if (!tokenObj) return;

    const isHovered =
      this._hoveredTokenId === active.tokenId ||
      Boolean(tokenObj.hover) ||
      Boolean(tokenObj.isDragging);
    if (!isHovered) return;

    const speed = getActorSpeed(active.actor, active.token);
    const remainingActions = Math.max(0, state.maxActions - state.actionsUsed);
    const totalMoved = Array.isArray(state.moveSession?.segments)
      ? state.moveSession.segments.reduce((sum, s) => sum + (Number(s.distance) || 0), 0)
      : 0;
    const remainder = totalMoved > 0 ? totalMoved % speed : 0;
    const remainingInCurrentStride =
      remainder > 0.1 ? Math.max(0, speed - remainder) : 0;

    const rangeFeet =
      remainingInCurrentStride > 0.1
        ? remainingInCurrentStride
        : remainingActions > 0
          ? speed
          : 0;
    if (rangeFeet <= 0.1) return;

    const sceneGridDist = canvas.scene?.grid?.distance || 5;
    const gridSizeX = canvas.grid?.sizeX || canvas.grid?.size || 100;
    const gridSizeY = canvas.grid?.sizeY || canvas.grid?.size || 100;
    const maxSquares = Math.min(20, Math.ceil(rangeFeet / sceneGridDist));

    if (!gridLayer.highlightLayers?.[MOVE_HIGHLIGHT_LAYER]) {
      gridLayer.addHighlightLayer(MOVE_HIGHLIGHT_LAYER);
    }

    const origin = tokenObj.center;
    for (let dx = -maxSquares; dx <= maxSquares; dx++) {
      for (let dy = -maxSquares; dy <= maxSquares; dy++) {
        if (dx === 0 && dy === 0) continue;
        const target = {
          x: origin.x + dx * gridSizeX,
          y: origin.y + dy * gridSizeY
        };
        const dist = measureGridDistance(origin, target);
        if (dist > 0 && dist <= rangeFeet + 0.01) {
          const tl =
            typeof canvas.grid.getTopLeftPoint === "function"
              ? canvas.grid.getTopLeftPoint(target)
              : { x: target.x - gridSizeX / 2, y: target.y - gridSizeY / 2 };
          gridLayer.highlightPosition(MOVE_HIGHLIGHT_LAYER, {
            x: tl.x,
            y: tl.y,
            color: 0x22c55e,
            border: 0x4ade80,
            alpha: 0.16
          });
        }
      }
    }
  }

  /**
   * Double-clicking the drag handle resets the HUD back to top-center.
   * @param {MouseEvent} ev
   */
  async _onDoubleClick(ev) {
    if (!ev.target.closest(".pf2e-at-drag-handle")) return;
    await game.settings.set(MODULE_ID, SETTINGS.HUD_POSITION, null);
    this.scheduleRender();
  }
}
