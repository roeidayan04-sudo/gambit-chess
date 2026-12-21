// Child process: evaluates every legal move of each FEN in its shard. Usage: node eval-worker.mjs in.json k n out.json depth
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { createEngine } from './engine.mjs';

const [inFile, k, n, outFile, depthArg] = process.argv.slice(2);
const fens = JSON.parse(readFileSync(inFile, 'utf8')).filter((_, i) => i % +n === +k);
const depth = +depthArg || 12;
const engine = createEngine();
const out = {};
for (const fen of fens) {
  const legal = new Chess(fen).moves().length;
  const lines = await engine.analyse(fen, { depth, multipv: Math.min(legal, 80) });
  out[fen] = lines.map((l) => ({ uci: l.uci, score: l.score, reply: l.pv[1] || null }));
  writeFileSync(outFile, JSON.stringify(out));
  process.stdout.write('.');
}
engine.quit();
process.exit(0);
