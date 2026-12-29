// MazeLang solver, live step tracer, seam analyzer, and solvability validator.
import {
  DIRS, DELTA, OPP, cellList, getNeighbor, internalExits, portIntersect, trackList, makePort,
} from './model.js';

// Returns the direction from cell `a` to adjacent cell `b`, or null if not orthogonal neighbors.
export function stepDir(a, b) {
  if (!a || !b) return null;
  const dr = b.r - a.r;
  const dc = b.c - a.c;
  for (const d of DIRS) {
    if (DELTA[d][0] === dr && DELTA[d][1] === dc) return d;
  }
  return null;
}

// Compute matching tracks across the seam leaving `from` in direction `dir` toward `to`.
// Blank tiles act as 4-way wildcard passages connecting both A and B tracks.
export function seamMatch(from, to, dir, rules = {}) {
  if (!from || !to) return { ok: false, reason: 'missing', tracks: '' };
  if (from.kind === 'broken' || to.kind === 'broken') return { ok: false, reason: 'broken', tracks: '' };
  if (from.kind === 'blank' && to.kind === 'blank' && rules.noConsecutiveBlanks) {
    return { ok: false, reason: 'double-blank', tracks: '' };
  }
  const opp = OPP[dir];
  const pf = from.kind === 'blank' ? 'AB' : from.ports[dir];
  const pt = to.kind === 'blank' ? 'AB' : to.ports[opp];
  if (!pf || !pt) return { ok: false, reason: 'wall', tracks: '' };
  const shared = portIntersect(pf, pt);
  if (!shared) return { ok: false, reason: 'mismatch', tracks: '', fromPort: pf, toPort: pt };
  return { ok: true, reason: 'aligned', tracks: shared, fromPort: pf, toPort: pt };
}

// Analyze every internal seam between orthogonal neighbor pairs (each pair visited once: E and S).
export function analyzeSeams(puzzle) {
  const aligned = [];
  const mismatched = [];
  const doubleBlanks = [];
  for (const cell of cellList(puzzle)) {
    for (const dir of ['E', 'S']) {
      const nb = getNeighbor(puzzle, cell, dir);
      if (!nb) continue;
      if (cell.kind === 'broken' || nb.kind === 'broken') continue;
      const opp = OPP[dir];
      const pf = cell.kind === 'blank' ? 'AB' : cell.ports[dir];
      const pt = nb.kind === 'blank' ? 'AB' : nb.ports[opp];
      if (cell.kind === 'blank' && nb.kind === 'blank') {
        if (puzzle.rules?.noConsecutiveBlanks) {
          doubleBlanks.push({ fromId: cell.id, toId: nb.id, dir });
        } else {
          aligned.push({ fromId: cell.id, toId: nb.id, dir, tracks: 'AB', blank: true });
        }
        continue;
      }
      if (!pf || !pt) continue;
      const shared = portIntersect(pf, pt);
      if (shared) {
        aligned.push({
          fromId: cell.id, toId: nb.id, dir, tracks: shared,
          blank: cell.kind === 'blank' || nb.kind === 'blank',
        });
      } else {
        mismatched.push({ fromId: cell.id, toId: nb.id, dir, fromPort: pf, toPort: pt });
      }
    }
  }
  return { aligned, mismatched, doubleBlanks };
}

// List every outer boundary port on the keypad.
export function outerBoundaryPorts(puzzle) {
  const out = [];
  const exitMap = new Map((puzzle.exits || []).map(ex => [`${ex.cellId}:${ex.dir}`, ex]));
  for (const cell of cellList(puzzle)) {
    if (cell.kind === 'broken') continue;
    for (const dir of DIRS) {
      if (getNeighbor(puzzle, cell, dir)) continue;
      const port = cell.kind === 'blank' ? 'AB' : cell.ports[dir];
      if (!port) continue;
      out.push({
        cellId: cell.id,
        dir,
        port,
        exit: exitMap.get(`${cell.id}:${dir}`) || null,
      });
    }
  }
  return out;
}

