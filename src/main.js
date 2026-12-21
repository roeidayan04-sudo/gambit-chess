import 'chessground/assets/chessground.base.css';
import './style.css';
import { store } from './store.js';
import { LEVELS } from './data/openings.js';
import { renderHome } from './views/home.js';
import { renderOpenings } from './views/openings.js';
import { renderTrainer } from './views/trainer.js';
import { renderPuzzles } from './views/puzzles.js';
import { renderProgress } from './views/progress.js';

const app = document.getElementById('app');
app.innerHTML = `
  <header class="top">
    <a class="brand" href="#/openings" aria-label="גמביט: לעמוד הפתיחות">
      <svg viewBox="0 0 64 64" aria-hidden="true"><g fill="#E6D3AE"><rect x="8" y="8" width="24" height="24"/><rect x="32" y="32" width="24" height="24"/></g><g fill="#A97C52"><rect x="32" y="8" width="24" height="24"/><rect x="8" y="32" width="24" height="24"/></g></svg>
      <span>גמביט</span>
    </a>
    <nav class="tabs" aria-label="ניווט ראשי">
      <a href="#/openings" data-tab="openings"><span class="ico" aria-hidden="true">♘</span>פתיחות</a>
      <a href="#/puzzles" data-tab="puzzles"><span class="ico" aria-hidden="true">?!</span>המהלך הכי טוב</a>
      <a href="#/progress" data-tab="progress"><span class="ico" aria-hidden="true">▤</span>התקדמות</a>
    </nav>
    <a class="rating-chip" href="#/start" id="ratingChip"></a>
  </header>
  <main id="main" tabindex="-1"></main>
  <footer class="foot">
    <p>הלוח: chessground של Lichess. חוקיות המהלכים: chess.js. סטטיסטיקות: מאגר המאסטרים של Lichess. תרגילים: מאגר התרגילים הפתוח של Lichess (CC0). ציורי הכלים: cburnett (CC BY-SA 3.0). הציונים חושבו מראש עם Stockfish.</p>
    <p><a href="https://github.com/roeidayan04-sudo/gambit-chess" target="_blank" rel="noopener">קוד פתוח (GPL-3.0)</a></p>
  </footer>
`;
const main = document.getElementById('main');
let cleanup = null;

export function refreshChip() {
  const s = store.get();
  const chip = document.getElementById('ratingChip');
  const lvl = LEVELS.find((l) => l.id === store.level());
  chip.innerHTML = s.rating
    ? `<span class="lbl">הדירוג שלי</span><b>${s.rating}</b><span class="lvl">${lvl.name}</span>`
    : '<b>בחירת רמה</b>';
  chip.setAttribute('aria-label', s.rating ? `הדירוג שלי ${s.rating}, רמה ${lvl.name}. לשינוי` : 'בחירת רמה');
}

function route() {
  const hash = location.hash.replace(/^#\/?/, '');
  const [page, ...params] = hash.split('/').map(decodeURIComponent);
  if (cleanup) { try { cleanup(); } catch { /* view already gone */ } cleanup = null; }
  main.innerHTML = '';
  window.scrollTo(0, 0);
  const s = store.get();
  let tab = page;
  if (!s.rating && page !== 'start') { location.replace('#/start'); return; }
  switch (page) {
    case 'start': cleanup = renderHome(main); tab = ''; break;
    case 'opening': cleanup = renderTrainer(main, params[0], params[1]); tab = 'openings'; break;
    case 'puzzles': cleanup = renderPuzzles(main, params[0]); break;
    case 'progress': cleanup = renderProgress(main); break;
    default: cleanup = renderOpenings(main); tab = 'openings';
  }
  document.querySelectorAll('.tabs a').forEach((a) => a.setAttribute('aria-current', a.dataset.tab === tab ? 'page' : 'false'));
  refreshChip();
  main.focus({ preventScroll: true });
}

window.addEventListener('hashchange', route);
route();
