// Lichess masters-explorer client with an on-disk cache (polite: 1 request at a time, delay, 429 back-off).
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const cacheDir = join(here, '.cache');
const cacheFile = join(cacheDir, 'explorer.json');
if (!existsSync(cacheDir)) mkdirSync(cacheDir);
const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The explorer keys positions by FEN without the move counters mattering much; keep the full FEN.
export async function masters(fen) {
  if (cache[fen]) return cache[fen];
  for (let attempt = 0; attempt < 5; attempt++) {
    const url = `https://explorer.lichess.ovh/masters?moves=20&topGames=0&fen=${encodeURIComponent(fen)}`;
    const res = await fetch(url, { headers: { 'User-Agent': 'chess-opening-trainer-build-script' } });
    if (res.status === 429) { await sleep(61000); continue; }
    if (!res.ok) throw new Error(`explorer ${res.status} for ${fen}`);
    const j = await res.json();
    const total = j.white + j.draws + j.black;
    const data = {
      total,
      moves: j.moves.map((m) => ({
        san: m.san, uci: m.uci,
        games: m.white + m.draws + m.black,
        share: total ? +(((m.white + m.draws + m.black) / total) * 100).toFixed(1) : 0,
      })),
      opening: j.opening ? j.opening.name : null,
    };
    cache[fen] = data;
    writeFileSync(cacheFile, JSON.stringify(cache));
    await sleep(700);
    return data;
  }
  throw new Error('explorer: too many 429s');
}
