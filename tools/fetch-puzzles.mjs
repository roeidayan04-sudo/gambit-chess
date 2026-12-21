// Pull real, engine-verified Lichess puzzles (CC0) by theme and difficulty -> tools/.cache/lichess-puzzles.json
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
const out = new URL('./.cache/lichess-puzzles.json', import.meta.url);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const angles = ['mateIn1', 'mateIn2', 'fork', 'pin', 'skewer', 'hangingPiece', 'discoveredAttack', 'backRankMate',
  'opening', 'trappedPiece', 'doubleCheck', 'attraction', 'deflection', 'capturingDefender', 'kingsideAttack', 'promotion'];
const diffs = ['easiest', 'easier', 'normal', 'harder'];
const have = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
for (const angle of angles) {
  for (const difficulty of diffs) {
    for (let k = 0; k < 3; k++) {
      const res = await fetch(`https://lichess.org/api/puzzle/next?angle=${angle}&difficulty=${difficulty}`,
        { headers: { Accept: 'application/json', 'User-Agent': 'chess-opening-trainer-build-script' } });
      if (res.status === 429) { console.log('429, waiting'); await sleep(65000); k--; continue; }
      if (!res.ok) { console.log(angle, difficulty, res.status); break; }
      const j = await res.json();
      const p = j.puzzle;
      if (!have[p.id]) {
        have[p.id] = { id: p.id, rating: p.rating, plays: p.plays, fen: p.fen, lastMove: p.lastMove,
          solution: p.solution, themes: p.themes, angle, gameUrl: `https://lichess.org/training/${p.id}` };
        writeFileSync(out, JSON.stringify(have, null, 1));
      }
      await sleep(1200);
    }
  }
  console.log(angle, Object.keys(have).length);
}
console.log('done', Object.keys(have).length);
