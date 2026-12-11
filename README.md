# Medium — realistic paint simulator

Paint in the browser with watercolour, gouache, acrylic, oil, ink and pencil. Bristles, a palette knife, and the way pigment mixes and dries are all simulated, not just stamped on.

**[Open the live app](https://wzwow.github.io/paint-sim/)** — no account, nothing to install (unless you want to).

[![Medium on the desktop, with a still life in oil and watercolour](docs/screenshots/desktop.jpg)](https://wzwow.github.io/paint-sim/)

<p align="center">
  <img src="docs/screenshots/phone.jpg" width="280" alt="Medium on a phone, with the same layout as the desktop">
</p>

## Features

- **Media:** watercolour, gouache, acrylic, oil, ink, and graphite or coloured pencil
- **Bristle brushes** with presets (washes, dry brush, filbert, fan blender, liners and more), plus a **palette knife** that can lay or scrape thick paint
- **Clear water / clear medium** (the water-drop, or W): re-wet and lift dried watercolour or ink; thin and blend wet oil or acrylic, with no colour added
- **Brush opacity:** the Opacity slider sets how see-through each stroke is, like letting the paint down with medium or water. 100% paints as normal; lower values lay a thinner glaze of colour so the paper or dried paint underneath shows through, in every medium and the pencil. Size, wetness and texture stay the same, a single stroke never builds up past its opacity, and a glaze still looks like a glaze once it dries. It doesn't apply to the palette knife or clear water
- **Pen pressure and tilt**, including the Samsung S Pen — press harder, tilt to shade
- **Layers** in their own tab, each with a small live **thumbnail** of just that layer (lit like the canvas, on a checkerboard where it is see-through), with layer opacity, rename, merge and a clear-layer button, and **18 blend modes** grouped like Photoshop: Normal; Darken, Multiply, Colour burn, Linear burn; Lighten, Screen, Colour dodge, Linear dodge (add); Overlay, Soft light, Hard light; Difference, Exclusion; Hue, Saturation, Colour, Luminosity. New paintings blend on display colours like Photoshop; paintings saved before v0.51 keep their old look. Blend modes change colour only — the paint's relief and gloss stay as they are. **Merge down** keeps the picture as it looks: if the layer underneath is set below 100% opacity, that opacity is baked in and the merged layer is 100% (v0.58); both layers must be visible to merge, so a hidden layer is never lost by accident, and the last paint layer can't be deleted while only adjustment layers would be left
- **Selections** (the dashed-square Edit button, or M): rectangle, ellipse and freehand lasso; hold Shift to add and Alt to subtract (on a phone, tap the New / Add / Sub chip); select all, deselect and invert (Ctrl+A / D / Shift+I). Painting, the knife and the pencil only touch the selected area; Fill, Delete pixels and Copy to new layer (Ctrl+J) act on it, and every step can be undone
- **Move & transform** (V, or Edit › Move & transform; Ctrl+T where the browser lets the page have it): move, scale, rotate and flip the current layer, or only the selected pixels (they lift out and leave a hole, and the selection moves with them). Drag inside the box to move; corner and edge handles scale (Shift or the lock button keeps the proportions); the round handle rotates (Shift snaps to 15°); the bar under the canvas has flip left–right, flip upside down, rotate 90°, Apply (Enter) and Cancel (Esc); arrow keys nudge by 1 px (Shift: 10 px). Wet paint on the layer is dried first. The whole transform is one undo step and is replayed. Handles are finger- and S Pen-sized on a phone; two fingers still zoom and pan
- **Layer masks** (Layers tab › mask button): add a mask that reveals all, hides all, or comes from the current selection; paint on it with the mask brush (black hides, white shows again, soft edges), invert it, show it as a red overlay, switch it on/off, apply it or delete it. The layer row shows a mask thumbnail (tap it to paint the mask). Masks are saved with projects, merged correctly, undoable and replayed
- **Adjustment layers** (Layers tab › half-circle button): **Brightness / Contrast**, **Hue / Saturation** (with Colourize) and **Levels** (input black, gamma, input white, output black and white, with a histogram of the picture underneath). An adjustment layer changes the colours of everything below it, paper included, without touching the paint: move a slider any time to change it again, hide it, lower its opacity, or give it a mask so it only applies to part of the picture. Its controls appear under the layer list when it is selected; each slider release is one undo step. Adjustments change colour only, never the paint's relief or gloss. Merge down applies one to the paint layer below. They are saved with projects (files from older versions open unchanged; an older version opens a new file but shows adjustment layers as empty layers), included in exported pictures (not in per-layer PNGs) and replayed
- **Curves, Invert, Posterise and Threshold** (v0.57, also in Layers tab › half-circle button): a **Curves** adjustment layer with an editor under the layer list — tap or click the curve to add a point (up to 8), drag points (the curve stays smooth and never overshoots), double-tap a point to delete it, arrow keys nudge the selected point; the histogram of the picture below sits behind the curve, and a menu has Contrast +, Contrast −, Lighten, Darken and Invert presets. **Invert** turns everything below into a negative, **Posterise** cuts each colour channel to 2–255 levels, **Threshold** makes it black and white at a level you choose. Like the other adjustments they are re-editable, work with opacity and masks, merge down, are saved in projects, undoable and replayed
- **Canvas surfaces:** cold-press, hot-press and rough paper, linen or cotton canvas, and a smooth panel
- **Lighting and relief**, so thick oil catches the light; plus a greyscale value check and a flat view that hides lighting
- **Colour tools:** pigments, a wheel or square picker, HSB/RGB numbers, warmer/cooler/lighter/darker (mixed as paint), pins, recent colours, and an eyedropper
- **View controls:** fit, 100%, zoom, rotate, and a left–right or upside-down **flip** to check the drawing (the painting itself is not flipped)
- **Replay and time-lapse video:** turn on **Record strokes** (Settings › Replay & recording, or the Share sheet; off by default, a small red dot shows while it records) and the replay button (or Y) paints the picture again from a blank canvas, stroke by stroke — play, pause, scrub, 1× to 64× or fit to 30 seconds — without touching your painting. **Video** saves a 15, 30 or 60 second time-lapse (MP4 where the browser can encode H.264, otherwise WebM) to download or share. On a phone, Replay is in the Share sheet. Replay always starts from blank paper, so recording begins on a blank canvas: switching it on after you've painted starts it with your next new canvas. Paintings that already have a recording still replay with recording off, and **Clear recording** removes one.
- **Share a PNG** with an editable copy of the project inside — open it again in Medium and keep painting
- **Save and open** `.mpaint` project files; export PNG, JPEG or WebP, with or without the paper, at 1× or 2×
- **Install as an app** (PWA) and keep working **offline**; work is **autosaved** on your device
- A reference image can sit beside the canvas, or be traced over it, without being painted or exported

<img src="docs/screenshots/watercolour.jpg" alt="Close-up of a watercolour wash drying on paper, with a darker, feathery edge">

<img src="docs/screenshots/impasto.jpg" alt="Close-up of oil impasto, with bristle ridges catching the light">

<img src="docs/screenshots/knife.jpg" alt="Close-up of palette-knife marks on a watercolour ground">

<img src="docs/screenshots/blend-modes.jpg" alt="The same painted base with a top layer of grey, white, magenta, cyan and black strokes in each of the 18 blend modes">

<img src="docs/screenshots/layers.jpg" alt="The Layers tab with a live thumbnail for each layer, on the desktop">

<img src="docs/screenshots/selections.jpg" alt="An ellipse and a rectangle selected together with marching ants and the Edit bar; a red oil stroke dragged across the whole canvas only paints inside the selection">

<img src="docs/screenshots/transform.jpg" alt="Move &amp; transform: a selected oil-paint sun being scaled and rotated with the transform box, its handles and the transform bar">
<img src="docs/screenshots/masks.jpg" alt="Layer masks: part of an oil-paint sunset layer hidden with the mask brush, with the mask controls in the Layers tab">

<img src="docs/screenshots/adjustments.jpg" alt="Adjustment layers: a Hue/Saturation adjustment with a mask turns the right half of an orange oil-paint sunset blue, with its sliders under the layer list">

<img src="docs/screenshots/curves.jpg" alt="Curves: an S-shaped curve with five points over the histogram adds contrast to an oil-paint sunset; the curve editor sits under the layer list">

<img src="docs/screenshots/merge.jpg" alt="Merge down (v0.58): top, a green oil layer over a watercolour sky layer set to 50% opacity; bottom, after Merge down the single merged layer is 100% and the picture looks the same">

<img src="docs/screenshots/replay.jpg" alt="Replay: the painting is painted again stroke by stroke, with play, scrub, speed and Video controls">

<img src="docs/screenshots/opacity.jpg" alt="Brush opacity: strokes at 100%, 60% and 30% in watercolour, ink, gouache, acrylic, oil and pencil over a dark band of dried paint">

## How to use

On a computer, use a mouse or a pressure-sensitive pen. Pick a medium and a brush preset, choose a colour, and paint. Size, Flow and brush Opacity sit under the tools on the left (Opacity is also in Settings › Paint; a layer's opacity is in the Layers tab); colours are on the right; canvas controls (fit, zoom, rotate, flip, lighting, clear layer) run along the bottom.

On a phone or tablet the layout is the same, so nothing is hidden in a different place. A keyboard is optional. The S Pen side button can open a quick colour ring (this has not been widely tested on a real device yet).

Open **Layers** from the stacked-squares button, or press L. Open **Settings** from the sliders button. Help and every shortcut is under **?** or F1. Watch the painting being made again with the replay button (on a phone: **Share → Replay**).

## Keyboard shortcuts

On a Mac, use ⌘ wherever this table says Ctrl. `[` and `]` are the square-bracket keys.

| Shortcut | What it does |
| --- | --- |
| B | Brush |
| P | Brush presets |
| K | Palette knife |
| G | Pencil (graphite or coloured) |
| W | Clear water / clear medium on or off |
| Ctrl+Z | Undo |
| Ctrl+Shift+Z or Ctrl+Y | Redo |
| Ctrl+Shift+E | Export image… |
| Ctrl+Shift+S | Share painting… (a picture with an editable copy inside) |
| Ctrl+S | Save project file (`.mpaint`) |
| Ctrl+O | Open project file |
| ? or F1 | Open or close help |
| L | Open or close the Layers tab |
| F2 | Rename the current layer |
| ↑ / ↓ | Select the layer above or below, when the layer list has focus |
| Hold Space and drag, or middle-button drag | Move the canvas |
| Mouse wheel | Zoom in or out at the pointer |
| Ctrl++ / Ctrl+− | Zoom in or out at the centre |
| Ctrl+0 | Fit the canvas to the screen and straighten it |
| Ctrl+1 | Zoom to 100% |
| H | Mirror the view left–right (the painting is not changed) |
| Shift+H | Flip the view upside down (the painting is not changed) |
| R / Shift+R | Rotate the view 15° right or left |
| Hold Shift and paint | Keep painting with what is left on the brush (dry-brush) |
| I, or hold Alt and click | Pick a colour from the painting |
| T | Show or hide the reference image traced over the canvas |
| Shift+T | Move, resize or turn the trace |
| [ / ] | Brush, knife or pencil size smaller / bigger (Shift for bigger steps) |
| Shift+Delete or Shift+Backspace | Clear the current layer (asks first; you can undo it) |
| Y | Replay the painting and make a time-lapse video (Space plays or pauses, Esc closes) |
| Esc | Close the colour picker, the Medium menu, help or a dialog |

The view bar also has **Shift+L** for light and relief, **Shift+V** for a greyscale value check, and **Shift+F** for a flat view with lighting hidden.

## Browser

Medium needs a recent browser with **WebGL2** — Chrome, Edge, Firefox or Safari are all fine. You can install it from the browser as a standalone app and use it offline.

How it looks and how smoothly it runs depends on your device and browser. There is no account to create.

## Privacy

The app runs entirely in your browser. Paintings are not uploaded anywhere. Autosave, project files and exported pictures stay on your device. Sharing writes a file that you choose to send or save.

## How it works

Medium is a GPU paint simulation in WebGL2. Pigments are mixed in a Kubelka-Munk-style model, the way real paint absorbs and scatters light, rather than only blending screen colours.

In watercolour and ink, water spreads and evaporates, and pigment settles as a wash dries, so the edge can darken. Oil can sit in ridges that catch a movable light. It is a simulation in the browser, not a photograph of real paint, and the result varies from device to device.

## About this project

Medium is an ongoing personal project, published as a public demo at [wzwow.github.io/paint-sim](https://wzwow.github.io/paint-sim/).
