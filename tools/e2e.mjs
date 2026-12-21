// End-to-end smoke test in a real browser (system Edge/Chrome via playwright-core).
// Usage: npm run build && node tools/e2e.mjs [baseUrl]   (default: starts `vite preview` itself)
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { Chess } from 'chess.js';
import { OPENINGS } from '../src/data/openings.js';

const shots = new URL('./.cache/shots/', import.meta.url);
if (!existsSync(shots)) mkdirSync(shots, { recursive: true });
const browserPath = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync);

let server, base = process.argv[2];
if (!base) {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--port', '4319', '--strictPort'], { stdio: 'pipe' });
  await new Promise((r) => server.stdout.on('data', (d) => /4319/.test(String(d)) && r()));
  base = 'http://localhost:4319/';
}

let fails = 0;
const check = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fails++; };
const browser = await chromium.launch({ executablePath: browserPath, headless: true });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, locale: 'he-IL' });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));

// Click a square on the board (handles orientation).
async function clickSquare(sq, orientation = 'w') {
  const box = await page.locator('cg-board').boundingBox();
  const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1;
  const x = orientation === 'w' ? f : 7 - f, y = orientation === 'w' ? 7 - r : r;
  await page.mouse.click(box.x + (x + 0.5) * box.width / 8, box.y + (y + 0.5) * box.height / 8);
}
const typeMove = async (san) => { await page.fill('#moveInput', san); await page.press('#moveInput', 'Enter'); };
const badge = () => page.locator('#coach .badge').first().textContent({ timeout: 3000 }).catch(() => null);

