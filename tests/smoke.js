// The Clockmender's Rings v1.0.0 — smoke tests for the pure sim:
// geared coupling, named free denials, win/budget/rank/score,
// counterweight banking, undo, solver-certified pars, and the
// bound depth systems (decouple / chime / worn tooth): pars
// certified under the bound rules, ignoring a system fails,
// purchases cut par.
import {
  VERSION, LEVELS, levelById, moveVector, createState, applyMove,
  undo, rankFor, scoreFor, counterweightsFor, alignedCount,
  isAligned, PRICES, solve, chimeIn,
} from '../physics.js';

let passed = 0, failed = 0;
const check = (name, cond, extra) => {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
};
const walk = (level, path, opts = { counterweights: 99 }) => {
  let s = createState(level, opts);
  for (const m of path) {
    const r = applyMove(level, s, m.tier, m.dir, { decouple: !!m.decouple });
    if (r.ok) s = r.state;
  }
  return s;
};

check('version 1.0.0', VERSION === '1.0.0');
check('twelve towers at M4', LEVELS.length === 12);
check('bound pars 4/6/5/5/6/6/5/6/7/6/6/8',
  LEVELS.map((l) => l.par).join('/') === '4/6/5/5/6/6/5/6/7/6/6/8');
check('three districts, 6/3/3 towers',
  LEVELS.filter((l) => l.district === 'The Old Town').length === 6
  && LEVELS.filter((l) => l.district === 'The Verdigris Quarter').length === 3
  && LEVELS.filter((l) => l.district === 'The Lantern Steps').length === 3);
check('district order is contiguous',
  LEVELS.map((l) => l.district).join('|') ===
  [...Array(6).fill('The Old Town'), ...Array(3).fill('The Verdigris Quarter'),
   ...Array(3).fill('The Lantern Steps')].join('|'));
for (const l of LEVELS) {
  const s = solve(l);
  check(`tower ${l.id} solver par certifies`, s && s.par === l.par, s && s.par);
  check(`tower ${l.id} budget is par + 3`, l.budget === l.par + 3);
  const end = walk(l, s.path);
  check(`tower ${l.id} solver path rings true`, end.status === 'won' && end.turns === l.par);
  check(`tower ${l.id} par rank S`, rankFor(l, l.par) === 'S');
  check(`tower ${l.id} starts unaligned`, !isAligned(l.scramble));
  check(`tower ${l.id} systems unseal in order`,
    l.weightsOpen === (l.id >= 4)
    && (l.id < 7 ? l.chimeEvery === null : true)
    && (l.id < 10 ? l.wornTier === null : true));
  if (l.weightsOpen) {
    check(`tower ${l.id} purchase cuts par`,
      solve(l, { decoupleOnce: true }).par < l.par,
      solve(l, { decoupleOnce: true }).par);
  }
  // bells start on distinct notches spread around the tower:
  // no two share a notch and the widest empty arc is half the
  // tower at most, so the bells never cluster on one face.
  const sorted = [...l.scramble].sort((x, y) => x - y);
  const maxGap = Math.max(sorted[1] - sorted[0], sorted[2] - sorted[1],
    sorted[0] + 6 - sorted[2]);
  check(`tower ${l.id} bells spread, not clustered`,
    new Set(l.scramble).size === 3 && maxGap <= 3, l.scramble.join(','));
}

// geared coupling vectors
check('bottom turn gears middle back', moveVector(0, 1).join(',') === '1,-1,0');
check('middle turn gears both back', moveVector(1, 1).join(',') === '-1,1,-1');
check('top reverse gears middle forward', moveVector(2, -1).join(',') === '0,1,-1');
check('decoupled turn leaves neighbours', moveVector(1, -1, true).join(',') === '0,-1,0');

const L1 = levelById(1);
let s = createState(L1);
check('start offsets are the scramble', s.offsets.join(',') === '1,2,4');
let r = applyMove(L1, s, 1, 1); // middle clockwise
check('middle turn couples both neighbours',
  r.ok && r.state.offsets.join(',') === '0,3,3', r.state.offsets.join(','));
