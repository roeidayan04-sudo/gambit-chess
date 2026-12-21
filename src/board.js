// Thin wrapper over chessground (the Lichess board) driven by a chess.js game.
import { Chessground } from 'chessground';

export const BRUSHES = {
  green: { key: 'g', color: '#8CC97A', opacity: 0.9, lineWidth: 10 },
  red: { key: 'r', color: '#E5735C', opacity: 0.9, lineWidth: 10 },
  blue: { key: 'b', color: '#7DB5E3', opacity: 0.9, lineWidth: 10 },
  yellow: { key: 'y', color: '#E2AE4A', opacity: 0.95, lineWidth: 10 },
  hint: { key: 'h', color: '#E2AE4A', opacity: 0.95, lineWidth: 11 },
};

export function dests(chess) {
  const map = new Map();
  for (const m of chess.moves({ verbose: true })) {
    if (!map.has(m.from)) map.set(m.from, []);
    map.get(m.from).push(m.to);
  }
  return map;
}

const colorName = (c) => (c === 'w' ? 'white' : 'black');

export function createBoard(el, { orientation = 'w', onMove, viewOnly = false } = {}) {
  const cg = Chessground(el, {
    orientation: colorName(orientation),
    coordinates: true,
    viewOnly,
    animation: { enabled: !matchMedia('(prefers-reduced-motion: reduce)').matches, duration: 220 },
    highlight: { lastMove: true, check: true },
    movable: { free: false, showDests: true, events: { after: (orig, dest) => onMove && onMove(orig, dest) } },
    premovable: { enabled: false },
    draggable: { enabled: true, showGhost: true },
    drawable: { enabled: true, visible: true, brushes: BRUSHES, eraseOnClick: true },
  });

  return {
    cg,
    // Show the chess.js position. `interactive` = the student may move now.
    sync(chess, { lastMove, interactive, shapes = [], custom } = {}) {
      const turn = colorName(chess.turn());
      cg.set({
        fen: chess.fen(),
        turnColor: turn,
        check: chess.inCheck() ? turn : false,
        lastMove: lastMove || undefined,
        movable: { color: interactive ? turn : undefined, dests: interactive ? dests(chess) : new Map() },
        highlight: { custom: custom || new Map() },
      });
      cg.setAutoShapes(shapes);
    },
    shapes(shapes) { cg.setAutoShapes(shapes); },
    highlight(custom) { cg.set({ highlight: { custom } }); },
    orient(side) { cg.set({ orientation: colorName(side) }); },
    destroy() { cg.destroy(); },
  };
}

// The SAN the student meant, given from/to squares (promotion: the expected piece if any, else queen).
export function resolveMove(chess, from, to, expectedSan) {
  const cands = chess.moves({ verbose: true }).filter((m) => m.from === from && m.to === to);
  if (!cands.length) return null;
  if (cands.length === 1) return cands[0];
  const want = expectedSan && /=([QRBN])/.exec(expectedSan);
  return cands.find((m) => m.promotion === (want ? want[1].toLowerCase() : 'q')) || cands[0];
}

export const uciToSquares = (uci) => (uci ? [uci.slice(0, 2), uci.slice(2, 4)] : undefined);
