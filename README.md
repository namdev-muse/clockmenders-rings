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
- **Counterweights (Tower IV):** spare budget turns bank as
  counterweights the first time a tower rings true. Spend 3 —
  press `Q` or the ledger chip — to free one turn from the
  gearing: its neighbours hold still. Once per tower; undo and
  restart refund the spend, and banking is net of what you spent.
- **Chime schedule (Tower VII):** on marked towers, every Nth
  turn the top tier slips one extra notch clockwise, after your
  turn. The ledger counts it down; the top tick flares before it
  bites. Frequencies escalate: every 5th, 4th, then 3rd turn.
- **Worn tooth (Tower X):** one named tier cannot turn
  counter-clockwise — its chipped tooth is marked in rust on the
  gear ring. Send it the long way round, or free a turn.
- **Cheap failure:** `⌫` winds the tower back free, `U` undoes one
  turn, `P` pauses, `M` mutes. Running out of turns costs nothing
  but pride.

There is no oracle: the pointer and the bells are shown, never the
turn sequence. Hovering a tier shows only which way it would turn.

## The towers (v1.0.0)

Twelve towers across three districts, bound pars
4 / 6 / 5 / 5 / 6 / 6 / 5 / 6 / 7 / 6 / 6 / 8 — certified by the
exact solver under each tower's bound rules. Every tower's bells
start on distinct notches spread around the stone, never clustered
on one face. Each district relights the plaza and swaps its
dressing — hover a tower card in the menu and the plaza answers.
The ledger unseals one depth system at a time: counterweights in
the Old Town, the chime in the Verdigris Quarter, worn teeth on
the Lantern Steps.

**The Old Town** — slate dusk, barrels and crates:

1. **The Market Tower** — learn the gearing.
2. **The Verdigris Tower** — the middle bell starts true; keep it.
3. **The Dusk Tower** — fewer turns, but no bell starts home.
4. **The Coppersmith Tower** — the counterweight page opens:
   spend 3 to free one turn from the gearing.
5. **The Guildhall Tower** — every bell near home, yet par is
   six. A freed turn cuts deep — at a price.
6. **The Watch Tower** — the middle rings true, the top faces
   away; free the turn that would steal the middle.

**The Verdigris Quarter** — copper-green gloaming, market stalls
under striped awnings, a fountain:

7. **The Fountain Tower** — the chime arrives: every 5th turn
   the top tier slips one notch clockwise.
8. **The Copperdome Tower** — middle true under its copper dome,
   and the chime quickens to every 4th turn.
9. **The Raincourt Tower** — no bell home, chime every 3rd turn.
   Slow lines are punished twice.

**The Lantern Steps** — deep night, paper-lantern strings and
stone step lanterns:

10. **The Lamplighter Tower** — a worn tooth: the middle tier
    turns clockwise only.
11. **The Ninety Steps Tower** — the bottom tooth is worn and
    the chime slips the top every 4th turn.
12. **The Mender's Tower** — the top tier will not turn back, and
    the chime slips it besides. Every page of the ledger, at once.

![The Verdigris Quarter](docs/screenshots/tower7-1280x720.png)

![The Lantern Steps](docs/screenshots/tower10-1280x720.png)

## Tech

- Three.js 0.160.0 via pinned CDN import map, no build step —
  static files on GitHub Pages.
- Pure deterministic sim in `physics.js` (no DOM, no Three.js, no
  `Math.random`): geared coupling, budget, rank, undo, exact BFS
  solver, and the bound depth systems — counterweight decoupling,
  chime schedules, worn teeth — with binding proven in tests
  (ignoring a system fails; a purchase cuts par).
- Procedural canvas textures (stone courses, cobbles, verdigris
  shingles, wood, timber-framed plaster, bell-window glow), ACES
  tone mapping, shadows, sunset rim + lantern points, drifting
  clouds, chimney smoke and plaza motes, WebAudio synth (gear
  ratchets, bell partials) — no asset files.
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
