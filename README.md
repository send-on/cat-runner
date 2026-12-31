# Mackerel Run

A 3D endless runner for the browser. Three cats and five dogs race through an old fishing harbor at sunrise with the quay sweeper close behind them.

It is an original game: the name, harbor, props, pets, music and sounds were all made for it. No outside models, textures or recordings are used.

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
- **Monty** gets over a stumble twice as fast. One big howl clears the whole lane ahead.
- **Toka** finds treats that last a quarter longer. The long leap soars over everything.
- **MooMoo** slides further. Barrel roll goes through crates and carts, and each one spills fish.
- **Toby** changes lanes faster. Round up calls every fish ahead, and each counts twice.
- **Totcho** often shrugs off a sideways bump. Fluff twirl floats over trouble.

The chosen pet and its two neighbors load first; the others follow one at a time while the menu is up (on Performance only the next two each way). A swipe is one move; a finger that stays down can turn, or keep going a long way, for another.

## The sweeper

It follows close behind, and a second stumble within a few seconds lets it catch up. On every Long Pier it has a scene of its own (`src/game/duel.js`): it overtakes, throws brushes (orange: jump, red: slide), brakes across two lanes, and at last charges so hard that it goes over the edge. That pays 25 fish, and nothing follows for 250 m. The scene is laid out from the course's seed like everything else.

## Fish, shop and missions

Fish are kept however a run ends. They buy longer catnip and a better net (five steps each), 11 hats and 8 trails. A hat or trail belongs to every pet once bought, and each pet wears its own.

Three small missions are open at a time. Finishing all three raises the multiplier that every later run starts with, up to ×10; after that a full set pays 300 fish. Everything is saved on the device (`localStorage`, key `mr.keep`).

For a race on equal terms, set `game.fair = true` before `start()`: the run then ignores everything bought or earned. `new Run(pet, seed)` without a third argument is the same thing in the rules, and the same seed always lays the same course.

## Today's run and ghosts

**Today** on the menu is the run of the day: the same course and the same pet for everyone, with nothing bought or earned, so it is a race on equal terms. Try as often as you like; the best try counts. The day changes at midnight in California, for everybody at the same moment. The result can be shared as a few lines of text.

Friends find each other through a crew: a link with eight letters in it (`?crew=`). Whoever opens it types a nickname and is in. No accounts. A crew sees each other's runs of the day and races each other's ghosts, and can race a friend's best from another day. Your own best try runs beside you too, so there is a ghost even without friends. A ghost keeps to one side of you, fades where it would cover the lane ahead, and can be turned off in Settings.

- `src/game/daily.js` the day, its course and pet, tries and results; `src/game/ghost.js` how a run is written down (ten places a second, three bytes each) and read back; `src/cat/ghost.js` how it looks and when it gives way; `src/ui/daily.js` the screens
- `src/net/friends.js` nickname, crew and the few requests; the same file is used by the other pet games
- `server/ghosts` the server: one Cloudflare worker and one D1 database, both called `pet-ghosts`, on the free plan. A push to main that changes this folder puts it online. It keeps nicknames, crews and best runs, nothing else, and clears days that are over after a week. A run costs one request, and only when it is your best of the day
- `GAME` in `daily.js` names the way a course is laid. If `track.js` ever lays a different course for the same seed, give it a new name there and on the server
- `?look=online` checks the server from any browser

## Art styles

Switch between **Realistic** and **Hand-painted** with the brush button on the menu or in Settings, also in the middle of a run. The choice is remembered, and `?style=painted` opens the game in it.

Hand-painted has its own brushed textures, painted sky, plants and inked pets, and no film-style passes, so it also draws faster. Its files load the first time it is picked.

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

If a graphics chip refuses part of the picture, the game steps down to a simpler way of drawing by itself. `?safe=1` to `?safe=4` forces one, and **Picture check** in Settings says which is in use. `?look=menu`, `run`, `pause`, `settings`, `over`, `rank`, `shop`, `hats`, `trails`, `missions`, `daily`, `alone`, `join`, `crew`, `dayover` or `race` shows a screen without the 3D, and `?look=sizes&of=menu` shows it upright and sideways at phone size.

## Work on it

```
npm install
npm run dev
npm run build
npm test        # plays runs and searches tracks for a way through
npm run bake    # rebuilds the cats and textures (Python, see tools/)
                # the dogs: tools/cat/dogs.py
```

- `src/game` rules, track, input, sound and camera; `keep.js` what is saved, `wares.js` prices, `missions.js` missions, `places.js` the order of the harbor
- `src/cat` skeleton, gallop, fur, eyes and hats
- `src/world` harbor, props and streaming
- `src/gfx` materials, sky, effects and the picture pipeline
- `src/gfx/painted.js`, `src/cat/painted.js`, `src/world/green.js` the hand-painted style
- `tools` the sculpting, painting and texture scripts

Built with [three.js](https://threejs.org) (MIT). Type: Alfa Slab One and Figtree (SIL Open Font License).
