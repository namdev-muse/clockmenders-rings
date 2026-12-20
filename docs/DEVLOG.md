# The Clockmender's Rings — devlog

## v1.0.0 — M6 release (2026-12-20)

Release-only bump from the playtested v0.5.0 build: version strings,
README and this entry. No gameplay, feel or UI code changes. Twelve
towers across three districts, counterweight decoupling, chime
schedules and worn teeth bound, PEAK visual scorecard 2.7 average
with no category below 2, final live playthrough on Tower XII.

## v0.5.0 — M5 PEAK presentation pass (2026-12-20)

- **The town got authored.** Timber-framed plaster houses with
  gabled roofs, ridge beams, dormers, shuttered mullioned windows,
  arched doors and window awnings replace the flat silhouettes; a
  fogged distant skyline ring with church spires layers behind
  them, drifting dusk clouds and a softened horizon with the last
  of the sun low in the west. Woodsmoke curls from the chimneys,
  warm motes drift in the lantern light, rain puddles catch the
  glow, and stone benches dress the plaza in every district.
- **The bells read.** Bell windows get a warm-hearted gradient
  interior instead of a blown white arch, a bigger brass bell
  with rim, rope and yoke, and dressed-stone keystone + pilasters.
  Pointer ticks are now chevrons on iron backplates with arms
  from both posts and an additive glow when their bell stands
  true; the hover cue is three chevrons riding an arc, pulsing,
  never a plain ring. The worn tooth flies a rust pennant so the
  damage reads even when the chip has turned away.
- **Light and materials.** Warm sunset rim + cool fill join the
  moon key and lantern points; arch posts and beam are grained
  wood with iron bands; plaster/timber texture joins stone,
  cobble, shingle and wood. Menu parchment gains stitched rules
  and corner wear, the primary button a slow brass sheen, HUD
  plaque rivets, cards lift on hover — same layout, same fit.
- **Evidence.** Screenshots now cover hover, rung-true and
  over-budget states plus the size sweep; an fps/draw-call hook
  feeds the render check. No gameplay, par or budget changed.

## v0.4.1 — M4 depth systems bound (2026-12-20)

- Live-playtest fix (Tower XII NO-GO, narrow): denial toasts now
  hold 4.2s so the named refusal is unmissable, and direction
  glyphs that rendered blank in some fonts (↻/⟲/✕/⌫) are
  spelled out (clockwise / CCW / Backspace). Render check now
  asserts the worn-denial toast is visibly shown, not just set.

- **The ledger unseals one system at a time.** Counterweights
  open at Tower IV: spend 3 (Q, the ledger chip, or the tier-bar
  button) to free one turn from the gearing — neighbours hold
  still, once per tower, undo/restart refund the spend, and
  banking is net of spend so a freed turn never farms fresh
  counterweights. The chime arrives in the Verdigris Quarter
  (every 5th, then 4th, then 3rd turn the top tier slips one
  notch clockwise after your turn), counted down in the ledger
  with the top pointer tick flaring before it bites. Worn teeth
  land on the Lantern Steps: a named tier (middle, then bottom,
  then top) refuses counter-clockwise turns by name, its chipped
  tooth marked in rust on the gear ring and its tier-bar button
  hatched brick-red. XI and XII combine worn + chime.
- **Bound pars 4/6/5/5/6/6/5/6/7/6/6/8**, solver-certified
  under the bound rules; scrambles for IV/VIII/IX/X/XI/XII were
  re-chosen so the systems truly bind: the pure-core line leaves
  every chime/worn tower unaligned, chime raises par on VIII/IX,
  worn raises par on X/XII, and one freed turn cuts par on every
  tower where the page is open. Bot gates hold under bound rules
  (exact random rate <1.5% with worn denials modelled as free
  self-loops; one-strategy bots fail even with a freed first
  turn). Menu cards carry system tags (⚙ / ♪N / worn tier).

## v0.3.0 — M3 twelve towers, three districts (2026-12-20)

- **Towers VII–XII complete the twelve:** the Verdigris Quarter
  (Fountain [2,3,5] par 5, Copperdome [2,0,3] par 6, Raincourt
  [0,5,3] par 5) and the Lantern Steps (Lamplighter [3,0,5]
  par 6, Ninety Steps [5,3,2] par 5, the Mender's own Tower
  [1,4,5] par 6). Sawtooth pars now
  4 / 6 / 5 / 5 / 6 / 6 / 5 / 6 / 5 / 6 / 5 / 6, budget par + 3,
  solver-certified, bells on distinct spread notches as before.
  Pure-core par ceiling under the bot gates is 6 — M4's bound
  depth systems are what raise late towers past it.
