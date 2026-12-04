// UI pieces for the Game Review screen (Chess.com-style).
// All state lives in App.js; these components only draw what they are given.
import React, { memo, useRef } from 'react';
import { View, Text, Pressable, ActivityIndicator, StyleSheet } from 'react-native';
import { CLASS_META, CLASS_ORDER, KEY_CLASSES, FILES, formatEval, describeMove } from './reviewLogic';

const P = {
  panel: '#10271D', panel2: '#193629', line: '#2B4B3A', text: '#F4F0E5', muted: '#A7B5A8',
  gold: '#D9B66F', green: '#C4D99A', ink: '#17251B'
};

// ---------------------------------------------------------------------------
// Small building blocks
// ---------------------------------------------------------------------------
export function ClassBadge({ cls, size = 16 }) {
  const meta = CLASS_META[cls];
  if (!meta) return null;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: meta.color, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: Math.max(7, size * 0.52), fontWeight: '900', includeFontPadding: false, textAlignVertical: 'center' }}>{meta.symbol}</Text>
    </View>
  );
}

// Vertical evaluation bar. White at the bottom unless the board is flipped.
export function EvalBar({ height, whitePercent, label, flipped }) {
  const pct = Math.max(3, Math.min(97, whitePercent));
  const whiteLeads = whitePercent >= 50;
  const labelAtBottom = flipped ? !whiteLeads : whiteLeads;
  const black = <View key="b" style={{ flex: 100 - pct, backgroundColor: '#403d39' }} />;
  const white = <View key="w" style={{ flex: pct, backgroundColor: '#f1f1ef' }} />;
  return (
    <View style={[s.evalBar, { height }]}>
      {flipped ? [white, black] : [black, white]}
      <Text numberOfLines={1} style={[s.evalLabel, labelAtBottom ? { bottom: 2 } : { top: 2 }, { color: whiteLeads ? '#403d39' : '#f1f1ef' }]}>{label}</Text>
    </View>
  );
}

function Arrow({ from, to, cell, color }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.sqrt(dx * dx + dy * dy);
  if (length < 2) return null;
  const ux = dx / length;
  const uy = dy / length;
  const angle = Math.atan2(dy, dx) * 180 / Math.PI;
  const thick = cell * 0.2;
  const headLen = cell * 0.42;
  const headH = cell * 0.54;
  const startPad = cell * 0.14;
  const tipPad = cell * 0.1;
  const shaftLen = Math.max(1, length - startPad - tipPad - headLen);
  const shaftCx = from.x + ux * (startPad + shaftLen / 2);
  const shaftCy = from.y + uy * (startPad + shaftLen / 2);
  const headCx = from.x + ux * (startPad + shaftLen + headLen / 2);
  const headCy = from.y + uy * (startPad + shaftLen + headLen / 2);
  return (
    <>
      <View style={{ position: 'absolute', left: shaftCx - shaftLen / 2, top: shaftCy - thick / 2, width: shaftLen, height: thick, backgroundColor: color, transform: [{ rotate: angle + 'deg' }] }} />
      <View style={{
        position: 'absolute', left: headCx - headLen / 2, top: headCy - headH / 2, width: 0, height: 0,
        borderLeftWidth: headLen, borderTopWidth: headH / 2, borderBottomWidth: headH / 2,
        borderLeftColor: color, borderTopColor: 'transparent', borderBottomColor: 'transparent',
        transform: [{ rotate: angle + 'deg' }]
      }} />
    </>
  );
}

