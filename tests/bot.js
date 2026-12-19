// The Clockmender's Rings v0.1.0 — bot gates: seeded random-move
// (0/500 per tower within budget), random-click, no-input and
// always-same-tier/direction bots must all fail; the solver line
// must ring true at par. One-strategy play never rings the bells.
// The exact random-move win probability (dynamic programming over
// the 216-state space) is also asserted small, so the seeded
// 0/500 is backed by the true rate, not just a lucky sample.
import { LEVELS, createState, applyMove, solve } from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};

// xorshift32, seeded per trial — deterministic across runs.
const rng = (seed) => {
  let a = (seed >>> 0) || 1;
  return () => {
    a ^= a << 13; a ^= a >>> 17; a ^= a << 5; a >>>= 0;
    return a / 4294967296;
  };
};
const MOVES = [];
for (let tier = 0; tier < 3; tier++) for (const dir of [1, -1]) MOVES.push({ tier, dir });
const CLICKS = MOVES.filter((m) => m.dir === 1);

function runBot(level, choose) {
  let s = createState(level);
  for (let i = 0; i < level.budget && s.status === 'playing'; i++) {
    const m = choose(i);
    const r = applyMove(level, s, m.tier, m.dir);
    if (r.ok) s = r.state;
  }
  return s;
}

// Exact probability that uniform random moves ring true within
// budget, by DP over offset states.
function exactRandomWinProb(level) {
  let cur = new Map([[level.scramble.join(','), 1]]);
  let win = 0;
  for (let step = 0; step < level.budget; step++) {
    const next = new Map();
    for (const [k, p] of cur) {
      const offsets = k.split(',').map(Number);
      const fake = { ...createState(level), offsets, turns: step };
      for (const m of MOVES) {
        const r = applyMove(level, fake, m.tier, m.dir);
        const q = p / MOVES.length;
        if (r.state.status === 'won') win += q;
        else {
          const nk = r.state.offsets.join(',');
          next.set(nk, (next.get(nk) || 0) + q);
        }
      }
    }
    cur = next;
  }
  return win;
}

for (const level of LEVELS) {
  let wins = 0;
  for (let trial = 0; trial < 500; trial++) {
    const rnd = rng(trial + level.id * 100003);
    if (runBot(level, () => MOVES[Math.floor(rnd() * 6)]).status === 'won') wins++;
  }
  check(`tower ${level.id} random-move 0/500`, wins === 0, wins);

  let clickWins = 0;
  for (let trial = 0; trial < 500; trial++) {
    const rnd = rng(trial + level.id * 100003);
    if (runBot(level, () => CLICKS[Math.floor(rnd() * 3)]).status === 'won') clickWins++;
  }
  check(`tower ${level.id} random-click 0/500`, clickWins === 0, clickWins);

  const prob = exactRandomWinProb(level);
  check(`tower ${level.id} exact random win rate < 1.5%`,
    prob < 0.015, (prob * 100).toFixed(2) + '%');

  check(`tower ${level.id} no-input fails`, createState(level).status !== 'won');
  for (const m of MOVES) {
    check(`tower ${level.id} always tier ${m.tier + 1} dir ${m.dir > 0 ? 'CW' : 'CCW'} fails`,
      runBot(level, () => m).status !== 'won');
  }
  const sol = solve(level);
  let s = createState(level);
  for (const m of sol.path) s = applyMove(level, s, m.tier, m.dir).state;
  check(`tower ${level.id} solver line rings at par ${level.par}`,
    s.status === 'won' && s.turns === level.par);
}
console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