// Trace a player's entered sequence of cell IDs step by step.
// Returns { valid, complete, brokenAt, reason, steps, exitCandidates, matchedExit, reachableTracks }.
export function traceSequence(puzzle, seqIds) {
  const rules = puzzle.rules || {};
  if (!seqIds?.length) {
    return { valid: true, complete: false, brokenAt: -1, reason: 'empty', steps: [], exitCandidates: [], matchedExit: null };
  }
  const first = puzzle.cells[seqIds[0]];
  if (!first) return { valid: false, complete: false, brokenAt: 0, reason: 'missing', steps: [], exitCandidates: [], matchedExit: null };
  if (first.kind === 'broken') return { valid: false, complete: false, brokenAt: 0, reason: 'broken', steps: [], exitCandidates: [], matchedExit: null };
  if (first.kind !== 'start') return { valid: false, complete: false, brokenAt: 0, reason: 'not-start', steps: [{ id: first.id, ok: false, reason: 'not-start' }], exitCandidates: [], matchedExit: null };

  const startDirs = DIRS.filter(d => first.ports[d]);
  if (!startDirs.length) return { valid: false, complete: false, brokenAt: 0, reason: 'sealed-start', steps: [{ id: first.id, ok: false, reason: 'sealed-start' }], exitCandidates: [], matchedExit: null };

  const visited = new Set([first.id]);
  const steps = [{ id: first.id, ok: true, inDir: null, tracks: '' }];
  // Track the active entry directions into the current tip cell.
  let activeInDirs = new Set([null]); // null means "originating at start"

  for (let i = 1; i < seqIds.length; i++) {
    const prev = puzzle.cells[seqIds[i - 1]];
    const cur = puzzle.cells[seqIds[i]];
    if (!cur) return { valid: false, complete: false, brokenAt: i, reason: 'missing', steps, exitCandidates: [], matchedExit: null };
    if (cur.kind === 'broken') {
      steps.push({ id: cur.id, ok: false, reason: 'broken', fromId: prev.id });
      return { valid: false, complete: false, brokenAt: i, reason: 'broken', steps, exitCandidates: [], matchedExit: null };
    }
    if (visited.has(cur.id)) {
      steps.push({ id: cur.id, ok: false, reason: 'revisit', fromId: prev.id });
      return { valid: false, complete: false, brokenAt: i, reason: 'revisit', steps, exitCandidates: [], matchedExit: null };
    }
    const dir = stepDir(prev, cur);
    if (!dir) {
      steps.push({ id: cur.id, ok: false, reason: 'jump', fromId: prev.id });
      return { valid: false, complete: false, brokenAt: i, reason: 'jump', steps, exitCandidates: [], matchedExit: null };
    }
    const seam = seamMatch(prev, cur, dir, rules);
    if (!seam.ok) {
      steps.push({ id: cur.id, ok: false, reason: seam.reason, fromId: prev.id, dir, fromPort: seam.fromPort, toPort: seam.toPort });
      return { valid: false, complete: false, brokenAt: i, reason: seam.reason, steps, exitCandidates: [], matchedExit: null };
    }
    // Check internal routing of `prev`: at least one active inDir must connect to `dir`.
    let canExit = false;
    for (const inDir of activeInDirs) {
      const outs = inDir === null ? DIRS.filter(d => prev.ports[d]) : internalExits(prev, inDir);
      if (outs.includes(dir)) { canExit = true; break; }
    }
    if (!canExit) {
      steps.push({ id: cur.id, ok: false, reason: 'routing', fromId: prev.id, dir });
      return { valid: false, complete: false, brokenAt: i, reason: 'routing', steps, exitCandidates: [], matchedExit: null };
    }
    visited.add(cur.id);
    activeInDirs = new Set([OPP[dir]]);
    steps.push({ id: cur.id, ok: true, fromId: prev.id, dir, inDir: OPP[dir], tracks: seam.tracks });
  }

  // Check if the final cell can legally exit an outer boundary edge!
  const last = puzzle.cells[seqIds[seqIds.length - 1]];
  const markedExits = puzzle.exits || [];
  const exitMap = new Map(markedExits.map(ex => [`${ex.cellId}:${ex.dir}`, ex]));
  const exitCandidates = [];
  for (const inDir of activeInDirs) {
    const outs = inDir === null ? DIRS.filter(d => last.ports[d]) : internalExits(last, inDir);
    for (const d of outs) {
      if (getNeighbor(puzzle, last, d)) continue;
      const ex = exitMap.get(`${last.id}:${d}`) || null;
      exitCandidates.push({
        cellId: last.id,
        dir: d,
        track: last.kind === 'blank' ? 'AB' : last.ports[d],
        exit: ex,
      });
    }
  }
  // A 1-tile instant exit is disallowed only when submitting a trivial start-only code (unless start actually exits alone and has no neighbor).
  const matchedExit = markedExits.length > 0
    ? (exitCandidates.find(c => c.exit)?.exit || null)
    : null;
  const complete = markedExits.length > 0 ? !!matchedExit : exitCandidates.length > 0;
  return {
    valid: true,
    complete,
    brokenAt: -1,
    reason: complete ? 'complete' : 'incomplete',
    steps,
    exitCandidates,
    matchedExit,
  };
}

