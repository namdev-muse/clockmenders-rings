// The Clockmender's Rings v0.4.1 — pure deterministic simulation.
// No DOM, no Three.js, no Math.random. A 3D clock-tower
// ring-alignment puzzle: three stone tiers, each with one brass
// bell window, geared together. Turn a tier one notch (60°) and
// each neighbouring tier gears back one notch the other way.
// Win when all three bells stand under the fixed pointer arch
// within the turn budget. There is no oracle — the pointer and
// the bells are shown, never the turn sequence.
//
// Depth systems, bound in play at M4 one at a time (ledger
// chips unseal as each is taught at first contact):
//   (a) counterweight economy — spare budget turns bank as
//       counterweights (once per tower); spend 3 to decouple
//       one turn (neighbours do not counter-rotate);
//   (b) chime schedule — on marked towers every Nth turn the
//       top tier slips one extra notch (telegraphed in UI);
//   (c) worn tooth — on marked towers a named tier cannot turn
//       counter-clockwise (named denial).
// A level opts in via `weightsOpen` (counterweight spending,
// Towers IV+), `chimeEvery` (VII+) and `wornTier` (X+); Towers
// I-III are the pure geared core. One decoupled turn per tower
// attempt: the decision is which turn to free, not how many.

export const VERSION = '0.4.1';
export const NOTCHES = 6;          // 60° per notch
export const TIERS = 3;            // bottom, middle, top
export const PRICES = { decouple: 3 };

// Towers are data. Pars are solver-certified in tests (never by
// formula): the exact BFS below finds the fewest-turn solution.
// budget = par + 3; spare budget turns bank as counterweights.
// Scrambles are bell offsets in notches clockwise from the
// pointer, bottom-to-top. Bound pars across twelve towers and
// three districts: 4/6/5/5/6/6 (Old Town; counterweights open
// at IV), 5/6/7 (Verdigris Quarter; chime every 5th/4th/3rd
// turn), 6/6/8 (Lantern Steps; worn teeth, then worn + chime)
// — bells start on distinct notches spread around the tower,
// never clustered. Pars are certified under the bound rules:
// ignoring the chime or the worn tooth leaves the pure line
// unaligned, and one decoupled turn cuts par on every tower
// where the counterweight page is open (asserted in smoke).
export const LEVELS = [
  {
    id: 1, name: 'The Market Tower', district: 'The Old Town',
    scramble: [1, 2, 4], par: 4, budget: 7,
    weightsOpen: false, chimeEvery: null, wornTier: null,
    hint: 'Click a tier to turn it one notch — its neighbours gear back the other way. Bring every brass bell under the pointer arch.',
  },
  {
    id: 2, name: 'The Verdigris Tower', district: 'The Old Town',
    scramble: [3, 0, 2], par: 6, budget: 9,
    weightsOpen: false, chimeEvery: null, wornTier: null,
    hint: 'The middle bell already rings true. Every turn of its neighbours will try to steal it — plan who gives it back.',
  },
  {
    id: 3, name: 'The Dusk Tower', district: 'The Old Town',
    scramble: [4, 1, 3], par: 5, budget: 8,
    weightsOpen: false, chimeEvery: null, wornTier: null,
    hint: 'Fewer turns than the Verdigris Tower, but no bell starts home. Count the gearing before you spend a turn.',
  },
  {
    id: 4, name: 'The Coppersmith Tower', district: 'The Old Town',
    scramble: [2, 1, 4], par: 5, budget: 8,
    weightsOpen: true, chimeEvery: null, wornTier: null,
    hint: 'The guild opens the counterweight page: press Q (or the ledger chip) to spend 3 and free one turn from the gearing — neighbours hold still. Once per tower.',
  },
  {
    id: 5, name: 'The Guildhall Tower', district: 'The Old Town',
    scramble: [5, 4, 1], par: 6, budget: 9,
    weightsOpen: true, chimeEvery: null, wornTier: null,
    hint: 'Every bell stands a notch or two from home, yet par is six. A freed turn cuts deep here — but counterweights spent are counterweights not banked.',
  },
  {
    id: 6, name: 'The Watch Tower', district: 'The Old Town',
    scramble: [5, 0, 3], par: 6, budget: 9,
    weightsOpen: true, chimeEvery: null, wornTier: null,
    hint: 'The middle bell rings true and the top faces away. Free the one turn that would steal the middle, or make its thief give it back.',
  },
  {
    id: 7, name: 'The Fountain Tower', district: 'The Verdigris Quarter',
    scramble: [2, 3, 5], par: 5, budget: 8,
    weightsOpen: true, chimeEvery: 5, wornTier: null,
    hint: 'A chime schedule: on every 5th turn the top tier slips one extra notch clockwise, after your turn. The ledger counts it down — plan the slip, do not suffer it.',
  },
  {
    id: 8, name: 'The Copperdome Tower', district: 'The Verdigris Quarter',
    scramble: [4, 0, 2], par: 6, budget: 9,
    weightsOpen: true, chimeEvery: 4, wornTier: null,
    hint: 'The middle bell rings true under its copper dome, and the chime now slips the top every 4th turn. The pure line rings in four — the chime forbids it.',
  },
  {
    id: 9, name: 'The Raincourt Tower', district: 'The Verdigris Quarter',
    scramble: [1, 3, 4], par: 7, budget: 10,
    weightsOpen: true, chimeEvery: 3, wornTier: null,
    hint: 'No bell starts home and the chime slips the top every 3rd turn. Slow lines are punished twice — a freed turn may be worth its weight.',
  },
  {
    id: 10, name: "The Lamplighter Tower", district: 'The Lantern Steps',
    scramble: [5, 2, 3], par: 6, budget: 9,
    weightsOpen: true, chimeEvery: null, wornTier: 1,
    hint: 'A worn tooth: the middle tier will not turn counter-clockwise — the chipped tooth is marked in rust. Send it the long way round, or free a turn.',
  },
  {
    id: 11, name: 'The Ninety Steps Tower', district: 'The Lantern Steps',
    scramble: [3, 0, 1], par: 6, budget: 9,
    weightsOpen: true, chimeEvery: 4, wornTier: 0,
    hint: 'The bottom tier\'s tooth is worn — it turns clockwise only — and the chime slips the top every 4th turn. Two rules, one staircase.',
  },
  {
    id: 12, name: "The Mender's Tower", district: 'The Lantern Steps',
    scramble: [4, 0, 3], par: 8, budget: 11,
    weightsOpen: true, chimeEvery: 4, wornTier: 2,
    hint: 'The mender\'s own tower: the top tier will not turn back, and the chime slips it every 4th turn besides. Every page of the ledger, at once.',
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
    spent: 0,                    // counterweights spent this attempt
    decoupledUsed: false,        // one freed turn per attempt
    history: [],                 // snapshots for undo
    lastEvent: null,             // rung | chime-slip | decoupled | over
  };
}

