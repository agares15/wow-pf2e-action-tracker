# Wow's PF2e Action Tracker (`wow-pf2e-action-tracker`)

[![Support me on Ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/workshopofwonders)

A module for **Foundry VTT (v12 – v14)** and **Pathfinder 2e** that automatically tracks **actions** and **reactions** for characters and enemies during combat, featuring a minimalist floating HUD and full GM control.

## Installation

In Foundry's Add-on Modules tab, click **Install Module** and paste this manifest URL:

```
https://github.com/agares15/wow-pf2e-action-tracker/releases/download/latest/module.json
```

## Features

- **Independent, movable floating HUD**:
  - Automatically positions itself at the top-center of the screen, shifting below any other bar or module if there is overlap.
  - Can be manually dragged anywhere on the screen (position saved per user).
  - During other characters' or enemies' turns, players see actions at reduced opacity and keep an indicator for their own available reaction.
  - Respects the PF2e metagame setting **Tokens Determine NPC Name Visibility** (displaying `Unknown` / `Desconocido` when the name has not been revealed).
- **Automatic tracking based on PF2e rules**:
  - **Turn start**: Resets the active combatant's actions and reaction, automatically adjusting maximum actions based on active conditions and effects (*Quickened*, *Slowed*, *Stunned*).
  - **Strikes**, **combat skill actions** (*Disarm*, *Demoralize*, *Recall Knowledge*, *Trip*, *Grapple*, *Feint*, *Seek*, *Battle Medicine*, etc.), **feats/actions**, and **spells** (1, 2, or 3 actions).
  - **Reactions**: Detects reactions even off-turn (*Aid*, *Arrest a Fall*, *Grab an Edge*, reaction spells, and reaction abilities).
  - **Dynamic movement**: Calculates actions based on the character/token's speed and ruler/path distance (`moveToken` / `updateToken`), refunding actions when stepping back or using `Ctrl+Z`, and locking in the movement actions once another action is taken.
- **Movement range highlight**:
  - Hovering over the token on its turn highlights reachable grid squares and updates dynamically as the token moves (can be disabled in module settings).
- **Full GM control**:
  - `−` / `+` buttons to remove or add available actions, direct click on each action or reaction icon, `−M` / `+M` to adjust max actions, and `↺` to reset the turn.
- **Languages**: English (`en`) and Spanish (`es`).

## Configuration Options

Under *Configure Settings → Wow's PF2e Action Tracker*:
- **Enable Action Tracker**: Enables/disables the module in the world.
- **Players: Show HUD Only on Own Turn**: Hides the HUD outside the player's own turn.
- **Players: Show Party Members' Actions**: Allows players to see the action bar during other party members' turns.
- **Players: Show Enemies' Actions**: Allows players to see the action bar during enemies' turns.
- **Auto-Track Strikes & Attacks**, **Combat Skill Actions**, **Actions, Feats & Spells**, and **Token Movement**.
- **Highlight Movement Range** (per client): Enables or disables the grid highlight when hovering over the token.