// Compute the actual visual waypoints (track-aligned segments) for drawing a path through `seqIds`.
export function buildPathSegments(puzzle, seqIds, exitDir = null) {
  const segs = [];
  for (let i = 0; i < seqIds.length; i++) {
    const cell = puzzle.cells[seqIds[i]];
    if (!cell) break;
    const prev = i > 0 ? puzzle.cells[seqIds[i - 1]] : null;
    const next = i < seqIds.length - 1 ? puzzle.cells[seqIds[i + 1]] : null;
    let inDir = null, inTrack = null, outDir = null, outTrack = null;
    if (prev) {
      const d = stepDir(prev, cell);
      if (d) {
        inDir = OPP[d];
        const sm = seamMatch(prev, cell, d, puzzle.rules);
        inTrack = sm.tracks ? sm.tracks[0] : (cell.ports[inDir]?.[0] || 'A');
      }
    }
    if (next) {
      const d = stepDir(cell, next);
      if (d) {
        outDir = d;
        const sm = seamMatch(cell, next, d, puzzle.rules);
        outTrack = sm.tracks ? sm.tracks[0] : (cell.ports[outDir]?.[0] || 'A');
      }
    } else if (exitDir) {
      outDir = exitDir;
      outTrack = (cell.kind === 'blank' ? 'A' : cell.ports[exitDir]?.[0]) || 'A';
    }
    segs.push({ id: cell.id, r: cell.r, c: cell.c, inDir, inTrack, outDir, outTrack });
  }
  return segs;
}

