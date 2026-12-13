# Wow's PF2e Action Tracker (`wow-pf2e-action-tracker`)

Módulo para **Foundry VTT (v12 – v14)** y el sistema **Pathfinder 2e** que rastrea automáticamente las **3 acciones** y **1 reacción** de personajes y enemigos durante el combate, con un HUD flotante minimalista y control total del GM.

## Características

- **HUD flotante independiente y movible**:
  - Se posiciona automáticamente en el centro superior de la pantalla, desplazándose debajo de cualquier otra barra o módulo si hay solapamiento.
  - Se puede arrastrar manualmente a cualquier parte de la pantalla (posición guardada por usuario; doble clic en el agarre para volver al centro superior).
  - Utiliza los iconos oficiales del sistema PF2e (`OneAction.webp` y `Reaction.webp`), mostrando acciones disponibles vs. gastadas (de derecha a izquierda) y contador regresivo (`3/3` → `0/3`).
  - Muestra el icono del token escalado según su propiedad `scale` en la escena.
  - En el turno de otros personajes/enemigos, los jugadores ven las acciones con menor opacidad y conservan un indicador de su propia reacción disponible.
  - Respeta la regla de metajuego de PF2e **Tokens Determine NPC Name Visibility** (mostrando `Desconocido` / `Unknown` cuando el nombre no ha sido revelado).
- **Trackeo automático según reglas de PF2e**:
  - **Inicio de turno**: Reinicia acciones y reacción del combatiente activo, ajustando el máximo automáticamente según condiciones y efectos activos (*Quickened / Acelerado*, *Slowed / Lentificado*, *Stunned / Aturdido*).
  - **Ataques (*Strikes*)**, **acciones de habilidad en combate** (*Disarm*, *Demoralize*, *Recall Knowledge*, *Trip*, *Grapple*, *Feint*, *Seek*, *Battle Medicine*, etc.), **dotes/acciones** y **conjuros** (1, 2 o 3 acciones).
  - **Reacciones**: Detecta reacciones incluso fuera de tu turno (*Aid*, *Arrest a Fall*, *Grab an Edge*, conjuros y habilidades de reacción).
  - **Movimiento dinámico**: Calcula acciones según la velocidad del personaje/token y la distancia de la ruta/regla (`moveToken` / `updateToken`), devolviendo acciones al retroceder o usar `Ctrl+Z`, y cerrando la ventana dinámica al realizar otra acción diferente.
- **Resaltado de casillas de movimiento**:
  - Al pasar el cursor (*hover*) sobre el token en su turno, resalta las casillas alcanzables y se actualiza dinámicamente conforme se mueve (desactivable en la configuración del módulo).
- **Control total del GM**:
  - Botones `−` / `+` para quitar o agregar acciones disponibles, clic directo en cada icono de acción o reacción, `−M` / `+M` para ajustar el máximo de acciones y `↺` para reiniciar el turno.
- **Idiomas**: Español (`es`) e Inglés (`en`).

## Opciones de configuración

En *Configure Settings → Wow's PF2e Action Tracker*:
- **Activar Action Tracker**: Activa/desactiva el módulo en el mundo.
- **Jugadores: Mostrar HUD Solo en su Turno**: Oculta el HUD fuera del turno propio del jugador.
- **Jugadores: Mostrar Acciones del Grupo (Party)**: Permite ver la barra durante los turnos de otros miembros del grupo.
- **Jugadores: Mostrar Acciones de Enemigos**: Permite ver la barra durante los turnos de enemigos.
- **Auto-trackear Ataques (Strikes)**, **Acciones de Habilidad**, **Acciones/Dotes/Conjuros** y **Movimiento del Token**.
- **Resaltar Casillas de Movimiento** (por cliente): Activa o desactiva el highlight en el mapa al hacer hover sobre el token.

## Instalación

1. Copia o enlaza la carpeta `wow-pf2e-action-tracker` dentro de `Data/modules/` en tu instalación de Foundry VTT.
2. Activa **Wow's PF2e Action Tracker** en *Manage Modules* dentro de tu mundo de Pathfinder 2e.
