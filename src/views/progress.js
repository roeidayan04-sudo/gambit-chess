// Local progress: mastery per opening line, puzzle record, review queue, rating/level settings.
import { store } from '../store.js';
import { LEVELS, OPENINGS, openingById } from '../data/openings.js';
import PUZZLES from '../data/puzzles.json';
import { refreshChip } from '../main.js';
import { label } from '../notation.js';

export function renderProgress(root) {
  const draw = () => {
    const s = store.get();
    const lines = OPENINGS.flatMap((o) => o.lines.map((l) => ({ o, l, m: store.lineMastery(o.id, l.id), r: store.line(o.id, l.id) })));
    const mastered = lines.filter((x) => x.m >= 0.99).length;
    const started = lines.filter((x) => x.r.runs).length;
    const solved = Object.values(s.puzzles).filter((p) => p.solved).length;
    const firstTry = Object.values(s.puzzles).filter((p) => p.firstTry).length;
    const review = s.review.slice(0, 12);
    const pzById = Object.fromEntries(PUZZLES.map((p) => [p.id, p]));

    root.innerHTML = `
      <section class="page progress">
        <h1>ההתקדמות שלי</h1>
        <p class="lead">הכול נשמר רק בדפדפן הזה, ולא נשלח לשום מקום.</p>
        <div class="kpis">
          <div><b>${mastered}</b><span>קווים בשליטה מלאה מתוך ${lines.length}</span></div>
          <div><b>${started}</b><span>קווים שהתחלתם</span></div>
          <div><b>${solved}</b><span>תרגילים שנפתרו (${firstTry} בניסיון ראשון)</span></div>
          <div><b>${s.bestPuzzleStreak}</b><span>שיא רצף בתרגילים</span></div>
        </div>

        <h2 class="sec">לחזור עליהם</h2>
        ${review.length ? `<ul class="review-list wide">${review.map((r) => {
          if (r.kind === 'line') {
            const [oid, lid] = r.ref.split('/'); const o = openingById[oid]; const l = o?.lines.find((x) => x.id === lid);
            return o && l ? `<li><a href="#/opening/${oid}/${lid}"><span class="tag">פתיחה</span>${label(o.name)}: ${label(l.name)}</a></li>` : '';
          }
          const p = pzById[r.ref];
          return p ? `<li><a href="#/puzzles/${p.id}"><span class="tag">תרגיל</span>${p.title || 'תרגיל ממשחק אמיתי'}</a></li>` : '';
        }).join('')}</ul>` : '<p class="empty">אין כרגע מה לחזור עליו. טעויות בפתיחות ובתרגילים יופיעו כאן, כדי שתחזרו עליהן.</p>'}

        <h2 class="sec">שליטה בפתיחות</h2>
        <div class="mastery-table">
          ${OPENINGS.map((o) => `
            <div class="mt-row">
              <a class="mt-name" href="#/opening/${o.id}">${label(o.name)}<span class="en" dir="ltr">${o.en}</span></a>
              <ul class="mt-lines">${o.lines.map((l) => {
                const m = store.lineMastery(o.id, l.id); const r = store.line(o.id, l.id);
                return `<li><a href="#/opening/${o.id}/${l.id}"><span class="bar"><span style="width:${Math.round(m * 100)}%"></span></span><span class="ln">${label(l.name)}</span><span class="num">${r.runs ? `${r.clean}/${r.runs} נקיות` : 'עוד לא'}</span></a></li>`;
              }).join('')}</ul>
            </div>`).join('')}
        </div>

        <h2 class="sec">רמה ודירוג</h2>
        <form class="rating-form inline" id="ratingForm">
          <label for="rating">הדירוג שלי ב-Chess.com</label>
          <div class="rating-row">
            <input id="rating" type="number" inputmode="numeric" min="100" max="3500" value="${s.rating || ''}" />
            <button class="btn" type="submit">עדכון</button>
          </div>
          <p class="form-note" aria-live="polite" id="ratingNote">רמה נוכחית: ${LEVELS.find((l) => l.id === store.level()).name}</p>
        </form>
        <div class="danger">
          <button class="btn ghost" id="resetBtn" type="button">איפוס כל ההתקדמות</button>
        </div>
      </section>`;

    root.querySelector('#ratingForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const v = Number(root.querySelector('#rating').value);
      if (!v || v < 100 || v > 3500) { root.querySelector('#ratingNote').textContent = 'הזינו מספר בין 100 ל-3500.'; return; }
      store.setRating(v); refreshChip(); draw();
    });
    root.querySelector('#resetBtn').addEventListener('click', () => {
      if (confirm('למחוק את כל ההתקדמות והדירוג מהדפדפן הזה?')) { store.reset(); location.hash = '#/start'; }
    });
  };
  draw();
  return null;
}
