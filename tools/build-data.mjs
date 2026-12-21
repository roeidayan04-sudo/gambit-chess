// Builds src/data/book.json (masters stats + engine grades per position) and src/data/puzzles.json
// (curated positions + selected Lichess puzzles), and writes tools/verification-report.md.
// Run: npm run data        (needs network for the Lichess explorer on first run; results are cached)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { cpus } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';
import { masters } from './explorer.mjs';
import { OPENINGS } from '../src/data/openings.js';
import { POSITIONS } from '../src/data/positions.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const DEPTH = 13;
const key = (fen) => fen.split(' ').slice(0, 4).join(' ');
const toMove = (fen) => fen.split(' ')[1];

// ── 1. Collect positions ────────────────────────────────────────────────────
const lineSteps = []; // {opening, line, ply, fen, san, student}
for (const o of OPENINGS) for (const line of o.lines) {
  const c = new Chess();
  line.moves.forEach(([san], ply) => {
    const fen = c.fen();
    const student = toMove(fen) === o.side;
    const mv = c.move(san);
    lineSteps.push({ opening: o, line, ply, fen, san: mv.san, student });
  });
}
const curated = POSITIONS.map((p) => {
  const c = new Chess();
  for (const san of p.from.split(' ')) c.move(san);
  const side = c.turn();
  const steps = [];
  for (const san of p.solution) { const fen = c.fen(); const mv = c.move(san); steps.push({ fen, san: mv.san, student: toMove(fen) === side }); }
  return { p, side, steps };
});

// Lichess puzzles: convert UCI solutions to SAN, keep clean short ones, bucket by level.
const rawPuzzles = existsSync(here('./.cache/lichess-puzzles.json')) ? Object.values(JSON.parse(readFileSync(here('./.cache/lichess-puzzles.json'), 'utf8'))) : [];
const uciMove = (c, u) => c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const levelOfPuzzle = (r) => (r < 1000 ? 1 : r < 1300 ? 2 : r < 1650 ? 3 : 4);
const lichess = [];
for (const z of rawPuzzles) {
  if (z.solution.length > 7 || z.rating > 2100) continue;
  try {
    const c = new Chess(z.fen);
    const startFen = c.fen();
    const sans = z.solution.map((u) => uciMove(c, u).san);
    lichess.push({ ...z, startFen, sans, level: levelOfPuzzle(z.rating), endsInMate: c.isCheckmate() });
  } catch (e) { console.warn('skip puzzle', z.id, e.message); }
}

// ── 2. Masters explorer for every opening position ──────────────────────────
console.log(`Explorer: ${lineSteps.length} line positions`);
const book = {};
for (const s of lineSteps) {
  const k = key(s.fen);
  if (book[k]?.m) continue;
  const st = await masters(s.fen);
  book[k] = { ...(book[k] || {}), n: st.total, m: st.moves.slice(0, 6).map((m) => [m.san, m.share, m.games]) };
}

// ── 3. Stockfish: every student position (lines, curated, first move of Lichess puzzles) ─
const evalFens = new Set();
for (const s of lineSteps) if (s.student) evalFens.add(s.fen);
for (const cp of curated) for (const s of cp.steps) if (s.student) evalFens.add(s.fen);
for (const z of lichess) evalFens.add(z.startFen);

const cacheFile = here('./.cache/evals.json');
const evalCache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
const todo = [...evalFens].filter((f) => !evalCache[`${DEPTH}|${f}`]);
if (todo.length) {
  const workers = Math.max(1, Math.min(cpus().length - 1, 8));
  console.log(`Stockfish: ${todo.length} positions on ${workers} workers (depth ${DEPTH})`);
  const inFile = here('./.cache/todo.json');
  writeFileSync(inFile, JSON.stringify(todo));
  await Promise.all(Array.from({ length: workers }, (_, k) => new Promise((resolve, reject) => {
    const outFile = here(`./.cache/eval-${k}.json`);
    const ch = spawn(process.execPath, [here('./eval-worker.mjs'), inFile, String(k), String(workers), outFile, String(DEPTH)], { stdio: ['ignore', 'inherit', 'inherit'] });
    ch.on('exit', (code) => {
      if (code !== 0) return reject(new Error(`worker ${k} exited ${code}`));
      const res = JSON.parse(readFileSync(outFile, 'utf8'));
      for (const [f, v] of Object.entries(res)) evalCache[`${DEPTH}|${f}`] = v;
      writeFileSync(cacheFile, JSON.stringify(evalCache));
      resolve();
    });
  })));
  console.log();
}

