// Step-by-step opening trainer: the student plays their side, the app plays the opponent and explains both.
import { Chess } from 'chess.js';
import { store } from '../store.js';
import { openingById, OPENINGS } from '../data/openings.js';
import { createBoard, resolveMove } from '../board.js';
import { rich, moveHtml, moveNumber, label } from '../notation.js';
import { bookAt, judgeAlternative, lossText, hintFor } from '../coach.js';

const SIDE = { w: 'לבן', b: 'שחור' };
const GRADE = { acc: 'מדויק', ok: 'סביר', bad: 'טעות' };

export function renderTrainer(root, openingId, lineId) {
  const o = openingById[openingId];
  if (!o) { location.replace('#/openings'); return null; }
  let lineIdx = Math.max(0, o.lines.findIndex((l) => l.id === lineId));
  // Start with the first line not yet mastered, unless a line was requested.
  if (!lineId) { const i = o.lines.findIndex((l) => store.lineMastery(o.id, l.id) < 0.99); lineIdx = i < 0 ? 0 : i; }

  root.innerHTML = `
    <section class="trainer">
      <div class="board-col">
        <div class="board-wrap" dir="ltr"><div class="cg-host" id="board"></div></div>
        <div class="board-foot">
          <div class="steps" aria-hidden="true"><span id="stepBar"></span></div>
          <form class="type-move" id="typeMove" autocomplete="off">
            <label for="moveInput">הקלדת מהלך</label>
            <input id="moveInput" dir="ltr" placeholder="Nf3" spellcheck="false" />
            <button class="btn ghost small" type="submit">שחק</button>
          </form>
        </div>
      </div>
      <div class="panel">
        <a class="back" href="#/openings">כל הפתיחות</a>
        <h1 class="op-title">${label(o.name)}</h1>
        <p class="op-meta"><span>משחקים ב<b>${SIDE[o.side]}</b></span> <span class="en" dir="ltr">${o.en}</span></p>
        <div class="lines" role="tablist" aria-label="קווים בפתיחה">
          ${o.lines.map((l, i) => `<button role="tab" class="chip" data-i="${i}" aria-selected="${i === lineIdx}">${label(l.name)}<span class="dot m${Math.round(store.lineMastery(o.id, l.id) * 3)}" aria-hidden="true"></span></button>`).join('')}
        </div>
        <div class="coach" id="coach" aria-live="polite"></div>
        <div class="opp" id="opp" aria-live="polite"></div>
        <div class="controls">
          <button class="btn" id="hintBtn" type="button">רמז</button>
          <button class="btn ghost" id="restartBtn" type="button">מההתחלה</button>
          <label class="toggle"><input type="checkbox" id="arrowsToggle" ${store.arrows() ? 'checked' : ''}/><span>חץ למהלך הבא</span></label>
        </div>
        <h2 class="sheet-title">מהלכי הקו</h2>
        <ol class="sheet" id="sheet" dir="ltr"></ol>
        <details class="about">
          <summary>על הפתיחה: רעיונות וטעויות נפוצות</summary>
          <p>${rich(o.summary)}</p>
          <h3>רעיונות מרכזיים</h3><ul>${o.ideas.map((t) => `<li>${rich(t)}</li>`).join('')}</ul>
          <h3>טעויות ומלכודות</h3><ul>${o.mistakes.map((t) => `<li>${rich(t)}</li>`).join('')}</ul>
        </details>
      </div>
    </section>`;

  const $ = (s) => root.querySelector(s);
  const chess = new Chess();
  const board = createBoard($('#board'), { orientation: o.side, onMove: (from, to) => studentMove(from, to) });
  let line, ply, mistakes, assisted, triesHere, hintStage, lastMove, grades, timers = [], alive = true, busy = false;

  const later = (fn, ms) => { const t = setTimeout(() => alive && fn(), ms); timers.push(t); };
  const expected = () => line.moves[ply];
  const expectedObj = () => new Chess(chess.fen()).move(expected()[0]);
  const studentTurn = () => ply < line.moves.length && chess.turn() === o.side;

  function arrowShapes() {
    if (!studentTurn()) return [];
    if (store.arrows() || hintStage >= 2) { const m = expectedObj(); return [{ orig: m.from, dest: m.to, brush: 'hint' }]; }
    return [];
  }
  function draw(interactive, extraShapes = [], custom) {
    board.sync(chess, { lastMove, interactive, shapes: [...arrowShapes(), ...extraShapes], custom });
  }
  function coach(kind, html) {
    $('#coach').innerHTML = kind
      ? `<div class="fb ${kind}"><span class="badge">${GRADE[kind]}</span><div>${html}</div></div>`
      : `<div class="fb prompt">${html}</div>`;
  }
  function renderSheet() {
    const rows = [];
    line.moves.forEach(([san], i) => {
      const n = moveNumber(i);
      if (i % 2 === 0) rows.push({ n, w: null, b: null });
      const cell = i < ply ? `<span class="pl ${grades[i] || ''}${i === ply - 1 ? ' cur' : ''}">${moveHtml(san)}</span>` : '<span class="pl todo">…</span>';
      rows[rows.length - 1][i % 2 === 0 ? 'w' : 'b'] = cell;
    });
    $('#sheet').innerHTML = rows.map((r) => `<li><span class="n">${r.n}.</span>${r.w || ''}${r.b || ''}</li>`).join('');
    $('#stepBar').style.width = `${Math.round((ply / line.moves.length) * 100)}%`;
  }

  function start(i) {
    lineIdx = i; line = o.lines[i];
    root.querySelectorAll('.lines .chip').forEach((c) => c.setAttribute('aria-selected', String(+c.dataset.i === i)));
    history.replaceState(null, '', `#/opening/${o.id}/${line.id}`);
    timers.forEach(clearTimeout); timers = []; busy = false;
    chess.reset(); ply = 0; mistakes = 0; assisted = store.arrows(); lastMove = undefined; grades = [];
    $('#opp').innerHTML = '';
    coach(null, o.side === 'w' ? `<p>משחקים בלבן. ${rich('המהלך הראשון שלכם: מה מתחילים?')}</p>` : '<p>משחקים בשחור. לבן פותח...</p>');
    renderSheet(); draw(false);
    next();
  }

  function next() {
    renderSheet();
    if (ply >= line.moves.length) return finish();
    if (studentTurn()) { hintStage = 0; triesHere = 0; $('#hintBtn').textContent = 'רמז'; draw(true); return; }
    // Opponent's move, with its idea and how often masters play it.
    draw(false);
    later(() => {
      const fen = chess.fen();
      const [san, note] = expected();
      const mv = chess.move(san);
      lastMove = [mv.from, mv.to]; grades[ply] = 'opp'; ply++;
      const b = bookAt(fen);
      const hit = b?.m?.find((m) => m[0] === mv.san);
      const others = (b?.m || []).filter((m) => m[0] !== mv.san && m[1] >= 3).slice(0, 3);
      $('#opp').innerHTML = `
        <div class="opp-card">
          <p class="opp-head">${SIDE[mv.color]} שיחק ${moveHtml(mv.san)}</p>
          <p>${rich(note)}</p>
          ${hit && b.n >= 50 ? `<p class="stat">במאגר המאסטרים של Lichess: ${hit[1]}% מהמשחקים.${others.length ? ` תגובות נפוצות אחרות: ${others.map((m) => `${moveHtml(m[0])} ${m[1]}%`).join(', ')}.` : ''}</p>`
            : `<p class="stat">מהלך נדיר אצל מאסטרים, אבל נפוץ ברמות נמוכות. בדיוק בגלל זה כדאי להכיר אותו.</p>`}
        </div>`;
      if (ply < line.moves.length) coach(null, '<p>תורכם. מה המהלך הנכון עכשיו?</p>');
      next();
    }, ply === 0 ? 500 : 650);
  }

  function studentMove(from, to) {
    if (!studentTurn()) return;
    const exp = expected();
    const mv = resolveMove(chess, from, to, exp[0]);
    if (!mv) { draw(true); return; }
    play(mv.san);
  }

  function play(san) {
    if (busy || !studentTurn()) return;
    const exp = expected();
    const fen = chess.fen();
    if (san === exp[0]) {
      const mv = chess.move(san);
      lastMove = [mv.from, mv.to];
      if (!grades[ply]) grades[ply] = triesHere ? 'retry' : 'acc';
      ply++;
      coach('acc', `<p>${moveHtml(mv.san)} ${rich(exp[1])}</p>`);
      $('#opp').innerHTML = '';
      draw(false);
      return next();
    }
    // Not the taught move: reasonable alternative or a mistake?
    const custom = exp[2]?.[san];
    const j = judgeAlternative(fen, san);
    const tmp = new Chess(fen);
    const mv = tmp.move(san);
    let shapes = [];
    if (!custom && j.verdict === 'ok') {
      const why = j.why === 'masters' ? `מאסטרים משחקים אותו ב-${j.share}% מהמשחקים.` : 'גם לפי המנוע זה מהלך טוב.';
      coach('ok', `<p>${moveHtml(san)} הוא מהלך סביר: ${why} בקו הזה לומדים את ${moveHtml(exp[0])}. נסו אותו.</p>`);
      hintStage = Math.max(hintStage, 2);
    } else {
      mistakes++; triesHere++;
      grades[ply] = 'bad';
      store.addReview('line', `${o.id}/${line.id}`, ply);
      coach('bad', `<p>${moveHtml(san)}: ${rich(custom || lossText(j.loss, j.reply))}</p>${triesHere >= 2 ? `<p>המהלך הנכון מסומן בחץ: ${moveHtml(exp[0])}.</p>` : '<p>נסו שוב.</p>'}`);
      if (j.reply) { try { const r = tmp.move(j.reply); shapes = [{ orig: r.from, dest: r.to, brush: 'red' }]; tmp.undo(); } catch { /* reply not legal here */ } }
      if (triesHere >= 2) { hintStage = 2; assisted = true; }
    }
    // Show the attempted move for a moment, then take it back.
    chess.move(san);
    board.sync(chess, { lastMove: [mv.from, mv.to], interactive: false, shapes });
    busy = true;
    later(() => { chess.undo(); busy = false; draw(true); }, j.verdict === 'ok' && !custom ? 900 : 1500);
  }

  function finish() {
    const clean = mistakes === 0 && !assisted;
    const rec = store.finishLine(o.id, line.id, clean ? 0 : Math.max(1, mistakes));
    const m = store.lineMastery(o.id, line.id);
    const nextLine = (lineIdx + 1) % o.lines.length;
    const nextOpening = OPENINGS[(OPENINGS.indexOf(o) + 1) % OPENINGS.length];
    coach(clean ? 'acc' : mistakes ? 'bad' : 'ok', `
      <p><b>סיימתם את הקו.</b> ${mistakes ? `טעויות: ${mistakes}.` : 'בלי טעויות.'} ${assisted && !mistakes ? 'השתמשתם בחצים או ברמז, אז הפעם זה לא נספר כריצה נקייה. נסו שוב בלי חצים.' : ''}</p>
      ${line.outro ? `<p>${rich(line.outro)}</p>` : ''}
      <p class="stat">שליטה בקו: ${Math.round(m * 100)}% (ריצות נקיות: ${rec.clean}, רצף: ${rec.streak})</p>
      <div class="row">
        <button class="btn primary" id="againBtn" type="button">שוב את הקו</button>
        ${o.lines.length > 1 ? `<button class="btn" id="nextLineBtn" type="button">לקו הבא</button>` : `<a class="btn" href="#/opening/${nextOpening.id}">לפתיחה הבאה</a>`}
      </div>`);
    $('#againBtn').onclick = () => start(lineIdx);
    const nb = $('#nextLineBtn'); if (nb) nb.onclick = () => start(nextLine);
    const dot = root.querySelector(`.lines .chip[data-i="${lineIdx}"] .dot`);
    if (dot) dot.className = `dot m${Math.round(m * 3)}`;
    draw(false);
  }

  // Controls
  $('#hintBtn').onclick = () => {
    if (!studentTurn()) return;
    const m = expectedObj();
    hintStage++; assisted = true;
    if (hintStage === 1) {
      coach(null, `<p>${rich(hintFor(m))}</p>`);
      draw(true, [], new Map([[m.from, 'hint-sq']]));
      $('#hintBtn').textContent = 'הראו לי את המהלך';
    } else {
      coach(null, `<p>המהלך הוא ${moveHtml(m.san)}. בצעו אותו על הלוח.</p>`);
      draw(true);
    }
  };
  $('#restartBtn').onclick = () => start(lineIdx);
  $('#arrowsToggle').onchange = (e) => { store.setArrows(e.target.checked); if (e.target.checked) assisted = true; draw(studentTurn()); };
  root.querySelectorAll('.lines .chip').forEach((c) => c.addEventListener('click', () => start(+c.dataset.i)));
  $('#typeMove').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#moveInput');
    const raw = input.value.trim();
    if (!raw || !studentTurn()) return;
    try { const mv = new Chess(chess.fen()).move(raw, { strict: false }); input.value = ''; play(mv.san); }
    catch { coach(null, `<p>"${raw.replace(/[<>&"]/g, '')}" לא מהלך חוקי כאן. כתבו בסימון אלגברי, למשל Nf3, e4, O-O.</p>`); }
  });

  start(lineIdx);
  return () => { alive = false; timers.forEach(clearTimeout); board.destroy(); };
}
