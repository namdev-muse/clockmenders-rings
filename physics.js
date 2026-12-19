// The Clockmender's Rings v0.3.0 — pure deterministic simulation.
// No DOM, no Three.js, no Math.random. A 3D clock-tower
// ring-alignment puzzle: three stone tiers, each with one brass
// bell window, geared together. Turn a tier one notch (60°) and
// each neighbouring tier gears back one notch the other way.
// Win when all three bells stand under the fixed pointer arch
// within the turn budget. There is no oracle — the pointer and
// the bells are shown, never the turn sequence.
//
// Depth systems are defined and unit-tested here but sealed in
// the M1 UI as "?" plaque chips; M4 binds them:
//   (a) counterweight economy — spare budget turns bank as
//       counterweights (once per tower); spend 3 to decouple
//       one turn (neighbours do not counter-rotate);
//   (b) chime schedule — on marked towers every Nth turn the
//       top tier slips one extra notch (telegraphed in UI);
//   (c) worn tooth — on marked towers a named tier cannot turn
//       counter-clockwise (named denial).
// A level opts in via `chimeEvery` / `wornTier`; the M1 towers
// carry neither, so M1 play is the pure geared core.

export const VERSION = '0.3.0';
export const NOTCHES = 6;          // 60° per notch
export const TIERS = 3;            // bottom, middle, top
export const PRICES = { decouple: 3 };

// Towers are data. Pars are solver-certified in tests (never by
// formula): the exact BFS below finds the fewest-turn solution.
// budget = par + 3; spare budget turns bank as counterweights.
// Scrambles are bell offsets in notches clockwise from the
// pointer, bottom-to-top. Sawtooth across twelve towers and
// three districts: 4/6/5/5/6/6 (Old Town), 5/6/5 (Verdigris
// Quarter), 6/5/6 (Lantern Steps) — bells start on distinct
// notches spread around the tower, never clustered. Pure-core
// par ceiling under the bot gates is 6; M4's bound systems are
// what raise late towers past it.
export const LEVELS = [
  {
    id: 1, name: 'The Market Tower', district: 'The Old Town',
    scramble: [1, 2, 4], par: 4, budget: 7,
    chimeEvery: null, wornTier: null,
    hint: 'Click a tier to turn it one notch — its neighbours gear back the other way. Bring every brass bell under the pointer arch.',
  },
  {
    id: 2, name: 'The Verdigris Tower', district: 'The Old Town',
    scramble: [3, 0, 2], par: 6, budget: 9,
    chimeEvery: null, wornTier: null,
    hint: 'The middle bell already rings true. Every turn of its neighbours will try to steal it — plan who gives it back.',
  },
  {
    id: 3, name: 'The Dusk Tower', district: 'The Old Town',
    scramble: [4, 1, 3], par: 5, budget: 8,
    chimeEvery: null, wornTier: null,
    hint: 'Fewer turns than the Verdigris Tower, but no bell starts home. Count the gearing before you spend a turn.',
  },
  {
    id: 4, name: 'The Coppersmith Tower', district: 'The Old Town',
    scramble: [3, 1, 4], par: 5, budget: 8,
    chimeEvery: null, wornTier: null,
    hint: 'The bottom bell faces clean away from the pointer. End tiers disturb only the middle — use them to set it.',
  },
  {
    id: 5, name: 'The Guildhall Tower', district: 'The Old Town',
    scramble: [5, 4, 1], par: 6, budget: 9,
    chimeEvery: null, wornTier: null,
    hint: 'Every bell stands a notch or two from home, yet par is six. The gearing tax is real — count net turns, not distance.',
  },
  {
    id: 6, name: 'The Watch Tower', district: 'The Old Town',
    scramble: [5, 0, 3], par: 6, budget: 9,
    chimeEvery: null, wornTier: null,
    hint: 'The middle bell rings true and the top faces away. Whoever steals the middle must be made to give it back.',
  },
  {
    id: 7, name: 'The Fountain Tower', district: 'The Verdigris Quarter',
    scramble: [2, 3, 5], par: 5, budget: 8,
    chimeEvery: null, wornTier: null,
    hint: 'The middle bell faces clean away from the pointer. Turn the end tiers and the middle answers — set it with its neighbours first.',
  },
  {
    id: 8, name: 'The Copperdome Tower', district: 'The Verdigris Quarter',
    scramble: [2, 0, 3], par: 6, budget: 9,
    chimeEvery: null, wornTier: null,
    hint: 'The middle bell rings true under its copper dome. The top faces away and the bottom stands two notches out — spend the middle last.',
  },
  {
    id: 9, name: 'The Raincourt Tower', district: 'The Verdigris Quarter',
    scramble: [0, 5, 3], par: 5, budget: 8,
    chimeEvery: null, wornTier: null,
    hint: 'The bottom bell already rings true. Only the middle tier can steal it, so count every middle turn twice.',
  },
  {
    id: 10, name: "The Lamplighter Tower", district: 'The Lantern Steps',
    scramble: [3, 0, 5], par: 6, budget: 9,
    chimeEvery: null, wornTier: null,
    hint: 'Bottom bell away, middle true, top one notch back. The lamplighter\'s round: bring the ends home without darkening the middle.',
  },
  {
    id: 11, name: 'The Ninety Steps Tower', district: 'The Lantern Steps',
    scramble: [5, 3, 2], par: 5, budget: 8,
    chimeEvery: null, wornTier: null,
    hint: 'The bells stair down the tower, none of them home. A short climb — if you count the gearing before the first step.',
  },
  {
    id: 12, name: "The Mender's Tower", district: 'The Lantern Steps',
    scramble: [1, 4, 5], par: 6, budget: 9,
    chimeEvery: null, wornTier: null,
    hint: 'The mender\'s own tower: every bell crowds the pointer\'s shoulder, yet none stands under it. No lazy turn survives here.',
  },
];

