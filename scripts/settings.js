export const MODULE_ID = "wow-pf2e-action-tracker";
export const FLAG_KEY = "actionState";

export const SETTINGS = {
  ENABLED: "enabled",
  SHOW_ONLY_OWN_TURN: "showOnlyOwnTurn",
  SHOW_PARTY_ACTIONS: "showPartyActions",
  SHOW_ENEMY_ACTIONS: "showEnemyActions",
  AUTO_TRACK_STRIKES: "autoTrackStrikes",
  AUTO_TRACK_SKILLS: "autoTrackSkills",
  AUTO_TRACK_ITEMS: "autoTrackItems",
  AUTO_TRACK_MOVEMENT: "autoTrackMovement",
  SHOW_MOVEMENT_HIGHLIGHT: "showMovementHighlight",
  HUD_POSITION: "hudPosition"
};

/**
 * Register module settings in Foundry VTT.
 * @param {Function} onSettingChange Callback invoked when a visual setting changes.
 */
export function registerSettings(onSettingChange) {
  game.settings.register(MODULE_ID, SETTINGS.ENABLED, {
    name: "PF2E_AT.Settings.Enabled.Name",
    hint: "PF2E_AT.Settings.Enabled.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => onSettingChange?.()
  });

  game.settings.register(MODULE_ID, SETTINGS.SHOW_ONLY_OWN_TURN, {
    name: "PF2E_AT.Settings.ShowOnlyOwnTurn.Name",
    hint: "PF2E_AT.Settings.ShowOnlyOwnTurn.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: () => onSettingChange?.()
  });

  game.settings.register(MODULE_ID, SETTINGS.SHOW_PARTY_ACTIONS, {
    name: "PF2E_AT.Settings.ShowPartyActions.Name",
    hint: "PF2E_AT.Settings.ShowPartyActions.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => onSettingChange?.()
  });

  game.settings.register(MODULE_ID, SETTINGS.SHOW_ENEMY_ACTIONS, {
    name: "PF2E_AT.Settings.ShowEnemyActions.Name",
    hint: "PF2E_AT.Settings.ShowEnemyActions.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => onSettingChange?.()
  });

  game.settings.register(MODULE_ID, SETTINGS.AUTO_TRACK_STRIKES, {
    name: "PF2E_AT.Settings.AutoTrackStrikes.Name",
    hint: "PF2E_AT.Settings.AutoTrackStrikes.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.AUTO_TRACK_SKILLS, {
    name: "PF2E_AT.Settings.AutoTrackSkills.Name",
    hint: "PF2E_AT.Settings.AutoTrackSkills.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.AUTO_TRACK_ITEMS, {
    name: "PF2E_AT.Settings.AutoTrackItems.Name",
    hint: "PF2E_AT.Settings.AutoTrackItems.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.AUTO_TRACK_MOVEMENT, {
    name: "PF2E_AT.Settings.AutoTrackMovement.Name",
    hint: "PF2E_AT.Settings.AutoTrackMovement.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: true
  });

  game.settings.register(MODULE_ID, SETTINGS.SHOW_MOVEMENT_HIGHLIGHT, {
    name: "PF2E_AT.Settings.ShowMovementHighlight.Name",
    hint: "PF2E_AT.Settings.ShowMovementHighlight.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
    onChange: () => onSettingChange?.()
  });

  game.settings.register(MODULE_ID, SETTINGS.HUD_POSITION, {
    scope: "client",
    config: false,
    type: Object,
    default: null
  });
}

/**
 * Helper to read a module setting.
 * @param {string} key
 * @returns {*}
 */
export function getSetting(key) {
  return game.settings.get(MODULE_ID, key);
}