check('turn counted once', r.state.turns === 1);
check('aligned count reported', r.events.alignedCount === 1 && alignedCount(r.state.offsets) === 1);

// named free denials
r = applyMove(L1, s, 3, 1);
check('bad tier denied by name', !r.ok && r.reason === 'no-such-tier' && r.state.turns === 0);
r = applyMove(L1, s, 0, 2);
check('bad direction denied by name', !r.ok && r.reason === 'no-such-tier');
const won = walk(L1, solve(L1).path);
r = applyMove(L1, won, 0, 1);
check('won tower refuses turns', !r.ok && r.reason === 'already-rung' && r.state.turns === L1.par);
let spent = createState(L1);
for (let i = 0; i < L1.budget; i++) spent = applyMove(L1, spent, 0, 1).state;
check('budget spent without alignment is over', spent.status === 'over' && spent.turns === L1.budget);
r = applyMove(L1, spent, 0, 1);
check('over tower refuses turns by name', !r.ok && r.reason === 'budget-spent');

// undo restores offsets, turns and status, free
const two = walk(L1, solve(L1).path.slice(0, 2));
const back = undo(two);
check('undo steps back one turn', back.ok && back.state.turns === 1);
const back2 = undo(back.state);
check('undo to the scramble', back2.ok && back2.state.offsets.join(',') === '1,2,4'
  && back2.state.status === 'playing');
check('undo with no history denied by name',
  !undo(back2.state).ok && undo(back2.state).reason === 'nothing-to-undo');
check('undo rescues an over tower', undo(spent).state.status === 'playing');

// rank / score / counterweights
check('rank A at par+2', rankFor(L1, L1.par + 2) === 'A');
check('rank B at budget', rankFor(L1, L1.budget) === 'B');
check('no rank past budget', rankFor(L1, L1.budget + 1) === null);
check('score rewards spare turns', scoreFor(L1, L1.par) > scoreFor(L1, L1.budget));
check('counterweights are spare budget turns',
  counterweightsFor(L1, L1.par) === 3 && counterweightsFor(L1, L1.budget) === 0);

// bound depth systems, taught one at a time.
// (a) Counterweight economy (Tower IV+): decouple costs 3,
//     neighbours hold, once per attempt, sealed before IV, and
//     one decoupled turn cuts par on every open tower (above).
check('decouple price is 3 counterweights', PRICES.decouple === 3);
const L4 = levelById(4);
r = applyMove(L1, createState(L1, { counterweights: 9 }), 1, 1, { decouple: true });
check('decouple sealed before Tower IV',
  !r.ok && r.reason === 'sealed-weights' && r.state.turns === 0);
r = applyMove(L4, createState(L4, { counterweights: 2 }), 1, 1, { decouple: true });
check('decouple refuses without counterweights',
  !r.ok && r.reason === 'not-enough-counterweights' && r.state.turns === 0);
r = applyMove(L4, createState(L4, { counterweights: 5 }), 1, 1, { decouple: true });
check('decoupled turn moves only its tier',
  r.ok && r.state.offsets.join(',') === '2,2,4' && r.state.counterweights === 2
  && r.state.spent === 3 && r.state.decoupledUsed === true,
  r.state.offsets.join(','));
const r2 = applyMove(L4, r.state, 0, 1, { decouple: true });
check('second freed turn refused by name',
  !r2.ok && r2.reason === 'decouple-spent' && r2.state.turns === 1);
check('undo refunds the spend', (() => {
  const u = undo(r.state);
  return u.ok && u.state.counterweights === 5 && u.state.spent === 0
    && u.state.decoupledUsed === false;
})());
check('banking is net of spend',
  counterweightsFor(L4, 4, 3) === 1 && counterweightsFor(L4, 4, 0) === 4);
