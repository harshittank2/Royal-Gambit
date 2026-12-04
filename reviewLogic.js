// Game Review logic for Royal Gambit.
//
// Everything in here is pure (no React, no engine calls) so it can be unit tested.
// Evaluations are always stored from WHITE's point of view:
//   { cp, mate, bestmove, pv, lines, depth, engine, terminal?, winner? }
//   cp   = centipawns, positive = good for White
//   mate = moves to mate, positive = White mates, negative = Black mates, else null
import { Chess } from 'chess.js';

export const FILES = 'abcdefgh';
const PIECE_VALUE = { p: 100, n: 300, b: 300, r: 500, q: 900, k: 20000 };
const clamp = (value, lo, hi) => Math.max(lo, Math.min(hi, value));

// ---------------------------------------------------------------------------
// Move classes (names and colours follow the Chess.com review vocabulary)
// ---------------------------------------------------------------------------
export const CLASS_META = {
  Brilliant: { symbol: '!!', color: '#1baca6', phrase: 'brilliant' },
  Great: { symbol: '!', color: '#5c8bb0', phrase: 'a great move' },
  Best: { symbol: '★', color: '#81b64c', phrase: 'the best move' },
  Excellent: { symbol: '✓', color: '#96bc4b', phrase: 'excellent' },
  Good: { symbol: '✓', color: '#a9b98c', phrase: 'good' },
  Book: { symbol: '≡', color: '#a88865', phrase: 'a book move' },
  Forced: { symbol: '→', color: '#8c8c8c', phrase: 'forced' },
  Inaccuracy: { symbol: '?!', color: '#f7c631', phrase: 'an inaccuracy' },
  Mistake: { symbol: '?', color: '#e58f2a', phrase: 'a mistake' },
  Miss: { symbol: '✕', color: '#ff7769', phrase: 'a miss' },
  Blunder: { symbol: '??', color: '#ca3431', phrase: 'a blunder' }
};
// Order used in the summary table.
export const CLASS_ORDER = ['Brilliant', 'Great', 'Best', 'Excellent', 'Good', 'Book', 'Forced', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder'];
export const BAD_CLASSES = ['Inaccuracy', 'Mistake', 'Miss', 'Blunder'];
export const KEY_CLASSES = ['Brilliant', 'Great', 'Mistake', 'Miss', 'Blunder'];

// ---------------------------------------------------------------------------
// Evaluation helpers
// ---------------------------------------------------------------------------
// Win chance for White (0-100) from an evaluation. Same logistic model Lichess uses.
export function whiteWinPercent(ev) {
  if (!ev) return 50;
  if (ev.terminal === 'checkmate') return ev.winner === 'w' ? 100 : 0;
  if (ev.terminal === 'draw') return 50;
  let cp;
  if (ev.mate !== null && ev.mate !== undefined && ev.mate !== 0) {
    cp = (21 - Math.min(10, Math.abs(ev.mate))) * 100 * (ev.mate > 0 ? 1 : -1);
  } else {
    cp = clamp(Number(ev.cp) || 0, -1000, 1000);
  }
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export const moverPercent = (whitePercent, color) => (color === 'w' ? whitePercent : 100 - whitePercent);

// "+0.3", "-1.2", "M3", "-M2", "1-0". With absolute=true the sign is dropped (eval bar label).
export function formatEval(ev, absolute = false) {
  if (!ev) return '–';
  if (ev.terminal === 'checkmate') return ev.winner === 'w' ? '1-0' : '0-1';
  if (ev.terminal === 'draw') return '½-½';
  if (ev.mate !== null && ev.mate !== undefined && ev.mate !== 0) {
    return (absolute || ev.mate > 0 ? '' : '-') + 'M' + Math.abs(ev.mate);
  }
  const pawns = (Number(ev.cp) || 0) / 100;
  const text = Math.abs(pawns).toFixed(1);
  if (absolute || text === '0.0') return text;
  return (pawns > 0 ? '+' : '-') + text;
}

// Mate distance from the mover's point of view: >0 mover mates, <0 mover gets mated.
function moverMate(ev, color) {
  if (!ev || ev.mate === null || ev.mate === undefined || ev.mate === 0) return null;
  return color === 'w' ? ev.mate : -ev.mate;
}

// Raw engine result (pawns, white point of view) -> stored evaluation.
export function engineResultToEval(raw) {
  const mateRaw = raw.mate === null || raw.mate === undefined || raw.mate === '' ? null : Number(raw.mate);
  const bestMatch = String(raw.bestmove || '').match(/[a-h][1-8][a-h][1-8][qrbn]?/i);
  const toList = text => String(text || '').split(/\s+/).filter(token => /^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(token));
  const lineToEval = line => ({
    cp: Math.round(Number(line.evaluation || 0) * 100),
    mate: line.mate === null || line.mate === undefined || line.mate === '' || Number(line.mate) === 0 ? null : Number(line.mate),
    pv: toList(line.continuation)
  });
  return {
    cp: Math.round(Number(raw.evaluation || 0) * 100),
    mate: mateRaw !== null && Number.isFinite(mateRaw) && mateRaw !== 0 ? mateRaw : null,
    bestmove: bestMatch ? bestMatch[0].toLowerCase() : '',
    pv: toList(raw.continuation),
    lines: Array.isArray(raw.lines) ? raw.lines.map(lineToEval) : [],
    depth: raw.depth || 0,
    engine: raw.engine || 'Stockfish'
  };
}

// Positions with no legal move do not need the engine (and the engine returns
// "bestmove (none)" for them).
export function terminalEval(fen) {
  const game = new Chess(fen);
  if (game.isCheckmate()) {
    return { cp: 0, mate: null, terminal: 'checkmate', winner: game.turn() === 'w' ? 'b' : 'w', bestmove: '', pv: [], lines: [], depth: 0, engine: 'Rules' };
  }
  if (game.isGameOver()) {
    return { cp: 0, mate: null, terminal: 'draw', winner: null, bestmove: '', pv: [], lines: [], depth: 0, engine: 'Rules' };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Opening book (built from the app's own opening library)
// ---------------------------------------------------------------------------
export const positionKey = fen => fen.split(' ').slice(0, 4).join(' ');

export function buildBookIndex(openings) {
  const index = new Map();
  openings.forEach(opening => {
    const game = new Chess();
    for (const san of opening.moves) {
      let move = null;
      try { move = game.move(san); } catch (error) { move = null; }
      if (!move) break;
      const key = positionKey(game.fen());
      if (!index.has(key)) index.set(key, new Set());
      index.get(key).add(opening.name);
    }
  });
  return index;
}

// ---------------------------------------------------------------------------
// Replaying a game into "plies" with the facts the review needs
// ---------------------------------------------------------------------------
// Net material the side to move can win by capturing on `square` (capture sequence only).
function exchangeGain(game, square, depth) {
  if (depth >= 6) return 0;
  const captures = game.moves({ verbose: true }).filter(move => move.to === square && move.captured);
  if (!captures.length) return 0;
  captures.sort((a, b) => PIECE_VALUE[a.piece] - PIECE_VALUE[b.piece]);
  const move = captures[0];
  const next = new Chess(game.fen());
  next.move({ from: move.from, to: move.to, promotion: move.promotion });
  return Math.max(0, PIECE_VALUE[move.captured] - exchangeGain(next, square, depth + 1));
}

// True when the move leaves at least two pawns of material on the table on the
// destination square (e.g. a piece for a pawn, or the exchange).
function detectSacrifice(afterFen, move) {
  try {
    const gained = move.captured ? PIECE_VALUE[move.captured] : 0;
    return exchangeGain(new Chess(afterFen), move.to, 0) - gained >= 200;
  } catch (error) {
    return false;
  }
}

export function buildPlies(startFen, sans, bookIndex) {
  const replay = startFen ? new Chess(startFen) : new Chess();
  const plies = [];
  let openingName = null;
  for (let i = 0; i < sans.length; i += 1) {
    const fen = replay.fen();
    const color = replay.turn();
    const legalCount = replay.moves().length;
    let applied = null;
    try { applied = replay.move(sans[i]); } catch (error) { applied = null; }
    if (!applied) throw new Error('Could not replay move ' + (i + 1) + ' (' + sans[i] + ').');
    const afterFen = replay.fen();
    const names = bookIndex ? bookIndex.get(positionKey(afterFen)) : null;
    const book = !!names && i < 30;
    if (book && names.size === 1) openingName = [...names][0];
    plies.push({
      index: i + 1,
      fullMove: Number(fen.split(' ')[5]) || Math.floor(i / 2) + 1,
      color,
      san: applied.san,
      uci: applied.from + applied.to + (applied.promotion || ''),
      from: applied.from,
      to: applied.to,
      piece: applied.piece,
      captured: applied.captured || null,
      fen,
      afterFen,
      forced: legalCount === 1,
      sacrifice: detectSacrifice(afterFen, applied),
      book,
      openingName
    });
  }
  return plies;
}

// ---------------------------------------------------------------------------
// Classification and accuracy
// ---------------------------------------------------------------------------
export function moveAccuracy(winBefore, winAfter) {
  const loss = Math.max(0, winBefore - winAfter);
  return clamp(103.1668 * Math.exp(-0.04354 * loss) - 3.1669 + 1, 0, 100);
}

// ply: from buildPlies. evBefore/evAfter: evaluations of the positions before and
// after the move. prevLoss: how much win chance (0-1) the opponent's previous move lost.
export function classifyMove(ply, evBefore, evAfter, prevLoss = 0) {
  const winBefore = moverPercent(whiteWinPercent(evBefore), ply.color);
  const winAfter = moverPercent(whiteWinPercent(evAfter), ply.color);
  const lossPoints = Math.max(0, winBefore - winAfter); // 0-100
  const loss = lossPoints / 100; // "expected points" lost, 0-1
  const playedBest = !!evBefore.bestmove && evBefore.bestmove.toLowerCase() === ply.uci.toLowerCase();

  let classification;
  if (ply.forced) classification = 'Forced';
  // Matching the engine's top move counts as Best unless the next position's
  // evaluation disagrees badly (two separate searches can disagree a little).
  else if (loss <= 0.003 || (playedBest && loss <= 0.05)) classification = 'Best';
  else if (loss <= 0.02) classification = 'Excellent';
  else if (loss <= 0.05) classification = 'Good';
  else if (loss <= 0.10) classification = 'Inaccuracy';
  else if (loss <= 0.20) classification = 'Mistake';
  else classification = 'Blunder';

  if (ply.book && loss <= 0.05 && classification !== 'Forced') {
    classification = 'Book';
  } else if (classification === 'Best' || classification === 'Excellent') {
    // Brilliant: a real material sacrifice that is still (nearly) the best move,
    // played in a position that was not already completely won.
    if (ply.sacrifice && loss <= 0.02 && winBefore <= 85 && winAfter >= 45) {
      classification = 'Brilliant';
    } else if (classification === 'Best' && Array.isArray(evBefore.lines) && evBefore.lines.length >= 2) {
      // Great: the only good move - the runner-up loses a lot of win chance.
      const second = moverPercent(whiteWinPercent(evBefore.lines[1]), ply.color);
      const best = moverPercent(whiteWinPercent(evBefore.lines[0]), ply.color);
      if (best - second >= 15 && winBefore >= 8 && winBefore <= 92) classification = 'Great';
    }
  } else if ((classification === 'Inaccuracy' || classification === 'Mistake') && prevLoss >= 0.10 && winBefore >= 60) {
    // Miss: the opponent just erred and this move fails to punish it.
    classification = 'Miss';
  }

  return { classification, loss: lossPoints, winBefore, winAfter, accuracy: moveAccuracy(winBefore, winAfter) };
}

function standardDeviation(values) {
  const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
  return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) * (v - mean), 0) / values.length);
}

// Game accuracy for each colour (Lichess method: average of the volatility-weighted
// mean and the harmonic mean of the per-move accuracies).
// winPercents: White win chance for every position (length = moves + 1).
export function gameAccuracy(winPercents, moves) {
  const result = { w: null, b: null };
  if (!moves.length || winPercents.length < 2) return result;
  const windowSize = clamp(Math.floor(winPercents.length / 10), 2, 8);
  const windows = [];
  const first = winPercents.slice(0, windowSize);
  for (let i = 0; i < Math.min(windowSize, winPercents.length) - 2; i += 1) windows.push(first);
  if (winPercents.length <= windowSize) windows.push(winPercents);
  else for (let i = 0; i + windowSize <= winPercents.length; i += 1) windows.push(winPercents.slice(i, i + windowSize));
  ['w', 'b'].forEach(color => {
    let weightSum = 0;
    let weighted = 0;
    let inverse = 0;
    let count = 0;
    moves.forEach((move, i) => {
      if (move.color !== color) return;
      const weight = clamp(standardDeviation(windows[Math.min(i, windows.length - 1)]), 0.5, 12);
      weighted += move.accuracy * weight;
      weightSum += weight;
      inverse += 1 / Math.max(move.accuracy, 0.01);
      count += 1;
    });
    if (count) result[color] = (weighted / weightSum + count / inverse) / 2;
  });
  return result;
}

// evals[i] = evaluation of the position after i plies (evals[0] = start position).
// Works on partial data: only moves whose before/after evaluations exist are classified.
export function classifyGame(plies, evals) {
  const moves = [];
  let prevLoss = 0;
  for (let i = 0; i < plies.length; i += 1) {
    const evBefore = evals[i];
    const evAfter = evals[i + 1];
    if (!evBefore || !evAfter) break;
    const result = classifyMove(plies[i], evBefore, evAfter, prevLoss);
    moves.push({ ...plies[i], ...result, bestmove: evBefore.bestmove, evalBefore: evBefore, evalAfter: evAfter });
    prevLoss = result.loss / 100;
  }
  const winPercents = evals.slice(0, moves.length + 1).map(whiteWinPercent);
  const counts = { w: {}, b: {} };
  moves.forEach(move => { counts[move.color][move.classification] = (counts[move.color][move.classification] || 0) + 1; });
  return { moves, winPercents, accuracy: gameAccuracy(winPercents, moves), counts };
}

// ---------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------
export function describeMove(move) {
  if (!move) return '';
  const lost = Math.max(1, Math.round(move.loss));
  const before = moverMate(move.evalBefore, move.color);
  const after = moverMate(move.evalAfter, move.color);
  let mateNote = '';
  if (before !== null && before > 0 && !(after !== null && after > 0)) mateNote = ' You had a forced mate in ' + before + '.';
  else if (after !== null && after < 0) mateNote = ' This allows mate in ' + Math.abs(after) + '.';
  switch (move.classification) {
    case 'Brilliant': return 'A sacrifice that the engine confirms works. Superb find.';
    case 'Great': return 'The only move that keeps the position under control. Well found.';
    case 'Best': return 'The engine’s top choice.';
    case 'Excellent': return 'Almost as strong as the best move.';
    case 'Good': return 'A solid move, though there was something a little better.';
    case 'Book': return 'A known opening move.';
    case 'Forced': return 'The only legal move.';
    case 'Inaccuracy': return 'Not the most precise. It cost about ' + lost + '% of your winning chances.' + mateNote;
    case 'Mistake': return 'This gives away about ' + lost + '% of your winning chances.' + mateNote;
    case 'Miss': return 'Your opponent slipped, but this does not take advantage of it.' + mateNote;
    case 'Blunder': return 'A serious error that costs about ' + lost + '% of your winning chances.' + mateNote;
    default: return '';
  }
}

// Replays a list of UCI moves from `fen` and returns [{ san, color, moveNo }].
export function uciLineToSan(fen, uciMoves, maxPlies = 8) {
  const out = [];
  let game;
  try { game = new Chess(fen); } catch (error) { return out; }
  let moveNo = Number(fen.split(' ')[5]) || 1;
  for (const uci of (uciMoves || []).slice(0, maxPlies)) {
    const parts = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/i.exec(uci);
    if (!parts) break;
    let move = null;
    try { move = game.move({ from: parts[1], to: parts[2], promotion: parts[3] ? parts[3].toLowerCase() : undefined }); } catch (error) { move = null; }
    if (!move) break;
    out.push({ san: move.san, color: move.color, moveNo });
    if (move.color === 'b') moveNo += 1;
  }
  return out;
}

// [{san,color,moveNo}] -> "12. Nf3 Nc6 13. Bc4"  (starts with "12… Nc6" if Black is first)
export function formatSanLine(items) {
  let text = '';
  items.forEach((item, i) => {
    if (item.color === 'w') text += (text ? ' ' : '') + item.moveNo + '. ' + item.san;
    else text += (text ? ' ' : '') + (i === 0 ? item.moveNo + '… ' : '') + item.san;
  });
  return text;
}

export function uciToSan(fen, uci) {
  const line = uciLineToSan(fen, uci ? [uci] : [], 1);
  return line.length ? line[0].san : '';
}

// Mix a #rrggbb colour towards another one (amount 0..1).
export function blendHex(base, tint, amount) {
  const parse = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  const a = parse(base);
  const b = parse(tint);
  return '#' + a.map((v, i) => Math.round(v + (b[i] - v) * amount).toString(16).padStart(2, '0')).join('');
}
