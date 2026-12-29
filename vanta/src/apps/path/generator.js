// Deterministic procedural MazeLang puzzle generator.
// Builds solvable Echo Weaver-style dual-track keypads with intentional A/B mismatch traps,
// blind decoy notches, optional blank wildcard tiles, broken keys, bridges, and multi-exit branches.
import {
  DIRS, OPP, cellKey, cellList, createEmptyPuzzle, getNeighbor, makePort, trackList,
} from './model.js';
import { analyzePuzzle, lockToSolutions, stepDir } from './solver.js';

function mulberry32(seed) {
  let a = (Number(seed) || 1) >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffle(rng, arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const EXIT_NAMES = ['FLOOR I', 'FLOOR II', 'FLOOR III', 'SANCTUM'];
const EXIT_MSGS = [
  'Primary passage unsealed.',
  'Upper corridor unsealed.',
  'Lower archive unsealed.',
  'Inner chamber unsealed.',
];

// Choose a clean outer cell for the Start tile (prefers footer stub when present).
function pickStartCell(puzzle, rng) {
  const fc = puzzle.footerCols || [];
  if (fc.length) {
    const mid = fc[Math.floor(fc.length / 2)];
    const c = puzzle.cells[cellKey(puzzle.rows, mid)];
    if (c) return c;
  }
  const outer = cellList(puzzle).filter(c => DIRS.some(d => !getNeighbor(puzzle, c, d)));
  return pick(rng, outer);
}

// Grow a winding self-avoiding path from `start` to an outer boundary cell.
function growSpine(puzzle, start, targetLen, rng, avoidCells = new Set()) {
  const best = { path: null, exitDir: null, score: -1 };
  const attempts = 60;
  for (let a = 0; a < attempts; a++) {
    const path = [start];
    const used = new Set([start.id, ...avoidCells]);
    // Prefer heading inward first when starting on a footer stub or edge.
    let cur = start;
    let lastDir = null;
    for (let step = 0; step < Math.max(targetLen + 4, 24); step++) {
      const nbs = DIRS
        .map(d => ({ d, nb: getNeighbor(puzzle, cur, d) }))
        .filter(x => x.nb && !used.has(x.nb.id));
      if (!nbs.length) break;
      // Bias slightly toward turning (more interesting Echo Weaver winding shapes)
      // and away from the start row once we approach targetLen.
      const scored = nbs.map(x => {
        const turns = lastDir && x.d !== lastDir ? 1.4 : 0.7;
        const distStart = Math.abs(x.nb.r - start.r) + Math.abs(x.nb.c - start.c);
        const edgeBonus = path.length + 1 >= targetLen && DIRS.some(ed => !getNeighbor(puzzle, x.nb, ed)) ? 2.5 : 0;
        return { ...x, w: turns + distStart * 0.25 + edgeBonus + rng() * 1.5 };
      });
      scored.sort((x, y) => y.w - x.w);
      const choice = rng() < 0.7 ? scored[0] : pick(rng, scored.slice(0, Math.min(2, scored.length)));
      path.push(choice.nb);
      used.add(choice.nb.id);
      lastDir = choice.d;
      cur = choice.nb;
      if (path.length >= targetLen) {
        const outerDirs = DIRS.filter(d => !getNeighbor(puzzle, cur, d));
        if (outerDirs.length) {
          // Prefer top/side exits away from start
          const exDir = outerDirs.includes('N') ? 'N' : pick(rng, outerDirs);
          const dist = Math.abs(cur.r - start.r) + Math.abs(cur.c - start.c);
          const score = dist * 2 + (path.length === targetLen ? 5 : -Math.abs(path.length - targetLen));
          if (score > best.score) {
            best.path = [...path];
            best.exitDir = exDir;
            best.score = score;
          }
          if (path.length === targetLen && dist >= Math.max(2, Math.floor((puzzle.rows + puzzle.cols) / 2))) {
            return { path: [...path], exitDir: exDir };
          }
        }
      }
    }
    // Accept shorter exit if needed as fallback
    const curOuter = DIRS.filter(d => !getNeighbor(puzzle, cur, d));
    if (path.length >= 3 && curOuter.length && best.score < 0) {
      best.path = [...path];
      best.exitDir = pick(rng, curOuter);
      best.score = path.length * 0.5;
    }
  }
  return best.path ? { path: best.path, exitDir: best.exitDir } : null;
}

export function generatePuzzle(opts = {}) {
  const {
    cols = 4,
    rows = 4,
    footerCols = [],
    seed = Math.floor(Math.random() * 999999) + 1,
    complexity = 0.65,     // 0..1 -> target spine length
    exitCount = 1,         // 1..4
    blankCount = 0,        // 0..4
    brokenCount = 0,       // 0..4
    decoyDensity = 0.72,   // 0..1
    mismatchBias = 0.7,    // 0..1 chance decoy faces wrong track A/B
    blindNotchBias = 0.35, // 0..1
    useBridges = false,
    maxAttempts = 0,
    noConsecutiveBlanks = true,
    allowPathSight = true,
    allowPulseStart = true,
    penalizeBroken = false,
    title = '',
    subtitle = '',
  } = opts;

  const rng = mulberry32(seed);
  const puzzle = createEmptyPuzzle({
    id: `gen-${seed}-${cols}x${rows}`,
    title: title || `Gate #${String(seed).slice(-4)}`,
    subtitle: subtitle || (cols >= 5 ? 'HIGH-CLEARANCE ZONE' : 'PASSKEY REQUIRED'),
    clue: exitCount > 1
      ? `Multiple exits lie beyond the seal. ${noConsecutiveBlanks && blankCount > 0 ? 'Never cross two blank tiles in a row.' : 'Trace each route off the edge.'}`
      : blankCount > 0 && noConsecutiveBlanks
        ? 'Blank keys open all four sides — never step on two in a row.'
        : 'Find the single notch. Follow aligned seams off the grid.',
    author: 'Generator',
    cols,
    rows,
    footerCols,
    rules: { noConsecutiveBlanks, maxAttempts, allowPathSight, allowPulseStart, penalizeBroken },
  });

  const all = cellList(puzzle);
  const totalCells = all.length;
  const maxSpine = Math.max(4, Math.min(totalCells - 1, Math.round(4 + (totalCells - 4) * (0.28 + 0.42 * complexity))));
  const start = pickStartCell(puzzle, rng);
  const main = growSpine(puzzle, start, maxSpine, rng);
  if (!main) {
    // Minimal guaranteed straight fallback
    start.kind = 'start';
    const d = DIRS.find(x => getNeighbor(puzzle, start, x)) || 'N';
    start.ports[d] = 'A';
    return puzzle;
  }

  const paths = [{ cells: main.path, exitDir: main.exitDir }];
  const occupied = new Set(main.path.map(c => c.id));
  const usedOuters = new Set([`${main.path[main.path.length - 1].id}:${main.exitDir}`]);

  // Grow extra branches for multi-exit keypads
  const wantedExits = Math.max(1, Math.min(4, exitCount));
  for (let ex = 1; ex < wantedExits; ex++) {
    let found = null;
    const branchRoots = shuffle(rng, main.path.slice(1, -1));
    for (const root of branchRoots) {
      const sub = growSpine(puzzle, root, 3, rng, occupied);
      if (!sub || sub.path.length < 2) continue;
      const tip = sub.path[sub.path.length - 1];
      const okey = `${tip.id}:${sub.exitDir}`;
      if (usedOuters.has(okey)) continue;
      found = { cells: sub.path, exitDir: sub.exitDir };
      break;
    }
    if (found) {
      paths.push(found);
      found.cells.forEach(c => occupied.add(c.id));
      usedOuters.add(`${found.cells[found.cells.length - 1].id}:${found.exitDir}`);
    }
  }

  // Mark Start tile and assign dual-track A/B ports along every true seam.
  start.kind = 'start';
  const keepEdges = new Set();
  const trackOf = (dir) => (rng() < 0.5 ? 'A' : 'B');

  for (const p of paths) {
    for (let i = 0; i < p.cells.length - 1; i++) {
      const a = p.cells[i];
      const b = p.cells[i + 1];
      const d = stepDir(a, b);
      if (!d) continue;
      const keyAB = `${a.id}:${d}`;
      if (keepEdges.has(keyAB)) continue;
      const tr = trackOf(d);
      a.ports[d] = makePort([...new Set([...trackList(a.ports[d]), tr])]);
      b.ports[OPP[d]] = makePort([...new Set([...trackList(b.ports[OPP[d]]), tr])]);
      keepEdges.add(keyAB);
      keepEdges.add(`${b.id}:${OPP[d]}`);
    }
    const tip = p.cells[p.cells.length - 1];
    const exTr = trackOf(p.exitDir);
    tip.ports[p.exitDir] = makePort([...new Set([...trackList(tip.ports[p.exitDir]), exTr])]);
  }

  // Add optional blank 4-way wildcard tiles on strictly interior spine cells
  // (never start, never outer edge so they don't leak border exits, never adjacent blanks if forbidden).
  const blankIds = new Set();
  const spineInner = shuffle(rng, [...occupied].filter(id => {
    if (id === start.id) return false;
    if (paths.some(p => p.cells[p.cells.length - 1].id === id)) return false;
    const c = puzzle.cells[id];
    return c && DIRS.every(d => !!getNeighbor(puzzle, c, d));
  }));
  for (const id of spineInner) {
    if (blankIds.size >= blankCount) break;
    const cell = puzzle.cells[id];
    if (!cell || cell.kind !== 'normal') continue;
    const openCnt = DIRS.filter(d => cell.ports[d]).length;
    if (openCnt > 2) continue;
    if (noConsecutiveBlanks && DIRS.some(d => {
      const nb = getNeighbor(puzzle, cell, d);
      return nb && blankIds.has(nb.id);
    })) continue;
    cell.kind = 'blank';
    cell.ports = { N: '', E: '', S: '', W: '' };
    blankIds.add(id);
  }

  // Optionally put a subtle overpass on a spine cell that runs straight through (N-S or E-W)
  // AND add crossing decoy ports on the perpendicular axis so it looks like a real bridge!
  if (useBridges) {
    const straightCandidates = shuffle(rng, [...occupied]
      .filter(id => id !== start.id && !blankIds.has(id))
      .map(id => puzzle.cells[id])
      .filter(c => {
        const ns = c.ports.N && c.ports.S && !c.ports.E && !c.ports.W;
        const ew = c.ports.E && c.ports.W && !c.ports.N && !c.ports.S;
        return ns || ew;
      }));
    for (const c of straightCandidates.slice(0, Math.min(2, straightCandidates.length))) {
      c.routing = 'overpass';
      if (c.ports.N && c.ports.S) {
        c.ports.E = rng() < 0.5 ? 'A' : 'B';
        c.ports.W = rng() < 0.5 ? 'A' : 'B';
      } else {
        c.ports.N = rng() < 0.5 ? 'A' : 'B';
        c.ports.S = rng() < 0.5 ? 'A' : 'B';
      }
    }
  }

  // Optional side decoy openings on non-start path tiles (facing either wall or mismatched decoy!)
  for (const id of occupied) {
    const c = puzzle.cells[id];
    if (c.kind !== 'normal' || c.routing !== 'hub') continue;
    for (const d of DIRS) {
      if (c.ports[d]) continue;
      const nb = getNeighbor(puzzle, c, d);
      if (!nb) continue;
      if (rng() < decoyDensity * 0.45) {
        c.ports[d] = rng() < 0.5 ? 'A' : 'B';
      }
    }
  }

  // Place broken decoy keys on non-occupied cells.
  const freeCells = shuffle(rng, all.filter(c => !occupied.has(c.id)));
  const brokenCells = freeCells.slice(0, Math.min(brokenCount, Math.max(0, freeCells.length - 1)));
  for (const b of brokenCells) {
    b.kind = 'broken';
    b.ports = { N: '', E: '', S: '', W: '' };
  }

  // Fill remaining unoccupied normal tiles with convincing dual-track corridors & intentional mismatch traps.
  for (const c of freeCells.slice(brokenCells.length)) {
    const wanted = [];
    for (const d of DIRS) {
      const nb = getNeighbor(puzzle, c, d);
      if (!nb || nb.kind === 'broken') {
        if (!nb && rng() < 0.25) wanted.push([d, rng() < 0.5 ? 'A' : 'B']);
        continue;
      }
      const nbPort = nb.kind === 'blank' ? 'AB' : nb.ports[OPP[d]];
      if (nbPort && rng() < mismatchBias) {
        // Intentional A/B mismatch trap!
        if (nbPort === 'A') wanted.push([d, 'B']);
        else if (nbPort === 'B') wanted.push([d, 'A']);
        else if (rng() < decoyDensity * 0.4) wanted.push([d, rng() < 0.5 ? 'A' : 'B']);
      } else if (rng() < decoyDensity * 0.65) {
        wanted.push([d, rng() < 0.5 ? 'A' : 'B']);
      }
    }
    // Ensure tiles aren't boringly empty — give 2–3 ports where possible.
    if (wanted.length < 2) {
      for (const d of shuffle(rng, DIRS)) {
        if (wanted.some(w => w[0] === d)) continue;
        wanted.push([d, rng() < 0.5 ? 'A' : 'B']);
        if (wanted.length >= 2 + (rng() < 0.4 ? 1 : 0)) break;
      }
    }
    for (const [d, tr] of wanted) c.ports[d] = tr;
    if (useBridges && wanted.length === 4 && rng() < 0.35) {
      c.routing = pick(rng, ['overpass', 'elbow-ne', 'elbow-nw']);
    }
  }

  // Configure labeled exits for multi-exit puzzles.
  if (paths.length > 1) {
    puzzle.exits = paths.map((p, i) => ({
      id: `exit-${i + 1}`,
      cellId: p.cells[p.cells.length - 1].id,
      dir: p.exitDir,
      label: EXIT_NAMES[i] || `EXIT ${i + 1}`,
      message: EXIT_MSGS[i] || 'Destination unsealed.',
    }));
  }

  // Lock out any accidental shortcut exits so every generated puzzle matches its intended solution(s)!
  const intended = paths.map(p => ({
    path: p.cells.map(c => c.id),
    exitCellId: p.cells[p.cells.length - 1].id,
    exitDir: p.exitDir,
  }));
  const locked = lockToSolutions(puzzle, intended);

  // Scatter blind decoy notches on closed interior walls (never alter connectivity!).
  if (blindNotchBias > 0) {
    for (const c of cellList(locked)) {
      if (c.kind !== 'normal') continue;
      for (const d of DIRS) {
        if (c.ports[d]) continue;
        if (rng() < blindNotchBias * 0.42) {
          c.blindNotches[d] = rng() < 0.5 ? 'A' : 'B';
        }
      }
    }
  }

  // Final safety check — if locking ever left a blank adjacent to a branch opening that leaked, keep it clean.
  const check = analyzePuzzle(locked, { maxSolutions: 12 });
  if (!check.solvable) {
    // Restore intended spine seams unconditionally as safety fallback
    for (const p of paths) {
      for (let i = 0; i < p.cells.length - 1; i++) {
        const a = locked.cells[p.cells[i].id];
        const b = locked.cells[p.cells[i + 1].id];
        if (a.kind === 'blank') a.kind = 'normal';
        if (b.kind === 'blank') b.kind = 'normal';
        const d = stepDir(a, b);
        if (d) {
          const tr = trackList(a.ports[d])[0] || trackList(b.ports[OPP[d]])[0] || 'A';
          a.ports[d] = tr;
          b.ports[OPP[d]] = tr;
        }
      }
      const tip = locked.cells[p.cells[p.cells.length - 1].id];
      if (!tip.ports[p.exitDir]) tip.ports[p.exitDir] = 'A';
    }
  }

  return locked;
}
