// Opening list, ordered around the student's level, plus the "review your mistakes" queue.
import { store } from '../store.js';
import { LEVELS, OPENINGS, openingById } from '../data/openings.js';
import { rich, label } from '../notation.js';

const status = (m, runs) => (!runs ? 'חדש' : m >= 0.99 ? 'שולטים' : m >= 0.5 ? 'יודעים' : 'בלמידה');

function card(o) {
  const m = store.openingMastery(o);
  const runs = o.lines.reduce((s, l) => s + store.line(o.id, l.id).runs, 0);
  const lvl = LEVELS.find((l) => l.id === o.level);
  return `
    <li><a class="op" href="#/opening/${o.id}">
      <span class="side ${o.side}" title="${o.side === 'w' ? 'משחקים בלבן' : 'משחקים בשחור'}" aria-hidden="true"></span>
      <span class="op-main">
        <span class="op-name">${label(o.name)}</span>
        <span class="op-sub"><span class="en" dir="ltr">${o.en}</span><span>${o.side === 'w' ? 'בלבן' : 'בשחור'}, ${o.lines.length} קווים</span></span>
      </span>
      <span class="op-mastery" aria-label="שליטה ${Math.round(m * 100)} אחוז">
        <span class="bar"><span style="width:${Math.round(m * 100)}%"></span></span>
        <span class="st">${status(m, runs)}</span>
      </span>
    </a></li>`;
}

export function renderOpenings(root) {
  const lvl = store.level();
  const L = LEVELS.find((l) => l.id === lvl);
  const mine = OPENINGS.filter((o) => o.level === lvl);
  const below = OPENINGS.filter((o) => o.level < lvl).sort((a, b) => b.level - a.level);
  const above = OPENINGS.filter((o) => o.level > lvl);
  const review = store.get().review.filter((r) => r.kind === 'line').slice(0, 5);

  root.innerHTML = `
    <section class="page">
      <h1>פתיחות לרמה שלכם</h1>
      <p class="lead">רמת ${L.name} (<span dir="ltr">${L.range}</span>): ${L.blurb}</p>
      ${review.length ? `
        <div class="review-box">
          <h2>שווה לחזור על הקווים האלה</h2>
          <ul class="review-list">${review.map((r) => {
            const [oid, lid] = r.ref.split('/');
            const o = openingById[oid]; const line = o?.lines.find((l) => l.id === lid);
            return o && line ? `<li><a href="#/opening/${oid}/${lid}">${label(o.name)}: ${label(line.name)}</a></li>` : '';
          }).join('')}</ul>
        </div>` : ''}
      <h2 class="sec">מומלץ עכשיו</h2>
      <ul class="op-list">${mine.map(card).join('')}</ul>
      ${below.length ? `<h2 class="sec">בסיס מהרמות הקודמות</h2><ul class="op-list">${below.map(card).join('')}</ul>` : ''}
      ${above.length ? `<h2 class="sec">לשלב הבא</h2><ul class="op-list dim">${above.map(card).join('')}</ul>` : ''}
      <aside class="principles">
        <h2>חמשת העקרונות של כל פתיחה</h2>
        <ol>
          <li>${rich('שולטים במרכז: רגלים ל-e4/d4 (או e5/d5), וכלים שמכוונים אל המרכז.')}</li>
          <li>מפתחים קודם פרשים ורצים. כל מהלך מוציא כלי חדש.</li>
          <li>מצריחים מוקדם, בדרך כלל עד המהלך העשירי.</li>
          <li>לא מזיזים את אותו כלי פעמיים, ולא מוציאים את המלכה מוקדם, בלי סיבה טובה.</li>
          <li>לפני כל מהלך שואלים: מה היריב מאיים לעשות?</li>
        </ol>
      </aside>
    </section>`;
  return null;
}
