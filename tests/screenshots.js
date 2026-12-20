// The Clockmender's Rings v1.0.0 — capture menu + active-play
// shots into docs/screenshots/ for README + eye inspection:
// every tower, a motion sequence (approach -> turn -> aftermath),
// the rung-true and over-budget states, size sweep, fps evidence.
import { launchGame } from './browser-harness.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SHOTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../docs/screenshots');
const game = await launchGame({ width: 1280, height: 720 });
try {
  await game.goto();
  await game.page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
    await game.goto(`?level=${n}&unlock=1`);
    await game.page.waitForTimeout(800);
    await game.shot(path.join(SHOTS, n === 1 ? 'gameplay-1280x720.png' : `tower${n}-1280x720.png`));
  }
  // hover state: pointer over the middle tier shows ring + chevrons
  await game.goto('?level=1&unlock=1');
  await game.page.waitForTimeout(600);
  await game.page.mouse.move(640, 360);
  await game.page.waitForTimeout(350);
  await game.shot(path.join(SHOTS, 'hover-1280x720.png'));
  // motion sequence: anticipation -> gear turn -> aftermath
  await game.shot(path.join(SHOTS, 'motion-1-approach.png'));
  await game.page.keyboard.press('2');
  await game.page.waitForTimeout(190);
  await game.shot(path.join(SHOTS, 'motion-2-turn.png'));
  await game.page.waitForTimeout(650);
  await game.shot(path.join(SHOTS, 'motion-3-aftermath.png'));
  // rung true: Tower I solver line, complete panel + wax seal
  await game.goto('?level=1&unlock=1');
  await game.page.waitForTimeout(500);
  for (const k of ['2', '3', '3', '3']) {
    await game.page.keyboard.press(k);
    await game.page.waitForFunction(() => !window.__rings.animating(), null, { timeout: 20000 });
  }
  await game.page.waitForTimeout(2800);
  await game.shot(path.join(SHOTS, 'complete-1280x720.png'));
  // over budget: burn turns on the bottom tier until spent
  await game.goto('?level=1&unlock=1');
  await game.page.waitForTimeout(500);
  for (let i = 0; i < 7; i++) {
    await game.page.keyboard.press('1');
    await game.page.waitForFunction(() => !window.__rings.animating(), null, { timeout: 20000 });
  }
  await game.page.waitForTimeout(500);
  await game.shot(path.join(SHOTS, 'over-1280x720.png'));
  // size sweep
  await game.page.setViewportSize({ width: 2560, height: 1080 });
  await game.goto('?level=12&unlock=1');
  await game.page.waitForTimeout(800);
  await game.shot(path.join(SHOTS, 'gameplay-2560x1080.png'));
  await game.page.setViewportSize({ width: 1080, height: 2340 });
  await game.goto('?level=12&unlock=1');
  await game.page.waitForTimeout(800);
  await game.shot(path.join(SHOTS, 'gameplay-1080x2340.png'));
  const fps = await game.page.evaluate(() => window.__rings.fps());
  const calls = await game.page.evaluate(() => window.__rings.drawCalls());
  console.log(`screenshots: done, errors=${game.errors.length}, headless fps=${fps}, drawCalls=${calls}`);
} finally { await game.close(); }