const snapshot = (s) => ({
  offsets: [...s.offsets], turns: s.turns, status: s.status,
  counterweights: s.counterweights, spent: s.spent,
  decoupledUsed: s.decoupledUsed, lastEvent: s.lastEvent,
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
  if (decoupled && level.weightsOpen === false) return deny('sealed-weights');
  if (decoupled && state.decoupledUsed) return deny('decouple-spent');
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
    spent: state.spent + (decoupled ? PRICES.decouple : 0),
    decoupledUsed: state.decoupledUsed || decoupled,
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
// layer banks them once per tower, ever), net of what the
// attempt spent: a freed turn that saves one turn never pays
// for itself in fresh counterweights, so spending is a real
// trade against the pouch, not a farm.
export const counterweightsFor = (level, turns, spent = 0) =>
  Math.max(0, level.budget - turns - spent);

// Turns until the chime slips the top tier (1 = your next turn
// triggers it), or null on a tower with no chime schedule.
export const chimeIn = (level, turns) => level.chimeEvery
  ? level.chimeEvery - (turns % level.chimeEvery) : null;

// Exact BFS solver over the 6^3 offset space. Honours the worn
// tooth and the chime schedule (turn phase joins the state key),
// and can price one free decoupled turn (opts.decoupleOnce) so
// tests can prove the counterweight economy binds.
// Returns { par, path: [{tier, dir, decouple?}] } or null.
export function solve(level, opts = {}) {
  const start = level.scramble.map(mod);
  if (isAligned(start)) return { par: 0, path: [] };
  const phase = (turns) => (level.chimeEvery ? turns % level.chimeEvery : 0);
  const skey = (offsets, turns, decoupleLeft) =>
    key(offsets) + '|' + phase(turns) + '|' + (decoupleLeft ? 1 : 0);
  const canDecouple = !!opts.decoupleOnce && level.weightsOpen !== false;
  const prev = new Map([[skey(start, 0, canDecouple), null]]);
  let frontier = [{ offsets: start, turns: 0, decoupleLeft: canDecouple }];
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
