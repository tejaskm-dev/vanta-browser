// MazeLang ("The Path") layered high-DPI PNG keycap renderer and aligned BoardOverlay.
// Exact 5x5 core geometry synced with tools/build-path-pngs.py:
//   Core box: [21..79] -> cell size 11.6 -> Track A = 38.4, Track B = 61.6.
import { DIRS, OPP, getNeighbor, trackList } from './model.js';
import { analyzeSeams, buildPathSegments } from './solver.js';
import {
  PATH_EDGES, blindNotchSrc, exitSealSrc, glyphSrc, plateSrc, stateSrc,
} from './assets.js';

export const TRACK_POS = { A: 38.4, B: 61.6 };
export const BOARD_CELL = 100;
export const BOARD_GAP = 12;
export const BOARD_PAD = 34;

export function TileGlyph({
  cell,
  size = 72,
  skin = 'vanta',
  variant = 'full', // 'tl' | 'full' | 'br' (matches Echo Weaver column chamfers!)
  showNumber = false,
  selected = false,
  pulseStart = false,
  inSeq = false,
  seqIndex = -1,
  badStep = false,
  compact = false,
}) {
  if (!cell) return null;

  const blinds = [];
  if (cell.kind === 'normal' || cell.kind === 'start') {
    for (const d of DIRS) {
      const bt = cell.blindNotches?.[d];
      if (!bt || cell.ports[d]?.includes(bt)) continue;
      const src = blindNotchSrc(d, bt, skin);
      if (src) blinds.push(<img key={`bl-${d}`} src={src} alt="" className="kp-art-layer" draggable={false} />);
    }
  }

  const activeState = badStep
    ? stateSrc('bad', variant)
    : inSeq
      ? stateSrc('inseq', variant)
      : selected
        ? stateSrc('selected', variant)
        : null;

  const artCls = [
    'kp-art',
    `kp-skin-${skin}`,
    `kp-kind-${cell.kind}`,
    selected ? 'is-sel' : '',
    inSeq ? 'is-inseq' : '',
    badStep ? 'is-bad' : '',
    compact ? 'is-compact' : '',
  ].filter(Boolean).join(' ');

  return (
    <span className={artCls} style={{ width: size, height: size }} aria-hidden="true">
      <img src={plateSrc(skin, variant)} alt="" className="kp-art-layer" draggable={false} />
      <img src={glyphSrc(cell, skin)} alt="" className="kp-art-layer kp-glyph-layer" draggable={false} />
      {blinds}
      {cell.kind === 'start' && pulseStart && (
        <img src={stateSrc('start-ring', variant)} alt="" className="kp-art-layer kp-start-ring-img" draggable={false} />
      )}
      {activeState && <img src={activeState} alt="" className="kp-art-layer" draggable={false} />}
      {showNumber && !compact && <span className="kp-art-num">{cell.code}</span>}
      {inSeq && seqIndex >= 0 && !compact && (
        <span className={`kp-art-step ${badStep ? 'is-bad' : ''}`}>{seqIndex + 1}</span>
      )}
    </span>
  );
}

export function cellOrigin(r, c) {
  return [
    BOARD_PAD + c * (BOARD_CELL + BOARD_GAP),
    BOARD_PAD + r * (BOARD_CELL + BOARD_GAP),
  ];
}

function portPoint(r, c, dir, track = 'A', inset = 0) {
  const [ox, oy] = cellOrigin(r, c);
  const tp = TRACK_POS[track || 'A'];
  if (dir === 'N') return [ox + tp, oy + inset];
  if (dir === 'S') return [ox + tp, oy + BOARD_CELL - inset];
  if (dir === 'W') return [ox + inset, oy + tp];
  return [ox + BOARD_CELL - inset, oy + tp];
}