// Full puzzle solvability analysis & solution enumeration.
export function analyzePuzzle(puzzle, { maxSolutions = 25, maxNodes = 40000 } = {}) {
  const cells = cellList(puzzle);
  const rules = puzzle.rules || {};
  const starts = cells.filter(c => c.kind === 'start');
  const blanks = cells.filter(c => c.kind === 'blank');
  const brokens = cells.filter(c => c.kind === 'broken');
  const blindNotchCount = cells.reduce((sum, c) => sum + DIRS.filter(d => c.blindNotches?.[d]).length, 0);
  const specialRoutingCount = cells.filter(c => c.kind === 'normal' && c.routing !== 'hub').length;
  const seams = analyzeSeams(puzzle);
  const outerPorts = outerBoundaryPorts(puzzle);
  const markedExits = puzzle.exits || [];
  const exitMap = new Map(markedExits.map(ex => [`${ex.cellId}:${ex.dir}`, ex]));

  const warnings = [];
  if (starts.length === 0) warnings.push({ level: 'error', msg: 'No Start tile placed.' });
  if (starts.length > 1) warnings.push({ level: 'warn', msg: `${starts.length} Start tiles placed (usually a keypad has 1).` });
  for (const s of starts) {
    const open = DIRS.filter(d => s.ports[d]);
    if (open.length === 0) warnings.push({ level: 'error', msg: `Start tile #${s.code} has no open notch.` });
    if (open.length > 1) warnings.push({ level: 'warn', msg: `Start tile #${s.code} has ${open.length} openings (Echo Weaver starts have 1).` });
  }
  if (markedExits.length === 0 && outerPorts.length === 0) {
    warnings.push({ level: 'error', msg: 'No open outer boundary edge exists to exit the keypad.' });
  }
  if (seams.doubleBlanks.length > 0 && rules.noConsecutiveBlanks) {
    warnings.push({ level: 'warn', msg: `${seams.doubleBlanks.length} adjacent blank tile pair${seams.doubleBlanks.length === 1 ? '' : 's'} blocked by "No 2× Blank".` });
  }

  const solutions = [];
  const visitedAny = new Set();
  const exitHits = new Map();
  let nodes = 0;
  let truncated = false;
  let deadEnds = 0;

  function dfs(cell, inDir, path, used) {
    if (truncated) return;
    nodes++;
    if (nodes > maxNodes) { truncated = true; return; }
    visitedAny.add(cell.id);
    const outs = inDir === null ? DIRS.filter(d => cell.ports[d]) : internalExits(cell, inDir);
    let advanced = 0;
    for (const dir of outs) {
      const nb = getNeighbor(puzzle, cell, dir);
      if (!nb) {
        // Outer boundary exit!
        const ex = exitMap.get(`${cell.id}:${dir}`) || null;
        if (markedExits.length > 0 && !ex) continue;
        // Skip trivial length-1 exit directly off the start notch unless it's actually the only thing
        if (path.length === 1 && !ex) continue;
        advanced++;
        const key = `${cell.id}:${dir}`;
        exitHits.set(key, (exitHits.get(key) || 0) + 1);
        if (solutions.length < maxSolutions) {
          solutions.push({
            path: [...path],
            codes: path.map(id => puzzle.cells[id].code),
            exitCellId: cell.id,
            exitDir: dir,
            exit: ex,
            length: path.length,
          });
        } else {
          truncated = true;
        }
        continue;
      }
      if (used.has(nb.id)) continue;
      const sm = seamMatch(cell, nb, dir, rules);
      if (!sm.ok) continue;
      advanced++;
      used.add(nb.id);
      path.push(nb.id);
      dfs(nb, OPP[dir], path, used);
      path.pop();
      used.delete(nb.id);
    }
    if (advanced === 0 && path.length > 1) deadEnds++;
  }

  for (const s of starts) {
    const used = new Set([s.id]);
    dfs(s, null, [s.id], used);
  }

  // Sort shortest first for readability
  solutions.sort((a, b) => a.length - b.length);

  // Check marked exit reachability
  const exitStatus = markedExits.map(ex => {
    const key = `${ex.cellId}:${ex.dir}`;
    const cell = puzzle.cells[ex.cellId];
    const portOpen = cell && (cell.kind === 'blank' || !!cell.ports[ex.dir]);
    const isOuter = cell && !getNeighbor(puzzle, cell, ex.dir);
    const count = exitHits.get(key) || 0;
    if (!isOuter) warnings.push({ level: 'error', msg: `Exit "${ex.label}" on #${cell?.code ?? '?'} is not on an outer edge.` });
    else if (!portOpen) warnings.push({ level: 'error', msg: `Exit "${ex.label}" on #${cell?.code ?? '?'} has no open ${ex.dir} port.` });
    else if (count === 0) warnings.push({ level: 'error', msg: `Exit "${ex.label}" cannot be reached from any Start tile.` });
    else if (count > 1) warnings.push({ level: 'warn', msg: `Exit "${ex.label}" has ${count} distinct routes.` });
    return { ...ex, reachable: count > 0, routeCount: count };
  });

  const solvable = markedExits.length > 0
    ? exitStatus.every(e => e.reachable)
    : solutions.length > 0;
  const unique = markedExits.length > 0
    ? exitStatus.every(e => e.routeCount === 1) && !truncated
    : solutions.length === 1 && !truncated;

  if (markedExits.length === 0 && solutions.length > 1) {
    warnings.push({ level: 'warn', msg: `${truncated ? `${maxSolutions}+` : solutions.length} valid exit paths found. Close or mismatch decoy seams for a unique passkey.` });
  }
  if (starts.length > 0 && solutions.length === 0) {
    warnings.push({ level: 'error', msg: 'No valid path reaches an exit from the Start tile.' });
  }

  const reachableCount = visitedAny.size;
  const activeCount = cells.length - brokens.length;
  const unreachableCount = Math.max(0, activeCount - reachableCount);

  // Heuristic difficulty rating
  const avgLen = solutions.length ? solutions[0].length : 0;
  const score =
    avgLen * 1.4 +
    seams.mismatched.length * 1.2 +
    blindNotchCount * 0.7 +
    blanks.length * 1.5 +
    specialRoutingCount * 2.2 +
    Math.max(0, markedExits.length - 1) * 3 +
    Math.min(deadEnds, 10) * 0.8 +
    (cells.length >= 20 ? 5 : cells.length >= 16 ? 2.5 : 0);

  const difficulty = !solvable
    ? 'UNSOLVABLE'
    : score >= 28 ? 'HIGH-CLEARANCE'
    : score >= 17 ? 'CONGREGATION'
    : score >= 9 ? 'ADEPT'
    : 'NOVICE';

  return {
    solvable,
    unique,
    truncated,
    solutionCount: solutions.length,
    solutions,
    exitStatus,
    seams,
    outerPorts,
    starts: starts.map(s => s.id),
    stats: {
      tiles: cells.length,
      reachable: reachableCount,
      unreachable: unreachableCount,
      deadEnds,
      mismatches: seams.mismatched.length,
      aligned: seams.aligned.length,
      blindNotches: blindNotchCount,
      blanks: blanks.length,
      broken: brokens.length,
      bridges: specialRoutingCount,
      shortestLen: solutions.length ? solutions[0].length : 0,
      longestLen: solutions.length ? solutions[solutions.length - 1].length : 0,
      score: Math.round(score),
    },
    difficulty,
    warnings,
  };
}