// 1. Onboarding
await page.goto(base);
await page.waitForSelector('#rating');
check(page.url().includes('#/start'), 'first visit goes to the rating screen');
await page.screenshot({ path: new URL('home-desktop.png', shots).pathname.slice(1) });
await page.fill('#rating', '650');
await page.click('#ratingForm button[type=submit]');
await page.waitForURL(/#\/openings/);
check((await page.textContent('#ratingChip')).includes('650'), 'rating chip shows 650');
check((await page.textContent('main h1')).includes('פתיחות'), 'openings page opens');
check(await page.locator('.op-list').first().locator('.op').count() === OPENINGS.filter((o) => o.level === 2).length, 'level-2 openings are recommended first');
await page.screenshot({ path: new URL('openings.png', shots).pathname.slice(1), fullPage: true });

// 2. Opening trainer: Italian, first line, with a mistake, a reasonable alternative, and board clicks.
await page.goto(base + '#/opening/italian/giuoco');
await page.waitForSelector('cg-board');
await page.uncheck('#arrowsToggle');
await clickSquare('e2'); await clickSquare('e4');           // board click-move
check(await badge() === 'מדויק', 'click-move e2-e4 graded accurate');
await page.waitForTimeout(900);
await typeMove('Bc4');                                        // not the line move (Nf3), engine-OK -> reasonable or mistake
const b2 = await badge();
check(b2 === 'סביר' || b2 === 'טעות', `off-line move Bc4 graded (${b2})`);
await page.waitForTimeout(1700);
await typeMove('Qh5');
await page.waitForTimeout(200);
check(['סביר', 'טעות'].includes(await badge()), 'early queen move gets feedback');
await page.waitForTimeout(1700);
const line = OPENINGS.find((o) => o.id === 'italian').lines[0];
for (let i = 2; i < line.moves.length; i += 2) {
  await typeMove(line.moves[i][0]);
  await page.waitForTimeout(950);
}
await page.waitForTimeout(400);
check((await page.textContent('#coach')).includes('סיימתם את הקו'), 'Italian main line completes');
await page.screenshot({ path: new URL('trainer-done.png', shots).pathname.slice(1) });

// 3. Every line of every opening can be played to the end (typed moves).
for (const o of OPENINGS) for (const l of o.lines) {
  await page.goto(base + `#/opening/${o.id}/${l.id}`);
  await page.waitForSelector('#moveInput');
  await page.waitForTimeout(o.side === 'b' ? 750 : 150);
  const c = new Chess();
  for (let i = 0; i < l.moves.length; i++) {
    if (c.turn() === o.side) { await typeMove(l.moves[i][0]); await page.waitForTimeout(80); }
    else await page.waitForTimeout(720);
    c.move(l.moves[i][0]);
  }
  await page.waitForFunction(() => document.querySelector('#coach')?.textContent.includes('סיימתם את הקו'), null, { timeout: 4000 }).catch(() => {});
  check((await page.textContent('#coach')).includes('סיימתם את הקו'), `line ${o.id}/${l.id} playable to the end`);
}

// 4. Trap feedback: Blackburne Shilling, play Nxe5 -> custom warning.
await page.goto(base + '#/opening/italian/blackburne');
await page.waitForSelector('#moveInput');
for (const m of ['e4', 'Nf3', 'Bc4']) { await typeMove(m); await page.waitForTimeout(800); }
await typeMove('Nxe5');
check(await badge() === 'טעות' && (await page.textContent('#coach')).includes('Qg5'.replace('Q', '♕')), 'trap move Nxe5 explained with Qg5');

// 5. Best-move mode
await page.goto(base + '#/puzzles');
await page.waitForSelector('#pzHead h2');
await page.click('[data-lvl="1"]');
await page.waitForTimeout(200);
check((await page.textContent('#pzHead h2')).includes('f7'), 'level-1 first puzzle is the f7 defence');
await typeMove('Nf6');
check(await badge() === 'טעות' && (await page.textContent('#coach')).includes('#'), 'Nf6?? flagged as allowing mate');
await page.waitForTimeout(1700);
await page.click('#hintBtn');
await page.waitForSelector('square.hint-sq', { timeout: 2000 }).catch(() => {});
check(await page.locator('square.hint-sq').count() === 1, 'hint highlights the piece');
await typeMove('g6');
check(await badge() === 'מדויק', 'g6 accepted');
check(await page.isVisible('#explain'), 'explanation shown after the move');
await page.screenshot({ path: new URL('puzzle.png', shots).pathname.slice(1) });
await page.click('#nextBtn');
await page.waitForTimeout(200);
await page.click('#solveBtn');
await page.waitForTimeout(3000);
check(await page.isVisible('#explain'), 'show-solution plays out and explains');
// a Lichess puzzle
await page.click('[data-lvl="2"]');
await page.click('[data-theme="mate"]');
await page.waitForTimeout(200);
const head = await page.textContent('#pzHead');
check(head.length > 0, `level 2 mate filter has puzzles (${head.slice(0, 40)})`);

// 6. Progress
await page.goto(base + '#/progress');
await page.waitForSelector('.kpis');
check(!(await page.textContent('.kpis')).includes('>0<'), 'progress page renders');
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('gambit-trainer.v1')));
check(stored.rating === 650 && Object.keys(stored.lines).length > 5, 'progress saved to localStorage');
await page.screenshot({ path: new URL('progress.png', shots).pathname.slice(1), fullPage: true });

// 7. Mobile layout
const m = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'he-IL' });
const mp = await m.newPage();
mp.on('pageerror', (e) => errors.push(e.message));
await mp.goto(base);
await mp.evaluate(() => localStorage.setItem('gambit-trainer.v1', JSON.stringify({ rating: 450, level: 1 })));
await mp.reload();
await mp.goto(base + '#/opening/scholar-defense/qh5');
await mp.waitForTimeout(1200);
const bw = (await mp.locator('cg-board').boundingBox()).width;
check(bw >= 380, `board fills the phone width (${Math.round(bw)}px)`);
const overflow = await mp.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
check(!overflow, 'no horizontal overflow on mobile');
await mp.screenshot({ path: new URL('mobile-trainer.png', shots).pathname.slice(1) });
 await mp.evaluate(() => window.scrollTo(0, 700)); await mp.screenshot({ path: new URL('mobile-trainer-2.png', shots).pathname.slice(1) });
 await mp.goto(base + '#/puzzles'); await mp.waitForTimeout(600); await mp.screenshot({ path: new URL('mobile-puzzles.png', shots).pathname.slice(1) });
await mp.goto(base + '#/start');
await mp.waitForTimeout(500);
await mp.screenshot({ path: new URL('mobile-home.png', shots).pathname.slice(1) });

check(errors.length === 0, `no console errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`);
await browser.close();
server?.kill();
console.log(fails ? `${fails} FAILED` : 'ALL PASSED');
process.exit(fails ? 1 : 0);
