# Changelog

All notable changes to **Wow's PF2e Action Tracker** (`wow-pf2e-action-tracker`) will be documented in this file.

## [0.5.0] - 2026-12-12

### Added
- **Minimalist Floating Action HUD**:
  - Top-center floating bar outside the Combat Tracker with automatic collision avoidance below existing top UI bars.
  - Drag-and-drop repositioning per client (double-click the grip handle to reset to top-center).
  - Official PF2e system icons (`OneAction.webp` and `Reaction.webp`), right-to-left action spending, and countdown counter (`3/3` → `0/3`).
  - Token portrait scaled using the token instance's `texture.scaleX` / `scaleY` with borderless `overflow: visible`.
  - Off-turn player reaction badge and reduced opacity when viewing other combatants' turns.
- **Automatic PF2e Combat Action Tracking**:
  - Turn-start reset of actions and reaction, automatically adjusting max actions for `quickened`, `slowed`, and `stunned` conditions/effects (including live item/condition updates).
  - Auto-tracking for Strikes/attacks, combat skill actions (`action:<slug>` in PF2e roll options, including *Disarm*, *Demoralize*, *Recall Knowledge*, *Trip*, *Grapple*, etc.), feats/actions, spells, and off-turn reactions.
  - Dynamic token movement tracking based on actor speed (supporting PF2e v6–v8+ speed structures and token movement modes), ruler path distance (`moveToken`), stepping back, and `Ctrl+Z` undo.
- **Movement Range Grid Highlight**:
  - Hovering the active combatant's token during their turn highlights reachable grid squares and updates dynamically as remaining speed changes (toggleable via client setting).
- **GM Controls & Visibility Settings**:
  - GM controls on the HUD (`−` / `+` available actions, click pips/reaction, `−M` / `+M` max actions, `↺` reset turn).
  - World settings to toggle visibility for own turn only, party members, and enemies, plus support for PF2e's *Tokens Determine NPC Name Visibility* (`Unknown` / `Desconocido`).
- **Localization & Compatibility**:
  - Full Spanish (`es`) and English (`en`) translations.
  - Compatible with Foundry VTT v12 – v14 and Pathfinder 2e (`6.0.0+`).
