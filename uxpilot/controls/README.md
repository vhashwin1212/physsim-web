# UX Pilot controls integration

This folder contains PhysSim settings and a minimal bridge patch for the original UX Pilot Labs effect engine.

## One-time local setup

1. Extract the supplied `uxpilot-components.zip`.
2. Copy the original `effect.js` from any one of the three component folders into this folder as `effect.js`. The three exports contain the same engine; use one copy only.
3. Copy the matching `THIRD-PARTY-NOTICES.txt` into this folder as well.
4. From the repository root, run:

```powershell
node uxpilot/controls/patch-effect.mjs
```

The script makes a backup named `effect.js.original` and adds only the small settings/event bridge needed by PhysSim. It does not recreate or restyle the UX Pilot components.

Then refresh the site through your local HTTP server. The controls fall back to the existing native controls if the engine fails to load.

## Component settings

- `mode.json`: original Pixel Mode Switch, adapted to PhysSim's cyan / green / amber palette.
- `slider.json`: original Pixel Slider, adapted to the same palette.
- `ship.json`: original Pixel Ship Button, adapted to the same palette.

All three use the shared `effect.js`; their original rendering code remains intact apart from the bridge patch.
