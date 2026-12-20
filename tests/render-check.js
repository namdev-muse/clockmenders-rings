// The Clockmender's Rings v1.0.0 — headless render check: menu
// over the live dusk plaza, ledger chips unseal one system at a
// time (counterweights IV, chime VII, worn tooth X), solver
// lines ring Towers I–XII true at bound par through public
// keyboard inputs, counterweights bank once, over-budget banner
// + named denial, undo/restart/pause, size-sweep screenshots,
// no console errors. Run: node tests/render-check.js
import { launchGame, makeChecker } from './browser-harness.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const waitIdle = () => page.waitForFunction(
  () => window.__rings && !window.__rings.animating(), null, { timeout: 20000 });
const jsClick = (sel) => page.evaluate((q) => document.querySelector(q).click(), sel);
const state = () => page.evaluate(() => window.__rings.state());
async function pressKeys(keys) {
  for (const k of keys) { await page.keyboard.press(k); await waitIdle(); }
}
try {
  await game.goto('?unlock=1');
  check('menu renders', await page.locator('#screen-menu.open').count() === 1);
  check('title is The Clockmender\'s Rings',
    (await page.locator('#screen-menu h1').innerText()).includes('Clockmender'));
  check('hook reports v1.0.0', await page.evaluate(() => window.__rings.version) === '1.0.0');
  check('twelve tower cards', await page.locator('.level-card').count() === 12);
  check('three district headings', await page.locator('.district-label').count() === 3);
  check('menu fits 1280x720 without scrolling', await page.evaluate(() => {
    const p = document.querySelector('.menu-panel');
    const b = p.getBoundingClientRect();
    return b.top >= 0 && b.bottom <= 720 && p.scrollHeight <= p.clientHeight + 2;
  }));
  check('canvas present', await page.locator('#canvas-wrap canvas').count() === 1);
  check('fps evidence hook live', await page.evaluate(() => window.__rings.fps()) > 0,
    await page.evaluate(() => window.__rings.fps()));
  check('draw calls bounded', await page.evaluate(() => window.__rings.drawCalls()) < 900,
    await page.evaluate(() => window.__rings.drawCalls()));
  await page.waitForTimeout(800);
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));
  // hovering a card relights the plaza to that card's district
  await page.hover('.level-card:nth-of-type(12)').catch(() => {});
  await page.evaluate(() => {
    document.querySelectorAll('.level-card')[11]
      .dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
  });
  check('menu hover relights to Lantern Steps',
    (await state()).district === 'The Lantern Steps', (await state()).district);
  await page.evaluate(() => {
    document.querySelectorAll('.level-card')[0]
      .dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
  });
  check('menu hover relights back to Old Town',
    (await state()).district === 'The Old Town', (await state()).district);

  await jsClick('#btn-how');
  check('how screen opens', await page.locator('#screen-how.open').count() === 1);
  await jsClick('#btn-how-back');
  await jsClick('#btn-settings');
  check('settings screen opens', await page.locator('#screen-settings.open').count() === 1);
  check('accessibility toggles present',
    await page.locator('#set-shake').count() === 1
    && await page.locator('#set-flash').count() === 1
    && await page.locator('#set-volume').count() === 1);
  await jsClick('#btn-settings-back');

  // Tower I via deep link: sealed chip, hover, then solver line.
  await game.goto('?level=1&unlock=1');
  check('deep link starts tower 1', (await state()).level === 1 && (await state()).mode === 'play');
  check('HUD visible', await page.locator('#hud:not(.hidden)').count() === 1);
  check('scramble offsets live', (await state()).offsets.join(',') === '1,2,4');
  check('budget pips match budget',
    await page.locator('#budget-pips .pip').count() === (await state()).budget);
  await jsClick('#chip-chime');
  // swiftshader frame rate makes the 0.18s fade land late; wait
  // for it rather than reading opacity on a fixed delay
  const toastShown = await page.waitForFunction(() =>
    parseFloat(getComputedStyle(document.querySelector('#toast')).opacity) > 0.9,
    null, { timeout: 8000 }).then(() => true).catch(() => false);
  check('toast visibly shown', toastShown);
  check('sealed chime chip answers by name',
    (await page.locator('#toast-text').innerText()).includes('Chime schedule'));
  await jsClick('#chip-weights');
  check('sealed counterweight chip answers by name',
    (await page.locator('#toast-text').innerText()).includes('Counterweights'));
  await page.hover('.tier-btn[data-tier="1"]');
  check('hover highlights middle tier', (await state()).hoveredTier === 1);
  await pressKeys(['2']); // middle clockwise: offsets 0,3,3
  check('geared coupling live', (await state()).offsets.join(',') === '0,3,3',
    (await state()).offsets.join(','));
  check('one bell aligned', (await state()).aligned === 1);
  await game.shot(path.join(SHOTS, 'gameplay-1280x720.png'));
  await pressKeys(['3', '3', '3']); // rest of the par-4 solver line
  check('tower 1 rung at par', (await state()).status === 'won' && (await state()).turns === 4);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });
  check('complete screen rank S', (await page.locator('#complete-rank').innerText()) === 'S');
  check('counterweights banked (spare 3)', (await state()).counterweights === 3,
    (await state()).counterweights);
  await game.shot(path.join(SHOTS, 'complete-1280x720.png'));
  await pressKeys(['1']); // denial behind the complete screen is fine either way
  check('won tower stays won', (await state()).status === 'won');

  // Tower II: restart free, undo, pause denial, solver line.
  await jsClick('#btn-next');
  await waitIdle();
  check('next tower starts', (await state()).level === 2);
  check('tower 2 scramble', (await state()).offsets.join(',') === '3,0,2');
  await pressKeys(['1', '1']);
  await page.keyboard.press('u');
  await waitIdle();
  check('undo takes back one turn', (await state()).turns === 1);
  await page.keyboard.press('Backspace');
  await waitIdle();
  check('restart resets free', (await state()).turns === 0
    && (await state()).offsets.join(',') === '3,0,2');
  await page.keyboard.press('p');
  check('pause opens', await page.locator('#screen-pause.open').count() === 1);
  await page.keyboard.press('1');
  check('paused turn denied by name',
    (await page.locator('#toast-text').innerText()).includes('gears rest'));
  check('paused denial spent no turn', (await state()).turns === 0);
  await jsClick('#btn-resume');
  await game.shot(path.join(SHOTS, 'tower2-1280x720.png'));
  await pressKeys(['1', '1', 's', '3', '3', '3']); // par-6 solver line
  check('tower 2 rung at par', (await state()).status === 'won' && (await state()).turns === 6);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });
  check('tower 2 rank S', (await page.locator('#complete-rank').innerText()) === 'S');
  check('counterweights banked again (+3)', (await state()).counterweights === 6,
    (await state()).counterweights);

  // Tower III solver line, then over-budget failure state.
  await jsClick('#btn-next');
  await waitIdle();
  check('tower 3 starts', (await state()).level === 3);
  await pressKeys(['a', 'a']);
  await game.shot(path.join(SHOTS, 'tower3-1280x720.png'));
  await pressKeys(['2', '2', 'd']); // rest of the par-5 solver line
  check('tower 3 rung at par', (await state()).status === 'won' && (await state()).turns === 5);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  // Towers IV–VI (M2): solver lines at par through public keys.
  await jsClick('#btn-next');
  await waitIdle();
  check('tower 4 starts', (await state()).level === 4);
  check('tower 4 scramble', (await state()).offsets.join(',') === '2,1,4');
  check('counterweight page opens at IV',
    (await page.locator('#chip-weights').innerText()).includes('Free one turn'));
  check('chime still sealed at IV',
    (await page.locator('#chip-chime').innerText()).includes('?'));
  await page.keyboard.press('q');
  check('Q arms the freed turn', (await state()).decoupleArmed === true);
  await page.keyboard.press('q');
  check('Q stands it down', (await state()).decoupleArmed === false);
  await game.shot(path.join(SHOTS, 'tower4-1280x720.png'));
  await pressKeys(['a', '2', '3', '3', '3']); // par-5 solver line
  check('tower 4 rung at par', (await state()).status === 'won' && (await state()).turns === 5);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  await jsClick('#btn-next');
  await waitIdle();
  check('tower 5 starts', (await state()).level === 5);
  check('tower 5 scramble', (await state()).offsets.join(',') === '5,4,1');
  await game.shot(path.join(SHOTS, 'tower5-1280x720.png'));
  await pressKeys(['a', 's', 's', '3', '3', '3']); // par-6 solver line
  check('tower 5 rung at par', (await state()).status === 'won' && (await state()).turns === 6);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  await jsClick('#btn-next');
  await waitIdle();
  check('tower 6 starts', (await state()).level === 6);
  check('tower 6 scramble', (await state()).offsets.join(',') === '5,0,3');
  await game.shot(path.join(SHOTS, 'tower6-1280x720.png'));
  await pressKeys(['1', '1', '1', '2', '2', 'd']); // par-6 solver line
  check('tower 6 rung at par', (await state()).status === 'won' && (await state()).turns === 6);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });
  check('tower 6 rank S', (await page.locator('#complete-rank').innerText()) === 'S');
  check('tower 6 is not the last tower',
    (await page.locator('#btn-next').innerText()).includes('Next'));

  // Towers VII–IX (M3): the Verdigris Quarter relights the plaza.
  await jsClick('#btn-next');
  await waitIdle();
  check('tower 7 starts', (await state()).level === 7);
  check('tower 7 scramble', (await state()).offsets.join(',') === '2,3,5');
  check('verdigris district live', (await state()).district === 'The Verdigris Quarter',
    (await state()).district);
  check('chime chip counts down from 5',
    (await page.locator('#chip-chime').innerText()).includes('Chime in 5'));
  await game.shot(path.join(SHOTS, 'tower7-1280x720.png'));
  await pressKeys(['1', '1', '1', 's']); // slip lands on the next turn
  check('chime telegraphed before it bites', (await state()).chimeIn === 1
    && (await page.locator('#chip-chime').innerText()).includes('next turn'));
  await pressKeys(['d']); // par-5 bound line, slip included
  check('tower 7 rung at par', (await state()).status === 'won' && (await state()).turns === 5);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  await jsClick('#btn-next');
  await waitIdle();
  check('tower 8 starts', (await state()).level === 8);
  check('tower 8 scramble', (await state()).offsets.join(',') === '4,0,2');
  await game.shot(path.join(SHOTS, 'tower8-1280x720.png'));
  await pressKeys(['1', '1', '1', '2', 'd', 'd']); // par-6 bound line (chime 4)
  check('tower 8 rung at par', (await state()).status === 'won' && (await state()).turns === 6);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  await jsClick('#btn-next');
  await waitIdle();
  check('tower 9 starts', (await state()).level === 9);
  check('tower 9 scramble', (await state()).offsets.join(',') === '1,3,4');
  await game.shot(path.join(SHOTS, 'tower9-1280x720.png'));
  await pressKeys(['1', '1', '1', 's', 's', 'd', 'd']); // par-7 bound line (chime 3)
  check('tower 9 rung at par', (await state()).status === 'won' && (await state()).turns === 7);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  // Towers X–XII (M3): the Lantern Steps, deep night.
  await jsClick('#btn-next');
  await waitIdle();
  check('tower 10 starts', (await state()).level === 10);
  check('tower 10 scramble', (await state()).offsets.join(',') === '5,2,3');
  check('worn chip names the middle tier',
    (await page.locator('#chip-worn').innerText()).includes('middle'));
  await page.keyboard.press('s'); // middle CCW: worn tooth refuses
  check('worn denial names itself live',
    (await page.locator('#toast-text').innerText()).includes('worn tooth'));
  check('worn denial spent no turn', (await state()).turns === 0);
  const denialShown = await page.waitForFunction(() =>
    parseFloat(getComputedStyle(document.querySelector('#toast')).opacity) > 0.9,
    null, { timeout: 8000 }).then(() => true).catch(() => false);
  check('worn denial toast visibly shown', denialShown);
  check('lantern district live', (await state()).district === 'The Lantern Steps',
    (await state()).district);
  await game.shot(path.join(SHOTS, 'tower10-1280x720.png'));
  await pressKeys(['a', '2', '2', '2', '2', '3']); // par-6 bound line (worn middle)
  check('tower 10 rung at par', (await state()).status === 'won' && (await state()).turns === 6);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  await jsClick('#btn-next');
  await waitIdle();
  check('tower 11 starts', (await state()).level === 11);
  check('tower 11 scramble', (await state()).offsets.join(',') === '3,0,1');
  await game.shot(path.join(SHOTS, 'tower11-1280x720.png'));
  await pressKeys(['1', '1', 's', '3', '3', '3']); // par-6 bound line (worn bottom + chime 4)
  check('tower 11 rung at par', (await state()).status === 'won' && (await state()).turns === 6);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });

  await jsClick('#btn-next');
  await waitIdle();
  check('tower 12 starts', (await state()).level === 12);
  check('tower 12 scramble', (await state()).offsets.join(',') === '4,0,3');
  await page.keyboard.press('d'); // top CCW: worn tooth refuses
  check('tower 12 worn denial spent no turn', (await state()).turns === 0);
  await game.shot(path.join(SHOTS, 'tower12-1280x720.png'));
  await pressKeys(['a', '2', '2', '2', '3', '3', '3', '3']); // par-8 bound line (worn top + chime 4)
  check('tower 12 rung at par', (await state()).status === 'won' && (await state()).turns === 8);
  await page.waitForSelector('#screen-complete.open', { timeout: 15000 });
  check('tower 12 rank S', (await page.locator('#complete-rank').innerText()) === 'S');
  check('counterweights banked on all twelve (+36)',
    (await state()).counterweights === 36, (await state()).counterweights);
  check('last tower offers the plaza',
    (await page.locator('#btn-next').innerText()).includes('plaza'));
  check('last tower hides duplicate plaza button',
    await page.evaluate(() =>
      getComputedStyle(document.querySelector('#btn-complete-menu')).display === 'none'));
  await game.shot(path.join(SHOTS, 'complete12-1280x720.png'));
  await jsClick('#btn-next');
  check('plaza return opens menu', await page.locator('#screen-menu.open').count() === 1);
  check('menu tally counts twelve rung',
    (await page.locator('#menu-tally').innerText()).includes('12 of 12'));

  // Freed turn live: Tower IV with a full pouch, Q + solver's
  // decoupled line rings under par and the spend lands.
  await game.goto('?level=4&unlock=1');
  const pouchBefore = (await state()).counterweights;
  await page.keyboard.press('q');
  await pressKeys(['a']); // freed bottom turn: neighbours hold
  check('freed turn leaves neighbours still',
    (await state()).offsets.join(',') === '1,1,4', (await state()).offsets.join(','));
  check('freed turn spent 3 counterweights',
    (await state()).counterweights === pouchBefore - 3
    && (await state()).decoupledUsed === true);
  await page.keyboard.press('u');
  await waitIdle();
  check('undo refunds the freed turn live',
    (await state()).counterweights === pouchBefore
    && (await state()).decoupledUsed === false);

  await game.goto('?level=1&unlock=1');
  await pressKeys(['1', '1', '1', '1', '1', '1', '1']); // spend the whole budget
  check('over-budget state reached', (await state()).status === 'over');
  check('over banner shows', await page.locator('#over-banner:not(.hidden)').count() === 1);
  await game.shot(path.join(SHOTS, 'over-1280x720.png'));
  await page.keyboard.press('1');
  check('budget denial names itself',
    (await page.locator('#toast-text').innerText()).includes('turns are spent'));
  await jsClick('#btn-over-undo');
  await waitIdle();
  check('undo rescues the over tower', (await state()).status === 'playing');

  // Size sweep.
  for (const [w, h, name] of [[2560, 1080, 'gameplay-2560x1080.png'], [1080, 2340, 'gameplay-1080x2340.png']]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(700);
    await game.shot(path.join(SHOTS, name));
    check(`size sweep ${w}x${h} canvas`, await page.locator('#canvas-wrap canvas').count() === 1);
    check(`size sweep ${w}x${h} tier bar on screen`, await page.evaluate(() => {
      const b = document.querySelector('#tier-bar').getBoundingClientRect();
      return b.left >= 0 && b.right <= innerWidth && b.bottom <= innerHeight;
    }));
  }
  await page.setViewportSize({ width: 1280, height: 720 });
  check('no console errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}
process.exit(summary() ? 1 : 0);
