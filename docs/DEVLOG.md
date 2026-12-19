# The Clockmender's Rings — devlog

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
