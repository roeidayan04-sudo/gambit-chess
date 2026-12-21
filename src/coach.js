// Grading and plain-language coaching shared by the opening trainer and the best-move trainer.
import book from './data/book.json';
import { PIECE_HE, PIECE_HE_BARE } from './notation.js';

export const posKey = (fen) => fen.split(' ').slice(0, 4).join(' ');
export const bookAt = (fen) => book[posKey(fen)] || null;

// A move that is not the one being taught: is it reasonable, or a mistake?
// Masters popularity (>=5% of >=30 games) or a small engine loss (<=50 centipawns) = reasonable.
export function judgeAlternative(fen, san) {
  const b = bookAt(fen);
  const m = b?.m?.find((x) => x[0] === san);
  const e = b?.e?.[san];
  const loss = e ? e[0] : null;
  const reply = e ? e[1] : null;
  if (m && m[1] >= 5 && m[2] >= 30) return { verdict: 'ok', why: 'masters', share: m[1], loss, reply };
  if (loss !== null && loss <= 50) return { verdict: 'ok', why: 'engine', loss, reply };
  return { verdict: 'bad', loss, reply };
}

export function lossText(loss, reply) {
  const r = reply ? ` היריב יכול לענות {${reply}}.` : '';
  if (loss === null || loss === undefined) return 'זה לא מהלך מומלץ בעמדה הזו.';
  if (loss >= 900) return `המהלך הזה מפסיד את המשחק (או מאפשר מט).${r}`;
  if (loss >= 250) return `המהלך הזה מאבד חומר.${r}`;
  if (loss >= 120) return `המהלך הזה נותן ליריב יתרון ברור.${r}`;
  return `לא נורא, אבל יש מהלך טוב יותר.${r}`;
}

// Hint without giving the move away. move = chess.js verbose move object.
export function hintFor(move) {
  const who = PIECE_HE[move.piece];
  if (move.flags.includes('k') || move.flags.includes('q')) return 'המלך עדיין במרכז. איך מביאים אותו למקום בטוח?';
  if (move.san.endsWith('#')) return 'יש כאן מט. חפשו שח שהמלך לא יכול לברוח ממנו.';
  if (move.captured) return `יש כאן משהו לאכול. ${who} הוא הכלי שצריך לזוז.`;
  if (move.san.includes('+')) return `חפשו שח עם ${who}.`;
  if ((move.piece === 'n' || move.piece === 'b') && (move.from[1] === '1' || move.from[1] === '8')) return 'עוד כלי קל לא יצא לעבודה. איזה?';
  if (move.piece === 'p' && 'cdef'.includes(move.to[0])) return 'מה קורה במרכז? איזה רגלי יכול לתפוס או לחזק אותו?';
  if (move.piece === 'p') return 'מהלך רגלי קטן שמכין משהו חשוב, או מונע ממשהו לקרות.';
  return `${who} צריך לזוז. לאן הוא הכי שימושי?`;
}

// One short sentence about what a move does, built from the move itself (used for Lichess puzzles).
export function describeMove(move) {
  const who = PIECE_HE[move.piece];
  const parts = [];
  if (move.flags.includes('k') || move.flags.includes('q')) parts.push('הצרחה');
  else if (move.captured) parts.push(`${who} אוכל ${PIECE_HE_BARE[move.captured]}`);
  else parts.push(`${who} עובר ל-${move.to}`);
  if (move.promotion) parts.push(`ומוכתר ל${PIECE_HE_BARE[move.promotion]}`);
  if (move.san.endsWith('#')) parts.push('— מט!');
  else if (move.san.includes('+')) parts.push('עם שח');
  return parts.join(' ');
}