export const levelById = (id) => LEVELS.find((l) => l.id === id) || LEVELS[0];
const mod = (n) => ((n % NOTCHES) + NOTCHES) % NOTCHES;
export const key = (offsets) => offsets.join(',');

export const isAligned = (offsets) => offsets.every((o) => mod(o) === 0);
export const alignedCount = (offsets) =>
  offsets.filter((o) => mod(o) === 0).length;

// One turn's effect as a vector over [bottom, middle, top].
// The turned tier moves `dir` notches; each adjacent tier gears
// back `-dir`. A decoupled turn (counterweight spend) leaves
// the neighbours still.
export function moveVector(tier, dir, decoupled = false) {
  const v = [0, 0, 0];
  v[tier] = dir;
  if (!decoupled) {
    if (tier > 0) v[tier - 1] = -dir;
    if (tier < TIERS - 1) v[tier + 1] = -dir;
  }
  return v;
}

export function createState(level, opts = {}) {
  return {
    levelId: level.id,
    offsets: level.scramble.map(mod),
    turns: 0,
    status: 'playing',           // playing | won | over
    counterweights: opts.counterweights || 0,
    history: [],                 // snapshots for undo
    lastEvent: null,             // rung | chime-slip | decoupled | over
  };
}

const snapshot = (s) => ({
  offsets: [...s.offsets], turns: s.turns, status: s.status,
  counterweights: s.counterweights, lastEvent: s.lastEvent,
});

// Apply one turn. Returns { ok, reason?, state, events }.
// Denials are named and free: they spend no turn and change
// nothing. opts: { decouple: true } spends PRICES.decouple
// counterweights from the state to decouple this one turn.
export function applyMove(level, state, tier, dir, opts = {}) {
  const deny = (reason) => ({ ok: false, reason, state, events: {} });
  if (!Number.isInteger(tier) || tier < 0 || tier >= TIERS ||
      (dir !== 1 && dir !== -1)) return deny('no-such-tier');
  if (state.status === 'won') return deny('already-rung');
  if (state.status === 'over' || state.turns >= level.budget) {
    return deny('budget-spent');
  }
  if (level.wornTier === tier && dir === -1) return deny('worn-tooth');
  const decoupled = !!opts.decouple;
  if (decoupled && state.counterweights < PRICES.decouple) {
    return deny('not-enough-counterweights');
  }

  const v = moveVector(tier, dir, decoupled);
  const offsets = state.offsets.map((o, i) => mod(o + v[i]));
  const turns = state.turns + 1;
  // Chime schedule: every Nth turn the top tier slips one extra
  // notch clockwise, after the player's turn resolves.
  const chimeSlip = !!(level.chimeEvery && turns % level.chimeEvery === 0);
  if (chimeSlip) offsets[TIERS - 1] = mod(offsets[TIERS - 1] + 1);

  const won = isAligned(offsets);
  const next = {
    ...state,
    offsets,
    turns,
    status: won ? 'won' : (turns >= level.budget ? 'over' : 'playing'),
    counterweights: state.counterweights - (decoupled ? PRICES.decouple : 0),
    history: [...state.history, snapshot(state)],
    lastEvent: won ? 'rung' : chimeSlip ? 'chime-slip'
      : decoupled ? 'decoupled' : (turns >= level.budget ? 'over' : null),
  };
  return {
    ok: true, state: next,
    events: {
      tier, dir, decoupled, chimeSlip, won,
      aligned: offsets.map((o) => o === 0),
      alignedCount: alignedCount(offsets),
    },
  };
}

