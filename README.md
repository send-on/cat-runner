# Mackerel Run

A 3D endless runner for the browser. Bowser, Reggie and Freya race through an old fishing harbor at sunrise with the quay sweeper close behind them.

It is an original game: the name, harbor, props, cats, music and sounds were all made for it. No outside models, textures or recordings are used.

## Play

| | Keyboard | Touch |
|---|---|---|
| Change lane | ← → or A D | Swipe left or right |
| Jump | ↑, W or Space | Swipe up |
| Slide | ↓ or S | Swipe down |
| Special move | E, F or Shift | Double tap, or the paw button |
| Pause | Esc or P | Pause button |

- **Bowser** fills his special move a third faster. Zoomies smashes through everything.
- **Reggie** starts every run with a life ring. Belly flop clears the way ahead.
- **Freya** can jump again in mid-air. Hunter's eye slows the world down.

## Art styles

Switch between **Realistic** and **Hand-painted** with the brush button on the menu or in Settings, also in the middle of a run. The choice is remembered, and `?style=painted` opens the game in it.

Hand-painted has its own brushed textures, painted sky, plants and inked cats, and no film-style passes, so it also draws faster. Its files load the first time it is picked.

## Graphics levels

`GraphicsSettings` in `src/gfx/settings.js` holds every switch. Pick a level in Settings or with `?q=ultra`, `?q=high` or `?q=performance`. None of them changes how the game plays.

| | Ultra | High | Performance |
|---|---|---|---|
| Sun shadows | 2 ranges, 3072 | 2 ranges, 2048 | 1 range, 1280 |
| Light shafts | ray-marched, half size | ray-marched, a third | soft cones |
| Contact shade | GTAO, 14 steps | GTAO, 8 steps | baked, plus a soft patch |
| Reflections | screen-space, 40 steps | screen-space, 24 steps | sky light only |
| Depth of field | 24 samples | 14 samples | off |
| Fur layers, running | 26 | 18 | 11 |

Auto starts phones on Performance and most computers on High. If frames run slow it first softens the picture, then drops the costly passes.

If a graphics chip refuses part of the picture, the game steps down to a simpler way of drawing by itself. `?safe=1` to `?safe=4` forces one, and **Picture check** in Settings says which is in use. `?look=menu`, `run`, `pause`, `settings` or `over` shows a screen without the 3D.

## Work on it

```
npm install
npm run dev
npm run build
npm test        # plays runs and searches tracks for a way through
npm run bake    # rebuilds the cats and textures (Python, see tools/)
```

- `src/game` rules, track, input, sound and camera
- `src/cat` skeleton, gallop, fur and eyes
- `src/world` harbor, props and streaming
- `src/gfx` materials, sky, effects and the picture pipeline
- `src/gfx/painted.js`, `src/cat/painted.js`, `src/world/green.js` the hand-painted style
- `tools` the sculpting, painting and texture scripts

Built with [three.js](https://threejs.org) (MIT). Type: Alfa Slab One and Figtree (SIL Open Font License).
