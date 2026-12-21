// Minimal UCI wrapper around the stockfish npm package (lite single-threaded WASM) for build-time analysis.
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);

export function createEngine() {
  let listeners = [];
  const sf = require('stockfish')('lite-single', (line) => listeners.slice().forEach((fn) => fn(line)));
  const send = (cmd) => sf.processCommand(cmd);
  const waitFor = (pred) => new Promise((resolve) => {
    const fn = (line) => { if (pred(line)) { listeners = listeners.filter((f) => f !== fn); resolve(line); } };
    listeners.push(fn);
  });

  async function ready() { const p = waitFor((l) => l === 'readyok'); send('isready'); await p; }

  // Returns [{uci, score}] for up to `multipv` moves, score in centipawns from side-to-move POV (mate = ±(100000 - plies)).
  async function analyse(fen, { depth = 14, multipv = 1 } = {}) {
    await ready();
    const lines = new Map();
    const collect = (line) => {
      if (!line.startsWith('info') || !line.includes(' pv ') || !line.includes(' multipv ')) return;
      const d = +line.match(/ depth (\d+)/)[1];
      const k = +line.match(/ multipv (\d+)/)[1];
      const m = line.match(/ score (cp|mate) (-?\d+)/);
      let score = +m[2];
      if (m[1] === 'mate') score = score > 0 ? 100000 - score : -100000 - score;
      const pv = line.split(' pv ')[1].trim().split(' ');
      lines.set(k, { depth: d, score, uci: pv[0], pv });
    };
    listeners.push(collect);
    send(`setoption name MultiPV value ${multipv}`);
    send(`position fen ${fen}`);
    const done = waitFor((l) => l.startsWith('bestmove'));
    send(`go depth ${depth}`);
    await done;
    listeners = listeners.filter((f) => f !== collect);
    return [...lines.values()].sort((a, b) => b.score - a.score);
  }

  send('uci');
  return { analyse, quit: () => (sf.terminate ? sf.terminate() : send('quit')) };
}