// Undo one turn, free. Returns { ok, reason?, state }.
export function undo(state) {
  if (!state.history.length) return { ok: false, reason: 'nothing-to-undo', state };
  const prev = state.history[state.history.length - 1];
  return {
    ok: true,
    state: { ...state, ...prev, offsets: [...prev.offsets],
             history: state.history.slice(0, -1) },
  };
}

export function rankFor(level, turns) {
  if (turns <= level.par) return 'S';
  if (turns <= level.par + 2) return 'A';
  if (turns <= level.budget) return 'B';
  return null;
}

export function scoreFor(level, turns) {
  if (turns > level.budget) return 0;
  const rankBonus = { S: 300, A: 150, B: 0 }[rankFor(level, turns)] || 0;
  return 600 + 150 * (level.budget - turns) + rankBonus;
}

// Spare budget turns bank as counterweights on a win (the game
// layer banks them once per tower, ever).
export const counterweightsFor = (level, turns) =>
  Math.max(0, level.budget - turns);

// Exact BFS solver over the 6^3 offset space. Honours the worn
// tooth and the chime schedule (turn phase joins the state key),
// and can price one free decoupled turn (opts.decoupleOnce) so
// tests can prove the counterweight economy binds at M4.
// Returns { par, path: [{tier, dir, decouple?}] } or null.
export function solve(level, opts = {}) {
  const start = level.scramble.map(mod);
  if (isAligned(start)) return { par: 0, path: [] };
  const phase = (turns) => (level.chimeEvery ? turns % level.chimeEvery : 0);
  const skey = (offsets, turns, decoupleLeft) =>
    key(offsets) + '|' + phase(turns) + '|' + (decoupleLeft ? 1 : 0);
  const prev = new Map([[skey(start, 0, !!opts.decoupleOnce), null]]);
  let frontier = [{ offsets: start, turns: 0, decoupleLeft: !!opts.decoupleOnce }];
  while (frontier.length) {
    const next = [];
    for (const node of frontier) {
      for (let tier = 0; tier < TIERS; tier++) {
        for (const dir of [1, -1]) {
          if (level.wornTier === tier && dir === -1) continue;
          for (const decouple of node.decoupleLeft ? [false, true] : [false]) {
            const v = moveVector(tier, dir, decouple);
            const offsets = node.offsets.map((o, i) => mod(o + v[i]));
            const turns = node.turns + 1;
            if (level.chimeEvery && turns % level.chimeEvery === 0) {
              offsets[TIERS - 1] = mod(offsets[TIERS - 1] + 1);
            }
            const k = skey(offsets, turns, node.decoupleLeft && !decouple);
            if (prev.has(k)) continue;
            prev.set(k, {
              from: skey(node.offsets, node.turns, node.decoupleLeft),
              move: decouple ? { tier, dir, decouple: true } : { tier, dir },
            });
            if (isAligned(offsets)) {
              const path = [];
              let cur = k;
              while (prev.get(cur)) { path.unshift(prev.get(cur).move); cur = prev.get(cur).from; }
              return { par: path.length, path };
            }
            next.push({ offsets, turns, decoupleLeft: node.decoupleLeft && !decouple });
          }
        }
      }
    }
    frontier = next;
  }
  return null;
}
