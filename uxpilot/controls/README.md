# UX Pilot controls integration

PhysSim uses the original UX Pilot Labs rendering engine for the Pixel Mode Switch, Pixel Slider and Pixel Ship Button. The three exports share the same engine, so the repository keeps one copy at `uxpilot/controls/effect.js`.

## Install the engine into your local checkout

The GitHub text-file integration is already on `feature/ux-pilot-integration`. The compiled engine is supplied separately because it is a large binary-like source asset.

1. Extract the provided `physim-uxpilot-engine.zip` at the repository root. It contains the already-patched original engine at `uxpilot/controls/effect.js` and the original third-party notices.
2. In GitHub Desktop, review the new `effect.js` and notices, then commit and push them to `feature/ux-pilot-integration`.
3. Run the site through your local HTTP server and test the home-page theme switch and the pendulum controls.

The engine patch is deliberately small: it adds settings for options/value/range/label and bubbles three events (`uxp-effect:mode`, `uxp-effect:slider`, `uxp-effect:ship`) from the original components. The original component drawing, animation and interaction code is preserved.

## Alternative: patch the original export yourself

If you prefer copying an unmodified `effect.js` from one of the three original UX Pilot ZIP folders, place it here and run from the repository root:

```powershell
node uxpilot/controls/patch-effect.mjs
```

The script saves an `effect.js.original` backup and applies the same bridge patch. It is safe to run again after the patch is already present.

## Settings

- `mode.json`: original Pixel Mode Switch settings, with PhysSim's cyan / green / amber palette.
- `slider.json`: original Pixel Slider settings, with the same palette.
- `ship.json`: original Pixel Ship Button settings, with the same palette.

The page keeps native controls as fallbacks if the UX Pilot engine cannot mount.
