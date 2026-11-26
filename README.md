# EMBERSHIFT

Live demo: **https://kekcek1.github.io/embershift/**  
Repository: **https://github.com/Kekcek1/embershift**

An original browser survival-roguelite vertical slice. Keep a city under the roots alive by running three underground sectors, routing a shared heat circuit, saving residents, recovering blueprints, and repairing relays.

No build step. No external assets. The game runs from `file://` or any static server.

## Play

```powershell
# Option A: direct file
start index.html

# Option B: local preview
node scripts/serve.cjs
# http://127.0.0.1:4173/
```

## Controls

| Input | Action |
|---|---|
| `WASD` / arrows | Move |
| `E` / `Space` | Act (hold for repairs, rescues, sealing) |
| `Q` | Switch the heat relay |
| `P` / `Esc` | Pause |
| Touch | Left virtual stick, right action button, relay and pause in the HUD |

## Loop

1. New run from the atlas: choose one of three sectors.
2. Three authored encounter modules per sector: clear a cave-in, thaw a flooded valve, seal spore vents, lead residents out, or salvage crates.
3. Each room is top-down at 384x216 internal resolution. The exit opens when the room objective is complete.
4. Between rooms choose one contract: **Shelter** (recover) or **Salvage** (tools and a blueprint, more risk).
5. Three rooms completed -> evacuation result. Death by injuries, oxygen loss, or collapse also resolves the run.
6. Survivors, blueprints and relays persist. Thresholds unlock the Menders team, the pry bar, and sector survey.

### Heat Circuit

The relay routes heat to the current district or carries it into the next one:

- Heated: interactions are much faster, but spores wake and fuel burns.
- Cold: interactions are slower and oxygen drains faster, but spores stay dormant and fuel is preserved.
- Switching costs 4 heat (2 during an Ember week).

The flooded shaft valve can be thawed with heat or forced for 2 tools. This is the central in-run tradeoff.

## Determinism and saves

- Seed: unsigned 32-bit. Same seed, stage and `RULES_VERSION` reproduce the same room.
- Authored modules are assembled under explicit constraints. The generator validates connectivity, entrances/exits, object overlap, hazard budgets, and required reachability.
- Save key: `embershift.save.v1` in `localStorage`.
- A checkpoint stores the seed, stage, inventory, HP, heat state, runtime object states and the current tile grid. Reload -> **Continue** restores the same room.
- Corrupt saves are archived to `embershift.save.v1.broken`; the game starts fresh and unrelated keys are untouched.

## Tests

```powershell
node tests/core.test.cjs
node scripts/input-test.mjs .
node scripts/playthrough-test.mjs .
```

- `core.test.cjs`: 1000 generated rooms across 5 modules, determinism, two-seed variation, connectivity, budgets, checkpoint round-trip, victory/loss economy, unlocks.
- `input-test.mjs`: headless Chrome, real keyboard movement, interaction, reload/Continue, real risk-collapse loss, corrupt-save recovery, menu clicks, touch stick and action button.
- `playthrough-test.mjs`: automated browser run through all three rooms, contracts, and evacuation.

Headless gate (OpenCode web-gate helper):

```powershell
node page-check.mjs "file:///path/to/index.html?selftest=1&screen=game" --wait 30000 --fps
```

The page exposes `window.__embershift` for local automation. `?selftest=1` runs generator, i18n, checkpoint and save checks in-page and sets the document title to `SELFTEST OK`.

## Structure

```text
index.html          page shell, integer scaling, accessibility live region
src/font.js         5x7 bitmap font, Latin + Cyrillic
src/i18n.js         RU/EN strings
src/core.js         seeded generation, validation, heat/economy, saves (no DOM)
src/game.js         canvas renderer, input, screens, audio, persistence
tests/              Node generator and economy tests
scripts/            preview server, input/playthrough tests, screenshots
```

## Current limits

- Yandex Games SDK, ads and publication are not integrated. This is an honest local prototype; it does not claim to be published or monetized.
- Audio is procedural and intentionally minimal.
- Mobile menus use a compact 2x type layout inside the fixed 384x216 canvas; the game is playable in portrait but the canvas is not enlarged beyond integer scaling.
- No backend, accounts, multiplayer, loot boxes, or third-party ad network.
- The vertical slice stops here for the user's playtest; biomes, factions, SDK and content packs are intentionally out of scope.

## License

MIT. See `LICENSE`.
