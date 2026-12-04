// Stockfish access for Royal Gambit (local engine via dawikk-stockfish + online fallback).
//
// All scores are returned from WHITE's point of view: `evaluation` is in pawns and
// `mate` is positive when White mates. `lines` holds one entry per MultiPV line.
import Stockfish from 'dawikk-stockfish';

let localEngineInit = null;
let localEngineQueue = Promise.resolve();

function waitForUciMessage(target, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (err) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      unsubscribe();
      if (err) reject(err); else resolve(true);
    };
    const timer = setTimeout(() => finish(new Error('Local Stockfish did not respond with ' + target)), timeoutMs);
    const unsubscribe = Stockfish.addMessageListener(message => {
      const line = String(message && (message.line || message.message || message));
      if (line.trim() === target || line.includes(target)) finish();
    });
  });
}

async function sendUciAndWait(command, target, timeoutMs = 8000) {
  const waiting = waitForUciMessage(target, timeoutMs);
  await Stockfish.sendCommand(command);
  await waiting;
}

async function ensureLocalEngineReady() {
  if (!localEngineInit) {
    localEngineInit = (async () => {
      // The library only forwards the most recent engine message every few
      // milliseconds, so keep the interval short. Even so a fast search can lose
      // its final "info ... score" line to the "bestmove" line, which is why a
      // review search must be validated (see requireScore below).
      Stockfish.setConfig({
        throttling: { analysisInterval: 50, messageInterval: 50 },
        events: { emitMessage: true, emitAnalysis: true, emitBestMove: true }
      });
      const ok = await Stockfish.init();
      if (ok === false) throw new Error('Local Stockfish initialization failed');
      await sendUciAndWait('uci', 'uciok');
      await sendUciAndWait('isready', 'readyok');
      return true;
    })().catch(error => { localEngineInit = null; throw error; });
  }
  return localEngineInit;
}

// options.movetime  - search for this many ms instead of to a fixed depth. A search that
//                     lasts a while keeps streaming "info" lines, so scores are not lost.
// options.requireScore - reject (code NO_SCORE) when the engine answered with a move but
//                     no evaluation could be read, instead of silently returning 0.0.
export async function analyzeLocalFen(fen, depth, multipv = 1, options = {}) {
  localEngineQueue = localEngineQueue.catch(() => {}).then(async () => {
    await ensureLocalEngineReady();
    return new Promise(async (resolve, reject) => {
      const sign = (fen.split(' ')[1] || 'w') === 'b' ? -1 : 1; // Stockfish reports from the side to move
      const lines = {};
      let scoreSeen = false;
      let settled = false;
      const finish = (error, value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        unsubscribe();
        if (error) reject(error); else resolve(value);
      };
      const timeoutMs = Math.max(45000, (options.movetime || 0) * 4);
      const timer = setTimeout(() => finish(new Error('Local Stockfish analysis timed out')), timeoutMs);
      const unsubscribe = Stockfish.addMessageListener(message => {
        const line = String(message && (message.line || message.message || message)).trim();
        const cp = line.match(/\bscore\s+cp\s+(-?\d+)/i);
        const mate = line.match(/\bscore\s+mate\s+(-?\d+)/i);
        if ((cp || mate) && !/\b(lowerbound|upperbound)\b/i.test(line)) {
          scoreSeen = true;
          const index = Number((line.match(/\bmultipv\s+(\d+)/i) || [])[1] || 1);
          const entry = lines[index] || (lines[index] = { evaluation: 0, mate: null, continuation: '', depth });
          const d = line.match(/\bdepth\s+(\d+)/i);
          const pv = line.match(/\bpv\s+(.+)$/i);
          if (d) entry.depth = Number(d[1]);
          if (cp) { entry.evaluation = sign * Number(cp[1]) / 100; entry.mate = null; }
          if (mate) entry.mate = sign * Number(mate[1]);
          if (pv) entry.continuation = pv[1].trim();
        }
        const best = line.match(/\bbestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)/i);
        if (best || /\bbestmove\b/i.test(line)) {
          if (best && options.requireScore && !scoreSeen) {
            const error = new Error('Local Stockfish returned a move without an evaluation');
            error.code = 'NO_SCORE';
            finish(error);
            return;
          }
          // "bestmove (none)" means the position has no legal move: answer at once instead of timing out.
          const ordered = Object.keys(lines).map(Number).sort((a, b) => a - b).map(key => lines[key]);
          const primary = ordered[0] || { evaluation: 0, mate: null, continuation: '', depth };
          finish(null, { ...primary, bestmove: best ? best[1] : '', engine: 'Local Stockfish', lines: ordered });
        }
      });
      try {
        await Stockfish.sendCommand('setoption name MultiPV value ' + Math.max(1, multipv));
        await sendUciAndWait('isready', 'readyok');
        await Stockfish.sendCommand('position fen ' + fen);
        await Stockfish.sendCommand(options.movetime ? 'go movetime ' + Math.round(options.movetime) : 'go depth ' + depth);
      } catch (error) { finish(error); }
    });
  });
  return localEngineQueue;
}

