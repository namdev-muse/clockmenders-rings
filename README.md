# The Clockmender's Rings

A 3D clock-tower ring-alignment puzzle. Three stone tiers, geared
tooth to tooth, each carrying one brass bell. Turn a tier one notch
and its neighbours gear back the other way — bring every bell under
the pointer arch before your turns run out, and the tower rings
true at dusk.

**Play:** https://namdev-muse.github.io/clockmenders-rings/

![The Clockmender's Rings — menu over the dusk plaza](docs/screenshots/menu-1280x720.png)

![Turning the geared tiers](docs/screenshots/gameplay-1280x720.png)

## How to play

- **Turn a tier:** click a stone tier (or press `1` / `2` / `3`,
  bottom-to-top) to turn it one notch (60°) clockwise.
  A/S/D — or Shift-click — turns a tier counter-clockwise.
- **The gearing bites:** each neighbouring tier gears one notch the
  opposite way. The middle tier disturbs both neighbours; the end
  tiers disturb only the middle.
- **Ring true:** line all three brass bells under the pointer arch
  within the turn budget. Rank **S** at par, **A** near it, **B** by
  a whisker. Pars are certified by an exact BFS solver, never by
  formula.
- **Counterweights:** spare budget turns bank as counterweights the
  first time a tower rings true. The guild's ledger keeps sealed
  pages on spending them — later towers open them.
- **Cheap failure:** `⌫` winds the tower back free, `U` undoes one
  turn, `P` pauses, `M` mutes. Running out of turns costs nothing
  but pride.

There is no oracle: the pointer and the bells are shown, never the
turn sequence. Hovering a tier shows only which way it would turn.

## The towers (v0.3.0)

Twelve towers across three districts, sawtooth pars
4 / 6 / 5 / 5 / 6 / 6 / 5 / 6 / 5 / 6 / 5 / 6. Every tower's bells
start on distinct notches spread around the stone, never clustered
on one face. Each district relights the plaza and swaps its
dressing — hover a tower card in the menu and the plaza answers.

**The Old Town** — slate dusk, barrels and crates:

1. **The Market Tower** — learn the gearing.
2. **The Verdigris Tower** — the middle bell starts true; keep it.
3. **The Dusk Tower** — fewer turns, but no bell starts home.
4. **The Coppersmith Tower** — the bottom bell faces clean away;
   end tiers disturb only the middle.
5. **The Guildhall Tower** — every bell near home, yet par is
   six. Count net turns, not distance.
6. **The Watch Tower** — the middle rings true, the top faces
   away; whoever steals the middle must give it back.

**The Verdigris Quarter** — copper-green gloaming, market stalls
under striped awnings, a fountain:

7. **The Fountain Tower** — the middle bell faces clean away; set
   it with its neighbours.
8. **The Copperdome Tower** — middle true, top away, bottom two
   out. Spend the middle last.
9. **The Raincourt Tower** — the bottom already rings true; only
   the middle can steal it.

**The Lantern Steps** — deep night, paper-lantern strings and
stone step lanterns:

10. **The Lamplighter Tower** — bottom away, middle true, top one
    notch back.
11. **The Ninety Steps Tower** — the bells stair down the tower,
    none of them home.
12. **The Mender's Tower** — every bell crowds the pointer's
    shoulder, yet none stands under it.

The sealed depth systems (counterweight decoupling, chime
schedules, worn teeth) arrive in later milestones.

![The Verdigris Quarter](docs/screenshots/tower7-1280x720.png)

![The Lantern Steps](docs/screenshots/tower10-1280x720.png)

## Tech

- Three.js 0.160.0 via pinned CDN import map, no build step —
  static files on GitHub Pages.
- Pure deterministic sim in `physics.js` (no DOM, no Three.js, no
  `Math.random`): geared coupling, budget, rank, undo, exact BFS
  solver, and the depth systems defined + unit-tested before they
  are bound in play.
- Procedural canvas textures (stone courses, cobbles, verdigris
  shingles, wood), ACES tone mapping, shadows, WebAudio synth
  (gear ratchets, bell partials) — no asset files.
- Progress, ranks, counterweights and settings in `localStorage`.
- Deep links for playtests: `?level=N&unlock=1`.

## Tests

```sh
node tests/smoke.js        # pure-sim unit tests
node tests/bot.js          # random / one-strategy bot gates
node tests/render-check.js # headless browser playthrough + size sweep
node tests/tail-check.js   # version strings, files, no filler text
node tests/screenshots.js  # refresh docs/screenshots
python3 -m http.server 8976  # serve locally
```

## License

MIT — see [LICENSE](LICENSE).