// Arrow + rating badge drawn on top of the board squares.
// badge: { square, cls }   arrow: { from, to, color }
export function BoardOverlay({ boardSize, flipped, badge, arrow }) {
  const inner = boardSize - 4; // the board has a 2px border on every side
  const cell = inner / 8;
  const origin = square => {
    const file = FILES.indexOf(square[0]);
    const rank = Number(square[1]);
    return { x: (flipped ? 7 - file : file) * cell, y: (flipped ? rank - 1 : 8 - rank) * cell };
  };
  const centre = square => { const o = origin(square); return { x: o.x + cell / 2, y: o.y + cell / 2 }; };
  let badgeNode = null;
  if (badge && CLASS_META[badge.cls]) {
    const o = origin(badge.square);
    const size = cell * 0.46;
    badgeNode = (
      <View style={{ position: 'absolute', left: Math.min(o.x + cell - size * 0.8, inner - size), top: Math.max(o.y - size * 0.2, 0) }}>
        <ClassBadge cls={badge.cls} size={size} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {arrow && <Arrow from={centre(arrow.from)} to={centre(arrow.to)} cell={cell} color={arrow.color} />}
      {badgeNode}
    </View>
  );
}

export function PlayerBar({ name, rating, color, accuracy }) {
  return (
    <View style={s.playerBar}>
      <View style={[s.playerDot, { backgroundColor: color === 'w' ? '#f1f1ef' : '#26302a' }]} />
      <Text style={s.playerBarName} numberOfLines={1}>{name}{rating ? <Text style={s.playerBarRating}>  ({rating})</Text> : null}</Text>
      {accuracy !== null && accuracy !== undefined && <View style={s.accuracyPill}><Text style={s.accuracyPillText}>{accuracy.toFixed(1)}%</Text></View>}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Navigation
// ---------------------------------------------------------------------------
export function ReviewControls({ ply, total, autoPlay, onFirst, onPrev, onNext, onLast, onAuto, onFlip, onPrevKey, onNextKey, hasKeyMoments }) {
  const Btn = ({ label, onPress, disabled, wide, active }) => (
    <Pressable onPress={onPress} disabled={disabled} style={[s.navBtn, wide && s.navBtnWide, active && s.navBtnActive, disabled && s.navBtnDisabled]}>
      <Text style={[s.navBtnText, active && s.navBtnTextActive]}>{label}</Text>
    </Pressable>
  );
  return (
    <View style={{ width: '100%', gap: 8 }}>
      <View style={s.navRow}>
        <Btn label="⇅" onPress={onFlip} />
        <Btn label="«" onPress={onFirst} disabled={ply <= 0} />
        <Btn label="◀" onPress={onPrev} disabled={ply <= 0} />
        <Btn label={autoPlay ? 'Stop' : 'Auto'} onPress={onAuto} wide active={autoPlay} disabled={ply >= total && !autoPlay} />
        <Btn label="▶" onPress={onNext} disabled={ply >= total} />
        <Btn label="»" onPress={onLast} disabled={ply >= total} />
      </View>
      {hasKeyMoments && (
        <View style={s.navRow}>
          <Btn label="◀ Previous key moment" onPress={onPrevKey} wide />
          <Btn label="Next key moment ▶" onPress={onNextKey} wide />
        </View>
      )}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Coach card for the move being viewed
// ---------------------------------------------------------------------------
export function ReviewCoach({ ply, move, plyData, bestSan, engineEval, engineLine, openingName, analysed, analysing, canShowBest, bestVisible, onToggleBest, onAnalyse }) {
  const meta = move ? CLASS_META[move.classification] : null;
  const moveText = plyData ? plyData.fullMove + (plyData.color === 'w' ? '. ' : '… ') + plyData.san : '';
  let title;
  let body = '';
  if (ply === 0) {
    title = 'Game start';
    body = openingName ? 'Opening: ' + openingName + '.' : 'Step through the game with the arrows below.';
  } else if (move) {
    title = moveText + ' is ' + meta.phrase;
    body = describeMove(move);
  } else {
    title = moveText;
    body = analysing ? 'Stockfish has not reached this move yet…' : 'Run the analysis to see how this move was rated.';
  }
  const showBestRow = move && canShowBest && bestSan;
  return (
    <View style={s.coach}>
      <View style={s.coachHeadRow}>
        {meta ? <ClassBadge cls={move.classification} size={30} /> : <View style={s.coachStartIcon}><Text style={s.coachStartIconText}>♟</Text></View>}
        <View style={{ flex: 1 }}>
          <Text style={[s.coachTitle, meta && { color: meta.color }]}>{title}</Text>
          {!!body && <Text style={s.coachBody}>{body}</Text>}
        </View>
      </View>
      {showBestRow && (
        <View style={s.bestRow}>
          <Text style={s.bestText}>Best was <Text style={s.bestSan}>{bestSan}</Text></Text>
          <Pressable onPress={onToggleBest} style={s.bestBtn}><Text style={s.bestBtnText}>{bestVisible ? 'Hide arrow' : 'Show arrow'}</Text></Pressable>
        </View>
      )}
      {analysed && engineEval && (
        <View style={s.engineBox}>
          <Text style={s.engineEval}>{formatEval(engineEval)}</Text>
          <Text style={s.engineLine} numberOfLines={3}>{engineLine || (engineEval.terminal ? 'Game over' : 'No line available')}</Text>
        </View>
      )}
      {!analysed && !analysing && (
        <Pressable onPress={onAnalyse} style={s.analyseBtn}><Text style={s.analyseBtnText}>▶  Analyse game with Stockfish</Text></Pressable>
      )}
    </View>
  );
}

export function AnalysisProgress({ done, total, onStop }) {
  const pct = Math.max(3, Math.min(100, (done / Math.max(1, total)) * 100));
  return (
    <View style={s.progressCard}>
      <View style={s.progressRow}>
        <ActivityIndicator color="#9bd56a" />
        <View style={{ flex: 1 }}>
          <Text style={s.progressTitle}>Analysing game</Text>
          <Text style={s.progressSub}>{done} / {total} positions</Text>
        </View>
        <Pressable onPress={onStop} style={s.stopBtn}><Text style={s.stopBtnText}>Stop</Text></Pressable>
      </View>
      <View style={s.progressTrack}><View style={[s.progressFill, { width: pct + '%' }]} /></View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Advantage graph
// ---------------------------------------------------------------------------
const GraphBars = memo(function GraphBars({ winPercents, count }) {
  const columns = [];
  for (let i = 0; i < count; i += 1) {
    const pct = winPercents[i];
    columns.push(
      <View key={i} style={s.graphCol}>
        {pct !== undefined && <View style={{ height: pct + '%', backgroundColor: '#f1f1ef' }} />}
      </View>
    );
  }
  return <View style={s.graphBars}>{columns}</View>;
});

// count = number of positions (plies + 1). Tap anywhere to jump to that position.
export function EvalGraph({ winPercents, count, ply, moves, onSelect }) {
  const widthRef = useRef(0);
  return (
    <View style={s.graphCard}>
      <Text style={s.graphTitle}>ADVANTAGE</Text>
      <Pressable
        style={s.graphWrap}
        onLayout={event => { widthRef.current = event.nativeEvent.layout.width; }}
        onPress={event => {
          const width = widthRef.current;
          if (!width) return;
          const index = Math.floor((event.nativeEvent.locationX / width) * count);
          onSelect(Math.max(0, Math.min(count - 1, index)));
        }}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <GraphBars winPercents={winPercents} count={count} />
          <View style={s.graphMid} />
          {moves.map((move, i) => KEY_CLASSES.includes(move.classification) ? (
            <View key={i} style={[s.graphDot, { left: ((i + 1.5) / count * 100) + '%', backgroundColor: CLASS_META[move.classification].color }]} />
          ) : null)}
          <View style={[s.graphCursor, { left: ((ply + 0.5) / count * 100) + '%' }]} />
        </View>
      </Pressable>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Summary: accuracy + move-quality table
// ---------------------------------------------------------------------------
export function ReviewSummary({ whiteName, blackName, accuracy, counts, openingName, complete }) {
  const rows = CLASS_ORDER.filter(cls => cls !== 'Forced' || (counts.w[cls] || 0) + (counts.b[cls] || 0) > 0);
  const fmt = value => (value === null || value === undefined ? '—' : value.toFixed(1));
  return (
    <View style={s.summary}>
      <Text style={s.summaryEyebrow}>ROYAL GAMBIT · GAME REVIEW{complete ? '' : ' (PARTIAL)'}</Text>
      {!!openingName && <Text style={s.summaryOpening}>{openingName}</Text>}
      <View style={s.accRow}>
        <View style={[s.accCard, { backgroundColor: '#f1f1ef' }]}>
          <Text style={[s.accName, { color: '#403d39' }]} numberOfLines={1}>{whiteName}</Text>
          <Text style={[s.accValue, { color: '#262522' }]}>{fmt(accuracy.w)}</Text>
          <Text style={[s.accCaption, { color: '#6b6963' }]}>ACCURACY</Text>
        </View>
        <View style={[s.accCard, { backgroundColor: '#26302a', borderWidth: 1, borderColor: P.line }]}>
          <Text style={[s.accName, { color: '#cfd6cf' }]} numberOfLines={1}>{blackName}</Text>
          <Text style={[s.accValue, { color: '#f4f0e5' }]}>{fmt(accuracy.b)}</Text>
          <Text style={[s.accCaption, { color: '#97a398' }]}>ACCURACY</Text>
        </View>
      </View>
      <View style={s.tableHead}>
        <Text style={[s.tableName, { flex: 1.6 }]} />
        <Text style={s.tableCount}>W</Text>
        <Text style={s.tableCount}>B</Text>
      </View>
      {rows.map(cls => (
        <View key={cls} style={s.tableRow}>
          <View style={[s.tableName, { flex: 1.6, flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
            <ClassBadge cls={cls} size={18} />
            <Text style={[s.tableLabel, { color: CLASS_META[cls].color }]}>{cls}</Text>
          </View>
          <Text style={s.tableCount}>{counts.w[cls] || 0}</Text>
          <Text style={s.tableCount}>{counts.b[cls] || 0}</Text>
        </View>
      ))}
      <Text style={s.summaryNote}>Accuracy and move ratings come from Stockfish evaluations (a Lichess-style win-chance formula). They are close to Chess.com’s review but not identical. Book moves use the app’s own opening library.</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Clickable move list
// ---------------------------------------------------------------------------
export function ReviewMoveList({ plies, classified, ply, onSelect }) {
  const rows = [];
  plies.forEach(p => {
    const last = rows[rows.length - 1];
    if (p.color === 'w') rows.push({ no: p.fullMove, w: p, b: null });
    else if (last && last.no === p.fullMove && last.w && !last.b) last.b = p;
    else rows.push({ no: p.fullMove, w: null, b: p });
  });
  const cell = p => {
    if (!p) return <View style={s.moveCell} />;
    const info = classified[p.index - 1];
    const active = p.index === ply;
    return (
      <Pressable key={p.index} onPress={() => onSelect(p.index)} style={[s.moveCell, active && s.moveCellActive]}>
        {info ? <ClassBadge cls={info.classification} size={14} /> : <View style={{ width: 14 }} />}
        <Text style={[s.moveCellText, active && s.moveCellTextActive]} numberOfLines={1}>{p.san}</Text>
      </Pressable>
    );
  };
  return (
    <View style={s.moveList}>
      {rows.map(row => (
        <View key={row.no + (row.w ? 'w' : 'b')} style={s.moveRowItem}>
          <Text style={s.moveNo}>{row.no}.</Text>
          {cell(row.w)}
          {cell(row.b)}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  evalBar: { width: 24, borderRadius: 4, overflow: 'hidden', borderWidth: 1, borderColor: '#31513D', backgroundColor: '#403d39' },
  evalLabel: { position: 'absolute', left: 0, right: 0, textAlign: 'center', fontSize: 8, fontWeight: '900' },

  playerBar: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, paddingVertical: 7 },
  playerDot: { width: 14, height: 14, borderRadius: 3, borderWidth: 1, borderColor: '#5b6f60' },
  playerBarName: { flex: 1, color: P.text, fontSize: 13, fontWeight: '800' },
  playerBarRating: { color: P.muted, fontWeight: '600', fontSize: 12 },
  accuracyPill: { backgroundColor: '#2b4a31', borderRadius: 10, paddingHorizontal: 9, paddingVertical: 3, borderWidth: 1, borderColor: '#4d7a4e' },
  accuracyPillText: { color: '#b7e08f', fontSize: 11, fontWeight: '900' },

  navRow: { flexDirection: 'row', gap: 6 },
  navBtn: { flex: 1, minHeight: 42, borderRadius: 11, backgroundColor: P.panel2, borderWidth: 1, borderColor: '#3C6049', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
  navBtnWide: { flex: 1.7 },
  navBtnActive: { backgroundColor: P.gold, borderColor: P.gold },
  navBtnDisabled: { opacity: 0.35 },
  navBtnText: { color: '#E5EBDD', fontSize: 14, fontWeight: '900' },
  navBtnTextActive: { color: P.ink },

  coach: { width: '100%', backgroundColor: '#1b3226', borderRadius: 14, borderWidth: 1, borderColor: P.line, padding: 12, gap: 10 },
  coachHeadRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  coachStartIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#34483a', alignItems: 'center', justifyContent: 'center' },
  coachStartIconText: { color: P.text, fontSize: 16 },
  coachTitle: { color: P.text, fontSize: 16, fontWeight: '900' },
  coachBody: { color: P.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
  bestRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, backgroundColor: '#142a1f', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  bestText: { color: P.muted, fontSize: 13, fontWeight: '700' },
  bestSan: { color: '#9bd56a', fontWeight: '900' },
  bestBtn: { backgroundColor: P.panel2, borderRadius: 8, borderWidth: 1, borderColor: '#3C6049', paddingHorizontal: 10, paddingVertical: 6 },
  bestBtnText: { color: '#E5EBDD', fontSize: 11, fontWeight: '800' },
  engineBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: P.line, paddingTop: 10 },
  engineEval: { minWidth: 54, textAlign: 'center', backgroundColor: '#f1f1ef', color: '#262522', borderRadius: 7, paddingVertical: 4, paddingHorizontal: 6, fontSize: 13, fontWeight: '900', overflow: 'hidden' },
  engineLine: { flex: 1, color: '#cfd6cf', fontSize: 12, lineHeight: 17 },
  analyseBtn: { backgroundColor: P.gold, borderRadius: 12, paddingVertical: 13, alignItems: 'center' },
  analyseBtnText: { color: P.ink, fontSize: 13, fontWeight: '900' },

  progressCard: { width: '100%', backgroundColor: '#1b2b1f', borderWidth: 1, borderColor: '#4a6240', borderRadius: 14, padding: 12, gap: 10 },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  progressTitle: { color: '#9bd56a', fontSize: 14, fontWeight: '900' },
  progressSub: { color: '#b8c4b8', fontSize: 11, marginTop: 1 },
  stopBtn: { backgroundColor: '#3a2a2a', borderRadius: 9, borderWidth: 1, borderColor: '#6e4444', paddingHorizontal: 12, paddingVertical: 8 },
  stopBtnText: { color: '#f2b0b0', fontSize: 12, fontWeight: '900' },
  progressTrack: { height: 7, backgroundColor: '#35433a', borderRadius: 4, overflow: 'hidden' },
  progressFill: { height: 7, backgroundColor: '#8fca59', borderRadius: 4 },

  graphCard: { width: '100%', backgroundColor: P.panel, borderRadius: 14, borderWidth: 1, borderColor: P.line, padding: 12, gap: 8 },
  graphTitle: { color: P.gold, fontSize: 10, fontWeight: '900', letterSpacing: 1.3 },
  graphWrap: { width: '100%', height: 72, borderRadius: 8, overflow: 'hidden', backgroundColor: '#3b3835' },
  graphBars: { flex: 1, flexDirection: 'row' },
  graphCol: { flex: 1, backgroundColor: '#3b3835', justifyContent: 'flex-end' },
  graphMid: { position: 'absolute', left: 0, right: 0, top: '50%', height: 1, backgroundColor: 'rgba(120,120,120,0.55)' },
  graphDot: { position: 'absolute', top: 3, width: 7, height: 7, borderRadius: 4, marginLeft: -3, borderWidth: 1, borderColor: 'rgba(0,0,0,0.35)' },
  graphCursor: { position: 'absolute', top: 0, bottom: 0, width: 2, marginLeft: -1, backgroundColor: '#f7c631' },

  summary: { width: '100%', backgroundColor: '#1b3226', borderRadius: 16, borderWidth: 1, borderColor: P.line, padding: 14, gap: 10 },
  summaryEyebrow: { color: '#9bd56a', fontSize: 10, fontWeight: '900', letterSpacing: 1.3 },
  summaryOpening: { color: P.text, fontSize: 15, fontWeight: '900' },
  accRow: { flexDirection: 'row', gap: 10 },
  accCard: { flex: 1, borderRadius: 12, padding: 12, alignItems: 'center', gap: 2 },
  accName: { fontSize: 12, fontWeight: '800', maxWidth: '100%' },
  accValue: { fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
  accCaption: { fontSize: 9, fontWeight: '900', letterSpacing: 1.2 },
  tableHead: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: P.line, paddingBottom: 4 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 5 },
  tableName: { flex: 1 },
  tableLabel: { fontSize: 13, fontWeight: '800' },
  tableCount: { flex: 0.5, textAlign: 'center', color: P.text, fontSize: 14, fontWeight: '900' },
  summaryNote: { color: '#8da093', fontSize: 10, lineHeight: 15 },

  moveList: { width: '100%', backgroundColor: P.panel, borderRadius: 14, borderWidth: 1, borderColor: P.line, padding: 8, gap: 2 },
  moveRowItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  moveNo: { width: 28, textAlign: 'right', color: '#7d9285', fontSize: 11, fontWeight: '700', paddingRight: 4 },
  moveCell: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 7, paddingHorizontal: 8, borderRadius: 8 },
  moveCellActive: { backgroundColor: '#35553f' },
  moveCellText: { flex: 1, color: '#d8e0d6', fontSize: 13, fontWeight: '700' },
  moveCellTextActive: { color: '#ffffff', fontWeight: '900' }
});
