# Medium 1.0 — release notes

Medium is a realistic paint simulator that runs in the browser: https://wzwow.github.io/paint-sim/

## What's in 1.0
- Six media: watercolour, gouache, acrylic, oil, ink, and graphite/coloured pencil. Pigment mixes, soaks in and dries; watercolour feathers into damp paper and darkens at drying edges; thick oil keeps bristle ridges that catch the light.
- Bristle brushes with presets (plus your own), a palette knife with pressure, angle and speed, and a clear water / clear medium brush for lifting and blending.
- Pen pressure and tilt (including the Samsung S Pen), brush opacity, size and flow.
- Canvas surfaces: cold-press, hot-press and rough paper, linen or cotton canvas, smooth panel; adjustable light and relief, greyscale and flat views.
- Colour tools: pigments, wheel/square picker, HSB/RGB entry, warmer/cooler/lighter/darker mixed as paint, pins, recent colours, eyedropper, quick colour ring.
- Layers with live thumbnails, opacity, 18 blend modes, merge, masks, and adjustment layers (Brightness/Contrast, Hue/Saturation, Levels, Curves, Invert, Posterise, Threshold).
- Selections (rectangle, ellipse, lasso) and move/scale/rotate/flip.
- View controls: fit, zoom, rotate, mirror flip; reference image beside or traced over the canvas.
- Replay of your strokes and time-lapse video (MP4 or WebM).
- Save/open .mpaint projects, autosave, share a PNG with an editable copy inside, export PNG/JPEG/WebP at 1x or 2x.
- Installable as an app and works offline. Same layout on desktop and phone.

## Fixed since the release candidate (v0.58–v0.60)
- Merge down keeps the picture as it looks; hidden layers can't be merged away; the last paint layer can't be deleted.
- No more coloured speckles from strokes running past the canvas edge with watery paint.
- The replay bar always settles correctly after scrubbing.

## Known limitations
- Tested automatically with software rendering only; speed on real GPUs, phones and tablets hasn't been measured.
- S Pen side-button colour ring and tilt need more real-device testing.
- Very large canvases can be slow on phones, especially watercolour.