export const THEMES = {
  castle: ['הצרחה', 'הגיע הזמן לשים את המלך במקום בטוח.'],
  develop: ['פיתוח', 'להוציא כלים לעבודה.'],
  defend: ['הגנה', 'משהו שלכם מותקף, או שיש איום.'],
  threat: ['איום', 'מהלך שמאיים על היריב, או שעוצר איום שלו.'],
  center: ['מרכז', 'מאבק על משבצות המרכז.'],
  trap: ['מלכודת', 'פתיחה עם מלכודת מוכרת.'],
  fork: ['מזלג', 'כלי אחד תוקף שני כלים בבת אחת.'],
  pin: ['ריתוק', 'כלי לא יכול לזוז, כי מאחוריו עומד כלי חשוב יותר.'],
  skewer: ['שיפוד', 'תוקפים כלי חשוב, וכשהוא בורח נאכל הכלי שמאחוריו.'],
  hangingPiece: ['כלי לא מוגן', 'אחד הכלים של היריב נשאר בלי הגנה.'],
  discovered: ['התקפה מתגלה', 'כלי זז ופותח קו לכלי שמאחוריו.'],
  discoveredAttack: ['התקפה מתגלה', 'כלי זז ופותח קו לכלי שמאחוריו.'],
  doubleCheck: ['שח כפול', 'שני כלים נותנים שח בבת אחת, והמלך חייב לזוז.'],
  backRankMate: ['מט בשורה האחרונה', 'המלך כלוא מאחורי הרגלים שלו.'],
  mate: ['מט', 'יש דרך לסיים את המשחק.'],
  mateIn1: ['מט במהלך אחד', 'יש מט מיד.'],
  mateIn2: ['מט בשני מהלכים', 'שח מכריח, ואחריו מט.'],
  mateIn3: ['מט בשלושה מהלכים', 'רצף שחים מכריחים שנגמר במט.'],
  trappedPiece: ['כלי לכוד', 'לכלי של היריב אין לאן לברוח.'],
  attraction: ['משיכה', 'מקריבים כדי למשוך כלי למשבצת גרועה.'],
  deflection: ['הסטה', 'מכריחים מגן לעזוב את התפקיד שלו.'],
  capturingDefender: ['אכילת המגן', 'מסלקים את הכלי ששומר על משהו אחר.'],
  kingsideAttack: ['התקפה על המלך', 'הכלים מתקרבים אל המלך המוצרח.'],
  promotion: ['הכתרה', 'רגלי מגיע לשורה האחרונה.'],
  advancedPawn: ['רגלי מתקדם', 'רגלי קרוב להכתרה.'],
  sacrifice: ['הקרבה', 'נותנים חומר כדי להשיג יותר.'],
  quietMove: ['מהלך שקט', 'לא שח ולא אכילה, ובכל זאת מכריע.'],
  defensiveMove: ['מהלך הגנה', 'קודם עוצרים את האיום.'],
  exposedKing: ['מלך חשוף', 'המלך של היריב בלי מחסה.'],
  opening: ['בפתיחה', 'טקטיקה שקורית כבר בפתיחה.'],
  intermezzo: ['מהלך ביניים', 'לפני שמחזירים אכילה, יש משהו חזק יותר.'],
  smotheredMate: ['מט חנוק', 'פרש נותן מט למלך שמוקף בכלים שלו.'],
  crushing: ['יתרון מכריע', 'המהלך הנכון משיג יתרון גדול.'],
  advantage: ['יתרון', 'המהלך הנכון משיג יתרון.'],
  xRayAttack: ['התקפת רנטגן', 'כלי תוקף דרך כלי אחר.'],
  interference: ['חסימה', 'כלי נכנס בין שני כלים של היריב ומנתק אותם.'],
  clearance: ['פינוי', 'מפנים משבצת או קו בשביל כלי אחר.'],
  zugzwang: ['כפייה', 'כל מהלך של היריב מחמיר את מצבו.'],
  rookEndgame: ['סיום צריחים', ''], pawnEndgame: ['סיום רגלים', ''], queenEndgame: ['סיום מלכות', ''],
  bishopEndgame: ['סיום רצים', ''], knightEndgame: ['סיום פרשים', ''], queenRookEndgame: ['סיום מלכה וצריח', ''],
  hookMate: ['מט הוק', ''], anastasiaMate: ['מט אנסטסיה', ''], arabianMate: ['מט ערבי', ''], bodenMate: ['מט בודן', ''],
  dovetailMate: ['מט זנב-יונה', ''], doubleBishopMate: ['מט שני רצים', ''], killBoxMate: ['מט בקופסה', ''],
  vukovicMate: ['מט ווקוביץ׳', ''], balestraMate: ['מט בלסטרה', ''], cornerMate: ['מט בפינה', ''],
  enPassant: ['הכאה דרך הילוך', ''], underPromotion: ['הכתרה חלשה', 'הכתרה לכלי שאינו מלכה.'],
  equality: ['השוואה', ''], queensideAttack: ['התקפה באגף המלכה', ''],
  discoveredCheck: ['שח מתגלה', 'כלי זז ופותח שח מהכלי שמאחוריו.'], attackingF2F7: ['התקפה על f7/f2', 'המשבצת שרק המלך שומר עליה.'],
  epauletteMate: ['מט כותפות', ''], operaMate: ['מט האופרה', ''], pillsburysMate: ['מט פילסברי', ''],
};
export const themeName = (t) => (THEMES[t] ? THEMES[t][0] : null);

// Themes the best-move filter offers, in a learning order.
export const FILTER_THEMES = ['castle', 'defend', 'threat', 'trap', 'fork', 'pin', 'skewer', 'hangingPiece', 'discoveredAttack', 'mate'];
export const matchesTheme = (puzzle, t) => {
  const ts = puzzle.themes || [];
  if (t === 'mate') return ts.some((x) => x === 'mate' || x.startsWith('mateIn') || x.endsWith('Mate'));
  if (t === 'discoveredAttack') return ts.includes('discoveredAttack') || ts.includes('discovered');
  if (t === 'defend') return ts.includes('defend') || ts.includes('defensiveMove');
  if (t === 'threat') return ts.includes('threat') || ts.includes('attraction') || ts.includes('deflection');
  return ts.includes(t);
};
