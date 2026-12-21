// Pull popular puzzles from the official Lichess puzzle database (CC0) as published on Hugging Face
// (Lichess/chess-puzzles), balance them by theme per rating band, and merge into tools/.cache/lichess-puzzles.json.
// In the database FEN is the position BEFORE the opponent's move; Moves[0] is that move, the rest is the solution.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { Chess } from 'chess.js';

const out = new URL('./.cache/lichess-puzzles.json', import.meta.url);
const have = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const bands = [[400, 700], [700, 1000], [1000, 1300], [1300, 1650], [1650, 2000]];
const WANT = ['mateIn1', 'mateIn2', 'fork', 'pin', 'skewer', 'hangingPiece', 'discoveredAttack', 'backRankMate', 'opening', 'trappedPiece', 'defensiveMove', 'deflection', 'attraction', 'kingsideAttack', 'promotion'];
const PER_BAND = 34;

for (const [lo, hi] of bands) {
  const rows = [];
  for (const offset of [0, 100, 200, 300, 400]) {
    const where = `"Rating" >= ${lo} AND "Rating" < ${hi} AND "Popularity" > 88 AND "NbPlays" > 3000 AND "RatingDeviation" < 90`;
    const url = `https://datasets-server.huggingface.co/filter?dataset=Lichess/chess-puzzles&config=default&split=train&where=${encodeURIComponent(where)}&offset=${offset}&limit=100`;
    const res = await fetch(url);
    if (!res.ok) { console.log('HTTP', res.status); await sleep(3000); continue; }
    const j = await res.json();
    rows.push(...j.rows.map((r) => r.row));
    await sleep(600);
  }
  // Round-robin over wanted themes so each band gets variety.
  const picked = new Map();
  for (let round = 0; picked.size < PER_BAND && round < 6; round++) {
    for (const t of WANT) {
      const r = rows.find((x) => x.Themes.includes(t) && !picked.has(x.PuzzleId) && !have[x.PuzzleId]);
      if (r) picked.set(r.PuzzleId, r);
      if (picked.size >= PER_BAND) break;
    }
  }
  for (const r of picked.values()) {
    const moves = r.Moves.split(' ');
    const c = new Chess(r.FEN);
    try { c.move({ from: moves[0].slice(0, 2), to: moves[0].slice(2, 4), promotion: moves[0][4] }); } catch { continue; }
    have[r.PuzzleId] = { id: r.PuzzleId, rating: r.Rating, plays: r.NbPlays, fen: c.fen(), lastMove: moves[0],
      solution: moves.slice(1), themes: r.Themes, gameUrl: `https://lichess.org/training/${r.PuzzleId}` };
  }
  console.log(`${lo}-${hi}: ${rows.length} rows, picked ${picked.size}`);
}
writeFileSync(out, JSON.stringify(have, null, 1));
console.log('total', Object.keys(have).length);
