// Research helper: node tools/walk.mjs "e4 e5 Nf3 Nc6 Bc4"  -> per-ply masters stats + top alternatives.
import { Chess } from 'chess.js';
import { masters } from './explorer.mjs';

for (const seq of process.argv.slice(2)) {
  const chess = new Chess();
  console.log(`\n=== ${seq}`);
  for (const san of seq.trim().split(/\s+/)) {
    const fen = chess.fen();
    const stats = await masters(fen);
    let mv;
    try { mv = chess.move(san); } catch { console.log(`  !! ILLEGAL: ${san} at ${fen}`); break; }
    const hit = stats.moves.find((m) => m.san === mv.san);
    const top = stats.moves.slice(0, 4).map((m) => `${m.san} ${m.share}%`).join(', ');
    console.log(`  ${mv.color === 'w' ? Math.ceil(chess.history().length / 2) + '.' : '   ...'} ${mv.san.padEnd(6)} ${hit ? `${hit.share}% (${hit.games})` : 'NOT IN MASTERS'}  | top: ${top}`);
  }
  const end = await masters(chess.fen());
  console.log(`  next: ${end.moves.slice(0, 5).map((m) => `${m.san} ${m.share}%`).join(', ')}  [${end.opening ?? ''}]`);
}