check('decouple event named', r.events.decoupled === true && r.state.lastEvent === 'decoupled');
for (const l of LEVELS.filter((x) => x.weightsOpen)) {
  const end = walk(l, solve(l, { decoupleOnce: true }).path);
  check(`tower ${l.id} decoupled solver path rings under par`,
    end.status === 'won' && end.turns < l.par && end.spent === PRICES.decouple);
}
// (b) Chime schedule (Tower VII+): every Nth turn the top tier
//     slips +1 after the player's turn, telegraphed by chimeIn.
//     Ignoring it leaves the pure line unaligned on every
//     chime tower; on VIII/IX it raises par outright.
const chimeLevel = { ...L1, chimeEvery: 3 };
s = createState(chimeLevel);
s = applyMove(chimeLevel, s, 0, 1).state;
s = applyMove(chimeLevel, s, 0, 1).state;
r = applyMove(chimeLevel, s, 0, 1);
check('chime slip fires on the marked turn', r.ok && r.events.chimeSlip === true);
check('chime slip moves the top tier one extra notch',
  r.state.offsets[2] === (L1.scramble[2] + 1) % 6, r.state.offsets.join(','));
check('chime schedule binds (par rises)', solve(chimeLevel).par > L1.par, solve(chimeLevel).par);
const chimeEnd = walk({ ...chimeLevel, budget: 99 }, solve(chimeLevel).path);
check('chime solver path still rings true', chimeEnd.status === 'won');
// (c) Worn tooth (Tower X+): the named tier cannot turn
//     counter-clockwise; ignoring it fails on every worn tower.
const L2 = levelById(2);
const wornLevel = { ...L2, wornTier: 1 };
r = applyMove(wornLevel, createState(wornLevel), 1, -1);
check('worn tooth denial names itself',
  !r.ok && r.reason === 'worn-tooth' && r.state.turns === 0);
r = applyMove(wornLevel, createState(wornLevel), 1, 1);
check('worn tier still turns clockwise', r.ok);
r = applyMove(wornLevel, createState(wornLevel), 0, -1);
check('other tiers still turn back', r.ok);
check('worn tooth binds (par rises)', solve(wornLevel).par > L2.par, solve(wornLevel).par);
check('worn solver path rings true',
  walk({ ...wornLevel, budget: 99 }, solve(wornLevel).path).status === 'won');

// bound-rule binding, tower by tower: the pure-core solver line
// (systems stripped) must NOT ring a chime/worn tower true, and
// stripping a system must not raise par.
for (const l of LEVELS) {
  if (!l.chimeEvery && l.wornTier === null) continue;
  const pure = { ...l, chimeEvery: null, wornTier: null, budget: 99 };
  const purePath = solve(pure).path;
  const ignored = walk({ ...l, budget: 99 }, purePath);
  check(`tower ${l.id} ignoring its systems fails`,
    ignored.status !== 'won', ignored.offsets.join(','));
  check(`tower ${l.id} bound par >= pure par`, l.par >= solve(pure).par);
}
check('chime raises par on VIII and IX',
  levelById(8).par > solve({ ...levelById(8), chimeEvery: null }).par
  && levelById(9).par > solve({ ...levelById(9), chimeEvery: null }).par);
check('worn tooth raises par on X and XII',
  levelById(10).par > solve({ ...levelById(10), wornTier: null }).par
  && levelById(12).par > solve({ ...levelById(12), wornTier: null }).par);
check('chime countdown telegraphs',
  chimeIn(levelById(7), 0) === 5 && chimeIn(levelById(7), 4) === 1
  && chimeIn(levelById(7), 5) === 5 && chimeIn(levelById(1), 0) === null);
check('chime frequencies escalate 5/4/3',
  [7, 8, 9].map((id) => levelById(id).chimeEvery).join('/') === '5/4/3');
check('worn tiers rotate middle/bottom/top across X-XII',
  [10, 11, 12].map((id) => levelById(id).wornTier).join('/') === '1/0/2');

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