// Grades: loss in centipawns versus the best move, from the mover's point of view, plus the engine's reply.
function grades(fen) {
  const lines = evalCache[`${DEPTH}|${fen}`];
  const best = lines[0].score;
  const c = new Chess(fen);
  const out = {};
  for (const l of lines) {
    const mv = c.move({ from: l.uci.slice(0, 2), to: l.uci.slice(2, 4), promotion: l.uci[4] });
    let reply = null;
    if (l.reply) { try { reply = c.move({ from: l.reply.slice(0, 2), to: l.reply.slice(2, 4), promotion: l.reply[4] }).san; c.undo(); } catch { /* engine pv glitch */ } }
    c.undo();
    const clamp = (s) => Math.max(-1500, Math.min(1500, s));
    const loss = Math.max(0, Math.round(clamp(best) - clamp(l.score)));
    out[mv.san] = reply && loss >= 60 ? [loss, reply] : [loss];
  }
  return { best: Math.round(Math.max(-1500, Math.min(1500, best))), e: out };
}
for (const f of evalFens) { const k = key(f); book[k] = { ...(book[k] || {}), ...grades(f) }; }

// ── 4. Puzzle selection ─────────────────────────────────────────────────────
// Keep Lichess puzzles whose first move is clearly the only winning move or a mate (unambiguous for learners).
const chosen = [];
const perLevel = { 1: 0, 2: 0, 3: 0, 4: 0 };
for (const z of lichess.sort((a, b) => b.plays - a.plays)) {
  const g = grades(z.startFen);
  const second = Object.values(g.e).map((v) => v[0]).sort((a, b) => a - b)[1] ?? 999;
  const firstLoss = g.e[z.sans[0]]?.[0] ?? 999;
  const unique = z.endsInMate ? firstLoss <= 30 : firstLoss <= 30 && second >= 150;
  if (!unique || perLevel[z.level] >= 45) continue;
  perLevel[z.level]++;
  chosen.push({ id: `li-${z.id}`, source: 'lichess', lichessId: z.id, rating: z.rating, level: z.level, fen: z.fen,
    lastMove: z.lastMove, solution: z.sans, themes: z.themes.filter((t) => !['short', 'long', 'veryLong', 'oneMove', 'middlegame', 'endgame', 'master', 'masterVsMaster', 'superGM'].includes(t)) });
}
const puzzles = [
  ...curated.map(({ p, steps }) => {
    const c = new Chess();
    const sans = p.from.split(' ');
    let last = null;
    for (const s of sans) last = c.move(s);
    return { ...p, source: 'curated', fen: c.fen(), lastMove: last.from + last.to, solution: steps.map((s) => s.san) };
  }),
  ...chosen,
];
writeFileSync(here('../src/data/book.json'), JSON.stringify(book));
writeFileSync(here('../src/data/puzzles.json'), JSON.stringify(puzzles));

// ── 5. Verification report ──────────────────────────────────────────────────
const rep = ['# דוח אימות נתונים', '', `נוצר: ${new Date().toISOString()}`, '',
  `עומק Stockfish: ${DEPTH}. "הפסד" = כמה מאיות רגלי המהלך מאבד לעומת המהלך הטוב ביותר. "מאסטרים" = שכיחות המהלך במאגר המאסטרים של Lichess.`, ''];
let flags = 0;
for (const o of OPENINGS) {
  rep.push(`## ${o.name} (${o.en})`, '');
  for (const line of o.lines) {
    rep.push(`### ${line.name}`, '', '| מהלך | צד | מאסטרים | הפסד מנוע | הערה |', '|---|---|---|---|---|');
    for (const s of lineSteps.filter((x) => x.line === line)) {
      const b = book[key(s.fen)];
      const hit = b.m.find((m) => m[0] === s.san);
      const loss = s.student ? b.e[s.san]?.[0] : null;
      let note = '';
      if (s.student && loss > 60) { note = 'בדיקה: הפסד גבוה'; flags++; }
      if (!hit && s.student) note = note || 'לא במאגר (מלכודת/נדיר)';
      rep.push(`| ${Math.floor(s.ply / 2) + 1}${s.ply % 2 ? '...' : '.'} ${s.san} | ${s.student ? 'תלמיד' : 'יריב'} | ${hit ? `${hit[1]}% (${hit[2]})` : '—'} | ${loss ?? ''} | ${note} |`);
    }
    rep.push('');
  }
}
rep.push('## עמדות "המהלך הכי טוב"', '', '| עמדה | מהלך | הפסד מנוע | המהלך הטוב ביותר לפי המנוע |', '|---|---|---|---|');
for (const { p, steps } of curated) for (const s of steps.filter((x) => x.student)) {
  const g = book[key(s.fen)];
  const bestSan = Object.entries(g.e).sort((a, b) => a[1][0] - b[1][0])[0][0];
  const loss = g.e[s.san][0];
  if (loss > 50) flags++;
  rep.push(`| ${p.id} | ${s.san} | ${loss}${loss > 50 ? ' ⚠' : ''} | ${bestSan} |`);
}
rep.push('', `## תרגילי Lichess`, '', `נבחרו ${chosen.length} מתוך ${lichess.length} (רק תרגילים שבהם המהלך הראשון הוא היחיד שזוכה, או מט). לפי רמה: ${JSON.stringify(perLevel)}`, '', `סה"כ אזהרות: ${flags}`);
writeFileSync(here('./verification-report.md'), rep.join('\n'));
console.log(`book: ${Object.keys(book).length} positions, puzzles: ${puzzles.length} (lichess ${chosen.length} ${JSON.stringify(perLevel)}), flags: ${flags}`);