export async function analyzeOnlineFen(fen, depth, requireScore = false) {
  // The public API accepts depths up to 15.
  const url = 'https://stockfish.online/api/s/v2.php?fen=' + encodeURIComponent(fen) + '&depth=' + Math.min(15, depth);
  const response = await fetch(url);
  if (!response.ok) throw new Error('Online Stockfish service unavailable');
  const data = await response.json();
  if (data.success === false) throw new Error(data.error || 'Online Stockfish analysis failed');
  if (requireScore) {
    const hasEval = data.evaluation !== undefined && data.evaluation !== null && data.evaluation !== '';
    const hasMate = data.mate !== undefined && data.mate !== null && data.mate !== '';
    if (!hasEval && !hasMate) throw new Error('Online Stockfish returned no evaluation');
  }
  const raw = String(data.bestmove || data.bestMove || '');
  const match = raw.match(/bestmove\s+([a-h][1-8][a-h][1-8][qrbn]?)/i) || raw.match(/^([a-h][1-8][a-h][1-8][qrbn]?)/i);
  return { evaluation: Number(data.evaluation || 0), mate: data.mate, bestmove: match ? match[1] : raw, continuation: data.continuation || '', depth: data.depth || depth, engine: 'Online Stockfish', lines: [] };
}

export async function analyzeFen(fen, depth, mode, multipv = 1) {
  if (mode === 'Online only') return analyzeOnlineFen(fen, depth);
  try {
    return await analyzeLocalFen(fen, depth, multipv);
  } catch (error) {
    if (mode === 'Local only') throw error;
    return analyzeOnlineFen(fen, depth);
  }
}

// Time the local engine gets per position during a review, by depth preset.
export const reviewMovetime = depth => (depth <= 8 ? 300 : depth <= 12 ? 700 : 1500);

// Evaluates one position for the game review. Never returns an evaluation that
// was not actually read from the engine. Returns { raw, mode } where `mode` is the
// engine mode to keep using ('Online only' once the local engine proves unusable).
export async function analyzeForReview(fen, depth, mode, multipv = 2) {
  let lastError = null;
  if (mode !== 'Online only') {
    const base = reviewMovetime(depth);
    for (const factor of [1, 2.5, 5]) {
      try {
        const raw = await analyzeLocalFen(fen, depth, multipv, { movetime: Math.round(base * factor), requireScore: true });
        return { raw, mode };
      } catch (error) {
        lastError = error;
        if (!error || error.code !== 'NO_SCORE') {
          // The engine itself is broken (not just a lost score line): stop retrying it.
          if (mode === 'Local only') throw error;
          mode = 'Online only';
          break;
        }
      }
    }
    if (mode === 'Local only') throw lastError;
  }
  return { raw: await analyzeOnlineFen(fen, depth, true), mode };
}

export async function getStockfishMove(fen, level, mode) {
  const depth = level === 'Hard' ? 14 : level === 'Medium' ? 10 : 6;
  const data = await analyzeFen(fen, depth, mode);
  const raw = String(data.bestmove || '');
  const match = raw.match(/([a-h][1-8][a-h][1-8][qrbn]?)/i);
  if (!match) throw new Error('No legal engine move returned');
  const uci = match[1];
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] || 'q' };
}
