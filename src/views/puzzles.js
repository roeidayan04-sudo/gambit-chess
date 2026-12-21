// "What's the best move now?" — curated opening positions + real Lichess puzzles, filtered by level and theme.
import { Chess } from 'chess.js';
import { store } from '../store.js';
import { LEVELS } from '../data/openings.js';
import PUZZLES from '../data/puzzles.json';
import { createBoard, resolveMove, uciToSquares } from '../board.js';
import { rich, moveHtml } from '../notation.js';
import { bookAt, lossText, hintFor, describeMove, THEMES, themeName, FILTER_THEMES, matchesTheme } from '../coach.js';

const SIDE = { w: 'לבן', b: 'שחור' };
const GRADE = { acc: 'מדויק', ok: 'סביר', bad: 'טעות' };

export function renderPuzzles(root, wantedId) {
  let lvl = store.level();
  let theme = 'all';
  const wanted = PUZZLES.find((p) => p.id === wantedId);
  if (wanted) lvl = wanted.level;

  root.innerHTML = `
    <section class="trainer puzzles">
      <div class="board-col">
        <div class="board-wrap" dir="ltr"><div class="cg-host" id="board"></div></div>
        <div class="board-foot">
          <p class="to-move" id="toMove"></p>
          <form class="type-move" id="typeMove" autocomplete="off">
            <label for="moveInput">הקלדת מהלך</label>
            <input id="moveInput" dir="ltr" placeholder="Nf3" spellcheck="false" />
            <button class="btn ghost small" type="submit">שחק</button>
          </form>
        </div>
      </div>
      <div class="panel">
        <h1 class="op-title">מה המהלך הכי טוב עכשיו?</h1>
        <div class="filters">
          <div class="chips" role="group" aria-label="רמה">
            ${LEVELS.map((l) => `<button class="chip" data-lvl="${l.id}" aria-pressed="${l.id === lvl}">${l.name}</button>`).join('')}
          </div>
          <div class="chips small" role="group" aria-label="נושא">
            <button class="chip" data-theme="all" aria-pressed="true">הכול</button>
            ${FILTER_THEMES.map((t) => `<button class="chip" data-theme="${t}" aria-pressed="false">${THEMES[t][0]}</button>`).join('')}
          </div>
        </div>
        <div class="pz-head" id="pzHead"></div>
        <div class="coach" id="coach" aria-live="polite"></div>
        <div class="controls">
          <button class="btn" id="hintBtn" type="button">רמז</button>
          <button class="btn" id="explainBtn" type="button" disabled>הסבר</button>
          <button class="btn ghost" id="solveBtn" type="button">הצגת הפתרון</button>
          <button class="btn primary" id="nextBtn" type="button">לתרגיל הבא</button>
        </div>
        <div class="explain" id="explain" hidden></div>
        <div class="pz-stats" id="stats"></div>
      </div>
    </section>`;

  const $ = (s) => root.querySelector(s);
  const board = createBoard($('#board'), { onMove: (f, t) => onMove(f, t) });
  let pool = [], cur, chess, side, k, mistakes, hintStage, done, revealed, lastMove, busy, timers = [], alive = true;
  const later = (fn, ms) => { const t = setTimeout(() => alive && fn(), ms); timers.push(t); };

  function buildPool() {
    pool = PUZZLES.filter((p) => p.level === lvl && (theme === 'all' || matchesTheme(p, theme)))
      .sort((a, b) => (a.source === b.source ? (a.rating || 0) - (b.rating || 0) : a.source === 'curated' ? -1 : 1));
  }
  function pickNext(afterId) {
    if (!pool.length) return null;
    const st = store.get().puzzles;
    const start = afterId ? pool.findIndex((p) => p.id === afterId) + 1 : 0;
    for (let i = 0; i < pool.length; i++) { const p = pool[(start + i) % pool.length]; if (!st[p.id]?.solved) return p; }
    return pool[start % pool.length];
  }
  function stats() {
    const s = store.get();
    const solved = pool.filter((p) => s.puzzles[p.id]?.solved).length;
    $('#stats').innerHTML = `
      <span><b>${solved}/${pool.length}</b> נפתרו ברמה ובנושא האלה</span>
      <span><b>${s.puzzleStreak}</b> ברצף בניסיון ראשון</span>
      <span><b>${s.bestPuzzleStreak}</b> השיא שלכם</span>`;
  }
  function coach(kind, html) {
    $('#coach').innerHTML = kind ? `<div class="fb ${kind}"><span class="badge">${GRADE[kind]}</span><div>${html}</div></div>` : `<div class="fb prompt">${html}</div>`;
  }
  const expectedObj = () => new Chess(chess.fen()).move(cur.solution[k]);
  const myTurn = () => !done && chess.turn() === side && k < cur.solution.length;
  function draw(interactive, extra = [], custom) {
    const shapes = [...extra];
    if (hintStage >= 2 && myTurn()) { const m = expectedObj(); shapes.push({ orig: m.from, dest: m.to, brush: 'hint' }); }
    board.sync(chess, { lastMove, interactive, shapes, custom });
  }

  function load(p) {
    timers.forEach(clearTimeout); timers = [];
    cur = p; busy = false;
    $('#explain').hidden = true; $('#explainBtn').disabled = true;
    $('#hintBtn').textContent = 'רמז';
    if (!p) {
      $('#pzHead').innerHTML = '';
      coach(null, '<p>אין עדיין תרגילים בשילוב הזה. בחרו נושא אחר או רמה אחרת.</p>');
      board.sync(new Chess(), { interactive: false }); $('#toMove').textContent = ''; stats(); return;
    }
    chess = new Chess(p.fen); side = chess.turn(); k = 0; mistakes = 0; hintStage = 0; done = false; revealed = false;
    lastMove = uciToSquares(p.lastMove);
    board.orient(side);
    const tags = (p.themes || []).map(themeName).filter(Boolean).slice(0, 3);
    $('#pzHead').innerHTML = p.source === 'curated'
      ? `<h2>${p.title}</h2><p class="tags">${tags.map((t) => `<span class="tag">${t}</span>`).join('')}</p>`
      : `<h2>תרגיל ממשחק אמיתי</h2><p class="tags">${tags.map((t) => `<span class="tag">${t}</span>`).join('')}<span class="tag plain">דירוג תרגיל ${p.rating}</span></p>`;
    $('#toMove').innerHTML = `תורכם: <b>${SIDE[side]}</b>`;
    coach(null, `<p>${SIDE[side]} משחק. מצאו את המהלך הכי טוב.${cur.solution.length > 1 ? ' (יש כאן רצף של כמה מהלכים)' : ''}</p>`);
    draw(true); stats();
    history.replaceState(null, '', `#/puzzles/${p.id}`);
  }

  function onMove(from, to) {
    if (!myTurn() || busy) return;
    const mv = resolveMove(chess, from, to, cur.solution[k]);
    if (!mv) { draw(true); return; }
    attempt(mv.san);
  }

  function attempt(san) {
    if (!myTurn() || busy) return;
    const fen = chess.fen();
    const exp = cur.solution[k];
    const tmp = new Chess(fen); const mv = tmp.move(san);
    const mates = tmp.isCheckmate();
    $('#explainBtn').disabled = false;
    if (san === exp || mates) {
      chess.move(san); lastMove = [mv.from, mv.to]; k++;
      const last = k >= cur.solution.length || mates;
      coach('acc', `<p>${moveHtml(san)} ${mates ? 'מט!' : last ? 'בדיוק.' : 'נכון. המשיכו.'} ${cur.source === 'lichess' && !mates ? describeMove(mv) + '.' : ''}</p>`);
      if (last) return solved();
      draw(false);
      busy = true;
      later(() => {
        const r = chess.move(cur.solution[k]); lastMove = [r.from, r.to]; k++; busy = false; hintStage = 0;
        coach(null, `<p>היריב ענה ${moveHtml(r.san)}. מה עכשיו?</p>`);
        draw(true);
      }, 650);
      return;
    }
    // Wrong or second-best.
    const g = k === 0 ? bookAt(fen)?.e?.[san] : null;
    const loss = g ? g[0] : null;
    if (k === 0 && cur.source === 'curated' && loss !== null && loss <= 25) {
      chess.move(san); lastMove = [mv.from, mv.to];
      coach('acc', `<p>${moveHtml(san)} גם הוא מהלך מצוין לפי המנוע. המהלך שתכננו כאן: ${moveHtml(exp)}.</p>`);
      return solved();
    }
    let shapes = [];
    if (k === 0 && loss !== null && loss <= 80 && !cur.wrong?.[san]) {
      coach('ok', `<p>${moveHtml(san)} מהלך סביר, אבל יש טוב יותר. נסו למצוא אותו.</p>`);
    } else {
      mistakes++;
      const custom = k === 0 ? cur.wrong?.[san] : null;
      coach('bad', `<p>${moveHtml(san)}: ${rich(custom || (loss !== null ? lossText(loss, g[1]) : 'זה לא המהלך המדויק כאן.'))}</p><p>נסו שוב.</p>`);
      if (g?.[1]) { try { const r = tmp.move(g[1]); shapes = [{ orig: r.from, dest: r.to, brush: 'red' }]; } catch { /* no reply */ } }
      if (mistakes >= 2 && hintStage < 1) hintStage = 1;
      if (mistakes >= 3) hintStage = 2;
    }
    chess.move(san);
    board.sync(chess, { lastMove: [mv.from, mv.to], interactive: false, shapes });
    busy = true;
    later(() => {
      chess.undo(); busy = false;
      const custom = hintStage === 1 ? new Map([[expectedObj().from, 'hint-sq']]) : undefined;
      draw(true, [], custom);
    }, 1500);
  }

  function solved() {
    done = true;
    store.puzzleResult(cur.id, !revealed, revealed ? mistakes + 1 : mistakes + (hintStage ? 1 : 0));
    draw(false);
    showExplain();
    stats();
  }

  function showExplain() {
    const el = $('#explain');
    let html;
    if (cur.source === 'curated') html = `<p>${rich(cur.explain)}</p>`;
    else {
      const c = new Chess(cur.fen);
      const steps = cur.solution.map((san) => { const m = c.move(san); return `<li>${moveHtml(m.san)} ${m.color === side ? describeMove(m) : 'היריב עונה'}</li>`; });
      const th = (cur.themes || []).map((t) => THEMES[t]).filter((x) => x && x[1]).slice(0, 2);
      html = `${th.map(([n, d]) => `<p><b>${n}:</b> ${d}</p>`).join('')}<ol class="sol">${steps.join('')}</ol>
        <p class="src">התרגיל לקוח ממשחק אמיתי במאגר התרגילים הפתוח של Lichess. <a href="https://lichess.org/training/${cur.lichessId}" target="_blank" rel="noopener">לתרגיל המקורי</a></p>`;
    }
    el.innerHTML = `<h3>הסבר</h3>${html}`;
    el.hidden = false;
  }

  $('#hintBtn').onclick = () => {
    if (!myTurn() || busy) return;
    hintStage++;
    const m = expectedObj();
    if (hintStage === 1) {
      const text = k === 0 && cur.hint ? cur.hint : k === 0 && cur.themes?.length ? `${(cur.themes.map((t) => THEMES[t]).find((x) => x && x[1]) || ['', hintFor(m)])[1]} ${hintFor(m)}` : hintFor(m);
      coach(null, `<p>${rich(text)}</p>`);
      draw(true, [], new Map([[m.from, 'hint-sq']]));
      $('#hintBtn').textContent = 'הראו לי את המהלך';
    } else {
      coach(null, `<p>המהלך: ${moveHtml(m.san)}.</p>`);
      draw(true);
    }
  };
  $('#explainBtn').onclick = showExplain;
  $('#solveBtn').onclick = () => {
    if (done || busy || !cur) return;
    revealed = true; busy = true;
    const step = () => {
      if (k >= cur.solution.length) { busy = false; coach(null, '<p>זה הפתרון. נסו את התרגיל הבא, ובהמשך נחזור לתרגיל הזה.</p>'); return solved(); }
      const m = chess.move(cur.solution[k]); lastMove = [m.from, m.to]; k++;
      board.sync(chess, { lastMove, interactive: false });
      later(step, 750);
    };
    step();
  };
  $('#nextBtn').onclick = () => load(pickNext(cur?.id));
  root.querySelectorAll('[data-lvl]').forEach((b) => b.addEventListener('click', () => {
    lvl = +b.dataset.lvl; root.querySelectorAll('[data-lvl]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    buildPool(); load(pickNext());
  }));
  root.querySelectorAll('[data-theme]').forEach((b) => b.addEventListener('click', () => {
    theme = b.dataset.theme; root.querySelectorAll('[data-theme]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    buildPool(); load(pickNext());
  }));
  $('#typeMove').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#moveInput'); const raw = input.value.trim();
    if (!raw || !myTurn()) return;
    try { const mv = new Chess(chess.fen()).move(raw, { strict: false }); input.value = ''; attempt(mv.san); }
    catch { coach(null, `<p>"${raw.replace(/[<>&"]/g, '')}" לא מהלך חוקי כאן. כתבו בסימון אלגברי, למשל Nf3, e4, O-O.</p>`); }
  });

  buildPool();
  load(wanted || pickNext());
  return () => { alive = false; timers.forEach(clearTimeout); board.destroy(); };
}