// Helper for Creator "Auto-fix leaking decoys": given a desired solution path (and exit),
// blocks/mismatches decoy seams outside the kept solution(s) so the puzzle becomes cleanly unique.
export function lockToSolutions(puzzle, keepSolutions) {
  const next = JSON.parse(JSON.stringify(puzzle));
  const keepEdges = new Set();
  const keepCells = new Set();
  const keepOuters = new Set();
  for (const sol of keepSolutions) {
    for (let i = 0; i < sol.path.length; i++) {
      const id = sol.path[i];
      keepCells.add(id);
      if (i + 1 < sol.path.length) {
        const a = next.cells[id];
        const b = next.cells[sol.path[i + 1]];
        const d = stepDir(a, b);
        if (d) {
          keepEdges.add(`${a.id}:${d}`);
          keepEdges.add(`${b.id}:${OPP[d]}`);
        }
      }
    }
    keepOuters.add(`${sol.exitCellId}:${sol.exitDir}`);
  }

  // First, seal any non-kept outer edge ports reachable in the puzzle.
  for (const c of Object.values(next.cells)) {
    if (c.kind === 'broken' || c.kind === 'blank') continue;
    for (const d of DIRS) {
      if (!getNeighbor(next, c, d) && c.ports[d] && !keepOuters.has(`${c.id}:${d}`)) {
        c.ports[d] = '';
      }
    }
  }

  // Iteratively sever the first offending edge of any unintended solution path.
  const keepKeys = new Set(keepSolutions.map(s => s.path.join('>')));
  for (let iter = 0; iter < 150; iter++) {
    const res = analyzePuzzle(next, { maxSolutions: 16 });
    const bad = res.solutions.find(s => !keepKeys.has(s.path.join('>')));
    if (!bad) break;
    let severed = false;
    const mismatchOrSeal = (fromCell, dir, toCell) => {
      const pf = fromCell.kind === 'blank' ? 'AB' : fromCell.ports[dir];
      const opp = OPP[dir];
      if (toCell.kind === 'normal') {
        if (pf === 'A') toCell.ports[opp] = 'B';
        else if (pf === 'B') toCell.ports[opp] = 'A';
        else toCell.ports[opp] = '';
        return true;
      }
      if (fromCell.kind === 'normal') {
        const pt = toCell.kind === 'blank' ? 'AB' : toCell.ports[opp];
        if (pt === 'A') fromCell.ports[dir] = 'B';
        else if (pt === 'B') fromCell.ports[dir] = 'A';
        else fromCell.ports[dir] = '';
        return true;
      }
      return false;
    };
    // Prefer closing/mismatching an edge NOT in keepEdges (start from the end toward start).
    for (let i = bad.path.length - 1; i >= 1; i--) {
      const a = next.cells[bad.path[i - 1]];
      const b = next.cells[bad.path[i]];
      const d = stepDir(a, b);
      if (!d || keepEdges.has(`${a.id}:${d}`)) continue;
      if (a.kind === 'normal' && !keepCells.has(a.id)) {
        severed = mismatchOrSeal(b, OPP[d], a);
        if (severed) break;
      }
      if (b.kind === 'normal' && !keepCells.has(b.id)) {
        severed = mismatchOrSeal(a, d, b);
        if (severed) break;
      }
      if (mismatchOrSeal(a, d, b)) {
        severed = true;
        break;
      }
    }
    if (!severed) break;
  }

  // Make sure every kept seam has at least one matching track (in case anything was untouched)
  for (const sol of keepSolutions) {
    for (let i = 1; i < sol.path.length; i++) {
      const a = next.cells[sol.path[i - 1]];
      const b = next.cells[sol.path[i]];
      const d = stepDir(a, b);
      if (!d || a.kind === 'blank' || b.kind === 'blank') continue;
      if (!portIntersect(a.ports[d], b.ports[OPP[d]])) {
        const t = trackList(a.ports[d])[0] || 'A';
        a.ports[d] = makePort([...new Set([...trackList(a.ports[d]), t])]);
        b.ports[OPP[d]] = makePort([...new Set([...trackList(b.ports[OPP[d]]), t])]);
      }
    }
  }
  return next;
}
