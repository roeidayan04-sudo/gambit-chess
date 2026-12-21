// Notation helpers: figurine SAN, Hebrew piece names, and {SAN} markup in teaching text.
const FIG = { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' };
export const PIECE_HE = { k: 'המלך', q: 'המלכה', r: 'הצריח', b: 'הרץ', n: 'הפרש', p: 'הרגלי' };
export const PIECE_HE_BARE = { k: 'מלך', q: 'מלכה', r: 'צריח', b: 'רץ', n: 'פרש', p: 'רגלי' };

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function fig(san) {
  return san.replace(/^([KQRBN])/, (m) => FIG[m]).replace(/=([QRBN])/, (_, p) => '=' + FIG[p]);
}
export function moveHtml(san, extra = '') {
  return `<bdi class="mv${extra ? ' ' + extra : ''}" dir="ltr">${esc(fig(san))}</bdi>`;
}
// "text with {Nf3} moves" -> safe HTML
export function rich(text) {
  return esc(text).replace(/\{([^}]+)\}/g, (_, san) => moveHtml(san));
}
// Names like "נגד 4.Ng5" or "1...e5": keep move tokens left-to-right inside Hebrew.
export function label(text) {
  return esc(text).replace(/(\d+\.(?:\.\.)?[A-Za-z][\w+#=-]*|\.\.\.[A-Za-z][\w+#=-]*)/g, (m) => `<bdi dir="ltr">${m}</bdi>`);
}
export function moveNumber(ply) { return Math.floor(ply / 2) + 1; }