export function BoardOverlay({
  puzzle,
  skin = 'vanta',
  showTracks = false,
  showExits = false,
  trace = null,
  highlightPath = null,
  onToggleExit = null,
}) {
  const totalRows = puzzle.rows + (puzzle.footerCols?.length ? 1 : 0);
  const vw = BOARD_PAD * 2 + puzzle.cols * BOARD_CELL + (puzzle.cols - 1) * BOARD_GAP;
  const vh = BOARD_PAD * 2 + totalRows * BOARD_CELL + (totalRows - 1) * BOARD_GAP;

  const seams = showTracks ? analyzeSeams(puzzle) : null;
  const exitMap = new Map((puzzle.exits || []).map(ex => [`${ex.cellId}:${ex.dir}`, ex]));

  const buildPolylinePoints = (pathIds, exitDir = null) => {
    if (!pathIds?.length) return '';
    const segs = buildPathSegments(puzzle, pathIds, exitDir);
    const pts = [];
    for (const s of segs) {
      const [ox, oy] = cellOrigin(s.r, s.c);
      if (s.inDir) {
        const [ix, iy] = portPoint(s.r, s.c, s.inDir, s.inTrack, 0);
        pts.push(`${ix},${iy}`);
      }
      if (s.inDir && s.outDir) {
        const isInV = s.inDir === 'N' || s.inDir === 'S';
        const isOutV = s.outDir === 'N' || s.outDir === 'S';
        if (isInV && isOutV) {
          pts.push(`${ox + TRACK_POS[s.inTrack || 'A']},${oy + 50}`);
          pts.push(`${ox + TRACK_POS[s.outTrack || 'A']},${oy + 50}`);
        } else if (!isInV && !isOutV) {
          pts.push(`${ox + 50},${oy + TRACK_POS[s.inTrack || 'A']}`);
          pts.push(`${ox + 50},${oy + TRACK_POS[s.outTrack || 'A']}`);
        } else if (isInV) {
          pts.push(`${ox + TRACK_POS[s.inTrack || 'A']},${oy + TRACK_POS[s.outTrack || 'A']}`);
        } else {
          pts.push(`${ox + TRACK_POS[s.outTrack || 'A']},${oy + TRACK_POS[s.inTrack || 'A']}`);
        }
      } else {
        pts.push(`${ox + 50},${oy + 50}`);
      }
      if (s.outDir) {
        const [ex, ey] = portPoint(s.r, s.c, s.outDir, s.outTrack, s.id === segs[segs.length - 1].id && exitDir ? -18 : 0);
        pts.push(`${ex},${ey}`);
      }
    }
    return pts.join(' ');
  };

  const outerMarks = [];
  if (showExits || showTracks) {
    for (const cell of Object.values(puzzle.cells)) {
      if (cell.kind === 'broken') continue;
      for (const d of DIRS) {
        if (getNeighbor(puzzle, cell, d)) continue;
        const p = cell.kind === 'blank' ? 'AB' : cell.ports[d];
        const ex = exitMap.get(`${cell.id}:${d}`);
        if (!p && !ex) continue;
        const tr = (p && p[0]) || 'A';
        const [px, py] = portPoint(cell.r, cell.c, d, tr, -14);
        const rot = d === 'N' ? -90 : d === 'S' ? 90 : d === 'W' ? 180 : 0;
        const exImg = skin === 'vanta' ? exitSealSrc(d) : null;
        outerMarks.push(
          <g
            key={`ox-${cell.id}-${d}`}
            transform={`translate(${px}, ${py})`}
            className={`kp-exit-mark ${ex ? 'is-labeled' : ''}`}
            style={onToggleExit ? { pointerEvents: 'auto', cursor: 'pointer' } : undefined}
            onClick={onToggleExit ? e => { e.stopPropagation(); onToggleExit(cell.id, d); } : undefined}
          >
            {exImg ? (
              <image href={exImg} x={ex ? -16 : -13} y={ex ? -16 : -13} width={ex ? 32 : 26} height={ex ? 32 : 26} />
            ) : (
              <g transform={`rotate(${rot})`}>
                <path d="M -8 -7 L 4 0 L -8 7 Z" fill={ex ? 'var(--kp-trace)' : 'var(--kp-seam-ok)'} />
              </g>
            )}
            {ex && (
              <text
                x={d === 'W' ? -18 : d === 'E' ? 18 : 0}
                y={d === 'N' ? -17 : d === 'S' ? 24 : 4}
                textAnchor={d === 'W' ? 'end' : d === 'E' ? 'start' : 'middle'}
                className="kp-exit-label"
              >
                {ex.label}
              </text>
            )}
          </g>
        );
      }
    }
  }

  return (
    <svg className="kp-overlay" viewBox={`0 0 ${vw} ${vh}`} aria-hidden="true">
      {seams && (
        <g className="kp-seams">
          {seams.aligned.map((s, i) => {
            const a = puzzle.cells[s.fromId];
            return trackList(s.tracks).map(tr => {
              const [x1, y1] = portPoint(a.r, a.c, s.dir, tr, 10);
              const b = puzzle.cells[s.toId];
              const [x2, y2] = portPoint(b.r, b.c, OPP[s.dir], tr, 10);
              if (skin === 'vanta' && !s.blank) {
                const mx = (x1 + x2) / 2;
                const my = (y1 + y2) / 2;
                const isH = s.dir === 'E' || s.dir === 'W';
                return (
                  <image
                    key={`al-${i}-${tr}`}
                    href={isH ? PATH_EDGES['seam-ok-h'] : PATH_EDGES['seam-ok-v']}
                    x={mx - (isH ? 18 : 6)} y={my - (isH ? 6 : 18)}
                    width={isH ? 36 : 12} height={isH ? 12 : 36}
                    opacity="0.92"
                  />
                );
              }
              return (
                <line
                  key={`al-${i}-${tr}`}
                  x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke={s.blank ? 'var(--kp-blank-seam)' : 'var(--kp-seam-ok)'}
                  strokeWidth="4" strokeLinecap="round" opacity="0.85"
                />
              );
            });
          })}
          {seams.mismatched.map((s, i) => {
            const a = puzzle.cells[s.fromId];
            const b = puzzle.cells[s.toId];
            const [ax, ay] = portPoint(a.r, a.c, s.dir, s.fromPort[0], 0);
            const [bx, by] = portPoint(b.r, b.c, OPP[s.dir], s.toPort[0], 0);
            const mx = (ax + bx) / 2;
            const my = (ay + by) / 2;
            return (
              <g key={`mm-${i}`} className="kp-mismatch">
                <line x1={ax} y1={ay} x2={bx} y2={by} stroke="var(--kp-bad)" strokeWidth="3" strokeDasharray="4 4" opacity="0.85" />
                {skin === 'vanta' ? (
                  <image href={PATH_EDGES['seam-bad']} x={mx - 12} y={my - 12} width="24" height="24" />
                ) : (
                  <path d={`M ${mx - 6} ${my - 6} L ${mx + 6} ${my + 6} M ${mx + 6} ${my - 6} L ${mx - 6} ${my + 6}`} stroke="var(--kp-bad)" strokeWidth="3" strokeLinecap="round" />
                )}
              </g>
            );
          })}
          {seams.doubleBlanks.map((s, i) => {
            const a = puzzle.cells[s.fromId];
            const b = puzzle.cells[s.toId];
            const [ax, ay] = cellOrigin(a.r, a.c);
            const [bx, by] = cellOrigin(b.r, b.c);
            const mx = (ax + bx) / 2 + 50;
            const my = (ay + by) / 2 + 50;
            return (
              <g key={`db-${i}`}>
                <circle cx={mx} cy={my} r="10" fill="var(--kp-bad)" />
                <text x={mx} y={my + 4} textAnchor="middle" fill="#fff" fontSize="11" fontWeight="800">2×</text>
              </g>
            );
          })}
        </g>
      )}

      {outerMarks}

      {highlightPath?.path?.length > 0 && (
        <polyline
          points={buildPolylinePoints(highlightPath.path, highlightPath.exitDir)}
          fill="none" stroke="var(--kp-sol)" strokeWidth="7.5"
          strokeLinecap="round" strokeLinejoin="round" opacity="0.92" className="kp-trace-line"
        />
      )}

      {trace?.seqIds?.length > 0 && (() => {
        const goodIds = trace.brokenAt >= 0 ? trace.seqIds.slice(0, trace.brokenAt) : trace.seqIds;
        const badCell = trace.brokenAt >= 0 ? puzzle.cells[trace.seqIds[trace.brokenAt]] : null;
        return (
          <g>
            {goodIds.length > 0 && (
              <polyline
                points={buildPolylinePoints(goodIds, trace.brokenAt < 0 ? trace.exitDir : null)}
                fill="none" stroke={trace.brokenAt >= 0 ? 'var(--kp-bad)' : 'var(--kp-trace)'}
                strokeWidth="7.5" strokeLinecap="round" strokeLinejoin="round" className="kp-trace-line"
              />
            )}
            {badCell && (() => {
              const [bx, by] = cellOrigin(badCell.r, badCell.c);
              return (
                <path
                  d={`M ${bx + 32} ${by + 32} L ${bx + 68} ${by + 68} M ${bx + 68} ${by + 32} L ${bx + 32} ${by + 68}`}
                  stroke="var(--kp-bad)" strokeWidth="8" strokeLinecap="round"
                />
              );
            })()}
          </g>
        );
      })()}
    </svg>
  );
}
