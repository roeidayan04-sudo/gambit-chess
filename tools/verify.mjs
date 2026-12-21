// Fast structural test (no network): every opening line, wrong-move note and training position must be
// legal in chess.js; solutions that end in '#' must really be checkmate; generated data must cover every
// position the app will ask about. Exit code 1 on any failure.  Run: npm test
import { readFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';
import { OPENINGS, LEVELS } from '../src/data/openings.js';
import { POSITIONS } from '../src/data/positions.js';

let failures = 0, checks = 0;
const fail = (msg) => { failures++; console.error('✗ ' + msg); };
const ok = (cond, msg) => { checks++; if (!cond) fail(msg); };
const key = (fen) => fen.split(' ').slice(0, 4).join(' ');
const MOVE_REF = /\{([^}]+)\}/g;
const SAN_RE = /^(O-O(-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](=[QRBN])?)[+#]?[!?]{0,2}$/;

const ids = new Set();
for (const o of OPENINGS) {
  ok(!ids.has(o.id), `duplicate opening id ${o.id}`); ids.add(o.id);
  ok(['w', 'b'].includes(o.side), `${o.id}: side`);
  ok(LEVELS.some((l) => l.id === o.level), `${o.id}: level`);
  const texts = [o.summary, ...o.ideas, ...o.mistakes];
  const lineIds = new Set();
  for (const line of o.lines) {
    ok(!lineIds.has(line.id), `${o.id}: duplicate line ${line.id}`); lineIds.add(line.id);
    const c = new Chess();
    let studentMoves = 0;
    line.moves.forEach(([san, note, wrong], ply) => {
      ok(typeof note === 'string' && note.length > 3, `${o.id}/${line.id} ply ${ply}: missing note`);
      texts.push(note);
      const student = c.turn() === o.side;
      if (student) studentMoves++;
      if (wrong) for (const [w, msg] of Object.entries(wrong)) {
        texts.push(msg);
        ok(student, `${o.id}/${line.id} ply ${ply}: wrong-move notes only make sense on the student's turn`);
        try { const t = new Chess(c.fen()); t.move(w); } catch { fail(`${o.id}/${line.id} ply ${ply}: wrong move ${w} is illegal`); }
        ok(w !== san, `${o.id}/${line.id} ply ${ply}: wrong move equals the line move`);
      }
      let mv;
      try { mv = c.move(san); } catch { fail(`${o.id}/${line.id} ply ${ply}: ILLEGAL ${san} at ${c.fen()}`); return; }
      ok(mv.san === san, `${o.id}/${line.id} ply ${ply}: SAN should be written "${mv.san}" not "${san}"`);
      checks++;
    });
    ok(studentMoves >= 2, `${o.id}/${line.id}: too few student moves`);
    if (line.outro) texts.push(line.outro);
  }
  for (const t of texts) for (const [, ref] of t.matchAll(MOVE_REF)) ok(SAN_RE.test(ref), `${o.id}: bad move reference {${ref}}`);
}

for (const p of POSITIONS) {
  const c = new Chess();
  try { for (const s of p.from.split(' ')) c.move(s); } catch { fail(`${p.id}: illegal "from" sequence`); continue; }
  const before = c.fen();
  if (p.wrong) for (const w of Object.keys(p.wrong)) { try { new Chess(before).move(w); } catch { fail(`${p.id}: wrong move ${w} illegal`); } }
  for (const s of p.solution) {
    let mv;
    try { mv = c.move(s); } catch { fail(`${p.id}: solution move ${s} illegal at ${c.fen()}`); break; }
    ok(mv.san === s, `${p.id}: SAN should be "${mv.san}" not "${s}"`);
  }
  if (p.solution.at(-1).endsWith('#')) ok(c.isCheckmate(), `${p.id}: claimed mate is not checkmate`);
  for (const t of [p.hint, p.explain, ...Object.values(p.wrong || {})]) for (const [, ref] of t.matchAll(MOVE_REF)) ok(SAN_RE.test(ref), `${p.id}: bad move reference {${ref}}`);
}

// Generated data (npm run data) must cover what the app reads.
const bookFile = new URL('../src/data/book.json', import.meta.url);
const puzFile = new URL('../src/data/puzzles.json', import.meta.url);
if (!existsSync(bookFile) || !existsSync(puzFile)) fail('generated data missing: run npm run data');
else {
  const book = JSON.parse(readFileSync(bookFile, 'utf8'));
  const puzzles = JSON.parse(readFileSync(puzFile, 'utf8'));
  for (const o of OPENINGS) for (const line of o.lines) {
    const c = new Chess();
    for (const [san] of line.moves) {
      const b = book[key(c.fen())];
      ok(b && Array.isArray(b.m), `${o.id}/${line.id}: no explorer data at ${c.fen()}`);
      if (c.turn() === o.side) {
        ok(b && b.e && b.e[san], `${o.id}/${line.id}: no engine grade for ${san}`);
        ok(b && b.e && Object.keys(b.e).length === c.moves().length, `${o.id}/${line.id}: engine graded ${b && b.e ? Object.keys(b.e).length : 0}/${c.moves().length} moves at ${c.fen()}`);
      }
      c.move(san);
    }
  }
  for (const z of puzzles) {
    const c = new Chess(z.fen);
    const side = c.turn();
    ok(!!book[key(z.fen)]?.e, `${z.id}: no engine grades for the start position`);
    for (const s of z.solution) { try { c.move(s); } catch { fail(`${z.id}: puzzle move ${s} illegal`); break; } }
    ok(z.solution.length % 2 === 1, `${z.id}: solution must end with the student's move`);
    ok([1, 2, 3, 4].includes(z.level), `${z.id}: level`);
    if (z.source === 'lichess') ok(side === new Chess(z.fen).turn(), `${z.id}: side`);
  }
  console.log(`book positions: ${Object.keys(book).length}, puzzles: ${puzzles.length}`);
}

console.log(`${checks} checks, ${failures} failures`);
process.exit(failures ? 1 : 0);