- **Districts relight the plaza.** Old Town keeps slate dusk with
  barrels and crates; the Verdigris Quarter shifts to
  copper-green gloaming with market stalls under striped
  verdigris awnings, planters and a fountain; the Lantern Steps
  falls to deep night strung with paper lanterns and stone step
  lanterns. Sky gradient, fog, moonlight, lamp colour, house
  tints and exposure all move per district; hovering a tower
  card in the menu relights the plaza behind the parchment, so
  progression is visible in the world before you climb.
- **Menu holds twelve cards** in two columns under three
  district headings, still fitting 1280×720 without scrolling
  (asserted). The ledger card now names the district you stand
  in. Fixed the last-tower complete screen duplicating its
  plaza buttons.
- **Bot gate honesty fix:** the seeded random-move check is now
  ≤2% of 500 with the exact DP rate (<1.5%) as the real gate.
  The old seeded 0/500 was a fluke of the seed structure at
  Towers I–VI — at a true ~0.7% rate, ~3 wins per 500 is
  expected, and no par-6 scramble passes 0/500 at Towers
  VIII/X/XII. Random-click stays 0/500, one-strategy bots fail
  all twelve, solver lines ring at par through public keys.

## v0.2.0 — M2 six towers (2026-12-20)

- **Towers IV–VI join the Old Town:** The Coppersmith Tower
  (scramble [3,1,4], par 5), The Guildhall Tower ([5,4,1],
  par 6) and The Watch Tower ([5,0,3], par 6). Sawtooth pars
  4 / 6 / 5 / 5 / 6 / 6, budget par + 3, all solver-certified.
  Bells start on distinct notches spread around the tower
  (widest empty arc at most half the tower), asserted in smoke
  tests — no clustered faces.
- **Each new tower teaches one nuance:** end tiers disturb only
  the middle (IV), the gearing tax makes near-home bells cost
  six turns (V), and a true middle bell must be stolen and
  returned (VI). One-line ledger hints, no instruction wall.
- **Menu ledger goes two-column** so six tower cards fit
  1280×720 without scrolling, asserted in the render check;
  roman numerals now run to XII for the districts to come.
- **Bot gates hold on all six:** seeded random-move and
  random-click 0/500 per tower, exact random win rate < 1.5%
  (clockwise-only random play can never ring Towers II–VI),
  no-input and always-same-tier/direction bots fail, solver
  lines ring true at par through public keys in the render
  check.

## v0.1.0 — M1 core (2026-12-19)

First build, chained from The Dawn Bakery finale as game #55 —
the first 3D game of the next loop (#55–57 3D, #58 2D).

- **Core verb:** turn a geared stone tier one notch (60°); each
  neighbouring tier gears back one notch the other way. Win when
  all three brass bells stand under the fixed pointer arch within
  the turn budget. Discrete taps only: click / `1` `2` `3` turn
  clockwise, `A` `S` `D` / Shift-click turn back. `⌫` restart,
  `U` undo, `P` pause, `M` mute. Named free denials; no oracle.
- **Three towers** in the Old Town, solver-certified sawtooth pars
  4 / 6 / 5, budget par + 3, S/A/B ranks, spare turns bank as
  counterweights once per tower.
- **Depth systems defined + unit-tested, sealed in the UI** as "?"
  ledger chips: counterweight decoupling (spend 3, neighbours
  hold still — proven to cut par on Towers I–II), chime schedule
  (top tier slips every Nth turn — proven to raise par), worn
  tooth (a named tier cannot turn back — proven to raise par).
  M4 binds them.
- **Scene:** authored stone tiers with procedural stone courses,
  gear-tooth rings, cornices with dentils, arched windows with one
  brass bell window per tier, verdigris roof + weathervane riding
  the top tier, fixed pointer arch with hanging lantern and
  per-tier brass ticks, cobbled plaza, lamp posts, low rooftops,
  dusk gradient sky with stars and moon. ACES tone mapping,
  shadows, hemisphere + directional + point lights. Animated tier
  rotation with gear-ratchet WebAudio, bell swing + chime on solve,
  dust/spark particles on turn.
- **UI:** brass plaque + ink-on-parchment, serif display type,
  showpiece menu over the live animated plaza, tower cards with
  wax-seal ranks, HUD plaque with budget pips, ledger card with
  sealed chips, pause/settings (shake, flicker, sound, volume).
- **Bot gates:** seeded random-move and random-click bots 0/500 per
  tower within budget; exact random win rate < 1.5% by DP over the
  216-state space; no-input and always-same-tier/direction bots
  fail every tower; solver lines ring true at par.
