// Local progress, kept in localStorage. Nothing leaves the device.
import { LEVELS } from './data/openings.js';

const KEY = 'gambit-trainer.v1';
const blank = () => ({
  rating: null, level: null, arrows: null, sound: true,
  lines: {},          // "opening/line" -> { runs, clean, streak, mistakes, lastAt }
  puzzles: {},        // id -> { solved, tries, at }
  puzzleStreak: 0, bestPuzzleStreak: 0,
  review: [],         // [{ kind:'line'|'puzzle', ref, ply?, at }]
});

let state = load();
function load() {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return blank(); }
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ } }

export const store = {
  get: () => state,
  levelFromRating(r) { return (LEVELS.find((l) => r >= l.min && r <= l.max) || LEVELS[0]).id; },
  setRating(r) {
    const rating = Math.max(100, Math.min(3500, Math.round(r)));
    state.rating = rating; state.level = this.levelFromRating(rating); save();
  },
  setLevel(id) {
    const l = LEVELS.find((x) => x.id === id);
    state.level = id; state.rating = Math.round((l.min + Math.min(l.max, l.min + 300)) / 2) || 450; save();
  },
  level: () => state.level || 1,
  // Arrow help defaults on for the two lower levels until the user changes it.
  arrows: () => (state.arrows === null ? (state.level || 1) <= 2 : state.arrows),
  setArrows(v) { state.arrows = v; save(); },
  setSound(v) { state.sound = v; save(); },

  line(openingId, lineId) { return state.lines[`${openingId}/${lineId}`] || { runs: 0, clean: 0, streak: 0, mistakes: 0, lastAt: 0 }; },
  finishLine(openingId, lineId, mistakes) {
    const k = `${openingId}/${lineId}`;
    const l = this.line(openingId, lineId);
    l.runs++; l.lastAt = Date.now(); l.mistakes += mistakes;
    if (mistakes === 0) { l.clean++; l.streak++; } else l.streak = 0;
    state.lines[k] = l;
    if (mistakes === 0) state.review = state.review.filter((r) => !(r.kind === 'line' && r.ref === k));
    save();
    return l;
  },
  // 0..1: three clean runs = mastered; a recent mistake streak pulls it down.
  lineMastery(openingId, lineId) {
    const l = this.line(openingId, lineId);
    if (!l.runs) return 0;
    return Math.min(1, (l.clean + (l.streak >= 2 ? 1 : 0)) / 4 + 0.1);
  },
  openingMastery(o) { return o.lines.reduce((s, l) => s + this.lineMastery(o.id, l.id), 0) / o.lines.length; },

  addReview(kind, ref, ply) {
    state.review = state.review.filter((r) => !(r.kind === kind && r.ref === ref && r.ply === ply));
    state.review.unshift({ kind, ref, ply, at: Date.now() });
    state.review = state.review.slice(0, 40); save();
  },
  puzzleResult(id, solved, tries) {
    const prev = state.puzzles[id] || { solved: false, tries: 0 };
    state.puzzles[id] = { solved: prev.solved || solved, firstTry: prev.firstTry ?? (solved && tries === 0), tries: prev.tries + tries + 1, at: Date.now() };
    if (solved && tries === 0) {
      state.puzzleStreak++; state.bestPuzzleStreak = Math.max(state.bestPuzzleStreak, state.puzzleStreak);
      state.review = state.review.filter((r) => !(r.kind === 'puzzle' && r.ref === id));
    } else { state.puzzleStreak = 0; this.addReview('puzzle', id); }
    save();
  },
  reset() { state = blank(); save(); },
};
