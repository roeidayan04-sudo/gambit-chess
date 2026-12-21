// First screen: Chess.com rating or level -> everything else adapts to it.
import { Chess } from 'chess.js';
import { store } from '../store.js';
import { LEVELS, OPENINGS } from '../data/openings.js';
import { createBoard } from '../board.js';
import { refreshChip } from '../main.js';

export function renderHome(root) {
  const s = store.get();
  root.innerHTML = `
    <section class="home">
      <div class="home-board"><div class="board-wrap" dir="ltr"><div class="cg-host" id="homeBoard"></div></div>
        <p class="caption">הפתיחה האיטלקית: הרץ והפרש מכוונים אל f7, המשבצת שרק המלך שומר עליה.</p></div>
      <div class="home-copy">
        <h1>לומדים פתיחות כמו שמשחקים אותן: על הלוח</h1>
        <p class="lead">כל מהלך מקבל פידבק מיד: מדויק, סביר או טעות, עם הסבר קצר למה. הפתיחות, התרגילים והרמזים מותאמים לדירוג שלכם.</p>
        <form class="rating-form" id="ratingForm">
          <label for="rating">הדירוג שלי ב-Chess.com (רפיד)</label>
          <div class="rating-row">
            <input id="rating" name="rating" type="number" inputmode="numeric" min="100" max="3500" step="1" placeholder="למשל 650" value="${s.rating || ''}" required />
            <button class="btn primary" type="submit">התאימו לי</button>
          </div>
          <p class="form-note" id="ratingNote" aria-live="polite"></p>
        </form>
        <p class="or">או בחרו רמה:</p>
        <ol class="ladder" aria-label="רמות">
          ${LEVELS.map((l) => `
            <li><button class="rung${s.level === l.id ? ' on' : ''}" data-level="${l.id}" type="button">
              <span class="rung-name">${l.name}</span>
              <span class="rung-range" dir="ltr">${l.range}</span>
              <span class="rung-blurb">${l.blurb}</span>
              <span class="rung-count">${OPENINGS.filter((o) => o.level === l.id).length} פתיחות</span>
            </button></li>`).join('')}
        </ol>
      </div>
    </section>`;

  const chess = new Chess();
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'].forEach((m) => chess.move(m));
  const board = createBoard(root.querySelector('#homeBoard'), { orientation: 'w', viewOnly: true });
  board.sync(chess, { lastMove: ['f1', 'c4'], shapes: [{ orig: 'c4', dest: 'f7', brush: 'yellow' }, { orig: 'f3', dest: 'g5', brush: 'blue' }, { orig: 'g5', dest: 'f7', brush: 'blue' }] });

  const go = () => { refreshChip(); location.hash = '#/openings'; };
  root.querySelector('#ratingForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const v = Number(root.querySelector('#rating').value);
    const note = root.querySelector('#ratingNote');
    if (!v || v < 100 || v > 3500) { note.textContent = 'הזינו מספר בין 100 ל-3500.'; return; }
    store.setRating(v);
    const l = LEVELS.find((x) => x.id === store.level());
    note.textContent = `מעולה: רמת ${l.name} (${l.range}).`;
    setTimeout(go, 450);
  });
  root.querySelectorAll('.rung').forEach((b) => b.addEventListener('click', () => { store.setLevel(+b.dataset.level); go(); }));
  return () => board.destroy();
}
