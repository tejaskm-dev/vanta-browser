// MazeLang ("The Path") puzzle data model, layout helpers, and VPATH1 share-code codec.
// Pure JS (no DOM/React imports) so it runs in both the browser and Node tests.

export const DIRS = ['N', 'E', 'S', 'W'];
export const DELTA = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
export const OPP = { N: 'S', E: 'W', S: 'N', W: 'E' };
export const TRACK_CYCLE = ['', 'A', 'B', 'AB'];
export const NOTCH_CYCLE = ['', 'A', 'B'];
export const ROUTINGS = ['hub', 'overpass', 'elbow-ne', 'elbow-nw'];
export const KINDS = ['normal', 'start', 'blank', 'broken'];

export const cellKey = (r, c) => `${r},${c}`;
export const parseKey = id => {
  const [r, c] = String(id).split(',').map(Number);
  return [r, c];
};

export const GRID_PRESETS = [
  { id: '3x3+1', label: '3×3 + 1 (Classic)', cols: 3, rows: 3, footerCols: [1] },
  { id: '3x3', label: '3×3', cols: 3, rows: 3, footerCols: [] },
  { id: '4x4', label: '4×4', cols: 4, rows: 4, footerCols: [] },
  { id: '4x4+2', label: '4×4 + 2', cols: 4, rows: 4, footerCols: [1, 2] },
  { id: '5x5+3', label: '5×5 + 3 (High-Clearance)', cols: 5, rows: 5, footerCols: [1, 2, 3] },
  { id: '5x5', label: '5×5', cols: 5, rows: 5, footerCols: [] },
  { id: '6x6', label: '6×6', cols: 6, rows: 6, footerCols: [] },
];

export const emptyPorts = () => ({ N: '', E: '', S: '', W: '' });
export const emptyNotches = () => ({ N: '', E: '', S: '', W: '' });

export function normalizePort(v) {
  if (!v) return '';
  const s = String(v).toUpperCase();
  const hasA = s.includes('A');
  const hasB = s.includes('B');
  if (hasA && hasB) return 'AB';
  if (hasA) return 'A';
  if (hasB) return 'B';
  return '';
}

export function normalizeNotch(v) {
  if (!v) return '';
  const s = String(v).toUpperCase();
  if (s.includes('A')) return 'A';
  if (s.includes('B')) return 'B';
  return '';
}

export function trackList(port) {
  if (port === 'A') return ['A'];
  if (port === 'B') return ['B'];
  if (port === 'AB') return ['A', 'B'];
  return [];
}

export function makePort(tracks) {
  const a = tracks.includes('A');
  const b = tracks.includes('B');
  return a && b ? 'AB' : a ? 'A' : b ? 'B' : '';
}

export function portIntersect(p1, p2) {
  const a = p1.includes('A') && p2.includes('A');
  const b = p1.includes('B') && p2.includes('B');
  return a && b ? 'AB' : a ? 'A' : b ? 'B' : '';
}

export function hasPort(port, track) {
  return !!port && port.includes(track);
}

export function toggleTrack(port, track) {
  const t = new Set(trackList(normalizePort(port)));
  if (t.has(track)) t.delete(track);
  else t.add(track);
  return makePort([...t]);
}

export function makeCell(r, c, overrides = {}) {
  return {
    id: cellKey(r, c),
    r,
    c,
    kind: overrides.kind || 'normal',
    ports: { ...emptyPorts(), ...(overrides.ports || {}) },
    routing: ROUTINGS.includes(overrides.routing) ? overrides.routing : 'hub',
    blindNotches: { ...emptyNotches(), ...(overrides.blindNotches || {}) },
    code: overrides.code ?? 0,
  };
}

// Ordered coordinate list of valid keycap slots (main rectangle + optional footer stub row).
export function layoutCoords(cols, rows, footerCols = []) {
  const list = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) list.push([r, c]);
  }
  const cleanFooter = [...new Set((footerCols || []).filter(c => Number.isInteger(c) && c >= 0 && c < cols))].sort((a, b) => a - b);
  for (const c of cleanFooter) list.push([rows, c]);
  return list;
}

export function cleanFooterCols(cols, footerCols) {
  return [...new Set((footerCols || []).filter(c => Number.isInteger(c) && c >= 0 && c < cols))].sort((a, b) => a - b);
}

// Echo Weaver keycap numbering: 1..N across the main grid, then footer left-to-right
// (or 0 on classic 3x3+1 when there's a single middle stub).
export function assignCellCodes(puzzle) {
  const fc = cleanFooterCols(puzzle.cols, puzzle.footerCols);
  const classicZero = puzzle.cols === 3 && puzzle.rows === 3 && fc.length === 1 && fc[0] === 1;
  let n = 1;
  for (let r = 0; r < puzzle.rows; r++) {
    for (let c = 0; c < puzzle.cols; c++) {
      const cell = puzzle.cells[cellKey(r, c)];
      if (cell) cell.code = n++;
    }
  }
  for (const c of fc) {
    const cell = puzzle.cells[cellKey(puzzle.rows, c)];
    if (cell) cell.code = classicZero ? 0 : n++;
  }
  return puzzle;
}

export function createEmptyPuzzle({
  id = '',
  title = 'Untitled Gate',
  subtitle = 'PASSKEY REQUIRED',
  clue = 'Find the notch. Align the seams. Leave the grid.',
  author = '',
  cols = 3,
  rows = 3,
  footerCols = [1],
  rules = {},
} = {}) {
  const fc = cleanFooterCols(cols, footerCols);
  const cells = {};
  for (const [r, c] of layoutCoords(cols, rows, fc)) {
    cells[cellKey(r, c)] = makeCell(r, c);
  }
  const p = {
    version: 1,
    id: id || `pzl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title,
    subtitle,
    clue,
    author,
    cols,
    rows,
    footerCols: fc,
    rules: {
      noConsecutiveBlanks: true,
      maxAttempts: 0,
      allowPathSight: true,
      allowPulseStart: true,
      penalizeBroken: false,
      ...rules,
    },
    exits: [],
    successTitle: 'ACCESS GRANTED',
    successMessage: 'Passkey verified.',
    cells,
  };
  return assignCellCodes(p);
}

export function clonePuzzle(p) {
  return normalizePuzzle(JSON.parse(JSON.stringify(p)));
}

export function normalizePuzzle(raw) {
  const cols = Math.max(2, Math.min(7, Number(raw?.cols) || 3));
  const rows = Math.max(2, Math.min(7, Number(raw?.rows) || 3));
  const footerCols = cleanFooterCols(cols, raw?.footerCols);
  const cells = {};
  const srcCells = raw?.cells || {};
  for (const [r, c] of layoutCoords(cols, rows, footerCols)) {
    const id = cellKey(r, c);
    const sc = srcCells[id];
    const ports = emptyPorts();
    const blindNotches = emptyNotches();
    for (const d of DIRS) {
      ports[d] = normalizePort(sc?.ports?.[d]);
      blindNotches[d] = normalizeNotch(sc?.blindNotches?.[d]);
    }
    cells[id] = makeCell(r, c, {
      kind: KINDS.includes(sc?.kind) ? sc.kind : 'normal',
      routing: ROUTINGS.includes(sc?.routing) ? sc.routing : 'hub',
      ports,
      blindNotches,
      code: sc?.code ?? 0,
    });
  }
  const exits = Array.isArray(raw?.exits)
    ? raw.exits
      .filter(ex => ex && cells[ex.cellId] && DIRS.includes(ex.dir))
      .map((ex, i) => ({
        id: String(ex.id || `exit-${i + 1}`),
        cellId: String(ex.cellId),
        dir: ex.dir,
        label: String(ex.label || `EXIT ${i + 1}`).slice(0, 40),
        message: String(ex.message || 'Destination reached.').slice(0, 200),
      }))
    : [];
  const p = {
    version: 1,
    id: String(raw?.id || `pzl-${Date.now().toString(36)}`),
    title: String(raw?.title || 'Untitled Gate').slice(0, 80),
    subtitle: String(raw?.subtitle || 'PASSKEY REQUIRED').slice(0, 60),
    clue: String(raw?.clue ?? '').slice(0, 280),
    author: String(raw?.author || '').slice(0, 60),
    cols,
    rows,
    footerCols,
    rules: {
      noConsecutiveBlanks: raw?.rules?.noConsecutiveBlanks !== false,
      maxAttempts: Math.max(0, Math.min(9, Math.floor(Number(raw?.rules?.maxAttempts) || 0))),
      allowPathSight: raw?.rules?.allowPathSight !== false,
      allowPulseStart: raw?.rules?.allowPulseStart !== false,
      penalizeBroken: !!raw?.rules?.penalizeBroken,
    },
    exits,
    successTitle: String(raw?.successTitle || 'ACCESS GRANTED').slice(0, 60),
    successMessage: String(raw?.successMessage || 'Passkey verified.').slice(0, 200),
    cells,
  };
  return assignCellCodes(p);
}

export function resizePuzzle(puzzle, cols, rows, footerCols = []) {
  const nc = Math.max(2, Math.min(7, cols));
  const nr = Math.max(2, Math.min(7, rows));
  const fc = cleanFooterCols(nc, footerCols);
  const next = createEmptyPuzzle({
    ...puzzle,
    cols: nc,
    rows: nr,
    footerCols: fc,
    rules: { ...puzzle.rules },
  });
  for (const [r, c] of layoutCoords(nc, nr, fc)) {
    const id = cellKey(r, c);
    if (puzzle.cells[id]) next.cells[id] = { ...puzzle.cells[id], r, c, ports: { ...puzzle.cells[id].ports }, blindNotches: { ...puzzle.cells[id].blindNotches } };
  }
  next.exits = (puzzle.exits || []).filter(ex => !!next.cells[ex.cellId]);
  return assignCellCodes(next);
}

export function getCell(puzzle, r, c) {
  return puzzle.cells[cellKey(r, c)] || null;
}

export function getNeighbor(puzzle, cell, dir) {
  const [dr, dc] = DELTA[dir];
  return puzzle.cells[cellKey(cell.r + dr, cell.c + dc)] || null;
}

export function isOuterEdge(puzzle, cell, dir) {
  return !getNeighbor(puzzle, cell, dir);
}

export function cellList(puzzle) {
  return layoutCoords(puzzle.cols, puzzle.rows, puzzle.footerCols).map(([r, c]) => puzzle.cells[cellKey(r, c)]).filter(Boolean);
}

export function rotateDir(dir, steps = 1) {
  const i = DIRS.indexOf(dir);
  return DIRS[(i + steps + 40) % 4];
}

export function rotateCell(cell, cw = true) {
  const step = cw ? 1 : -1;
  const ports = emptyPorts();
  const blindNotches = emptyNotches();
  for (const d of DIRS) {
    const nd = rotateDir(d, step);
    ports[nd] = cell.ports[d];
    blindNotches[nd] = cell.blindNotches[d];
  }
  let routing = cell.routing;
  if (routing === 'elbow-ne') routing = 'elbow-nw';
  else if (routing === 'elbow-nw') routing = 'elbow-ne';
  return { ...cell, ports, blindNotches, routing };
}

export function flipCell(cell, axis = 'h') {
  const map = axis === 'h' ? { N: 'N', S: 'S', E: 'W', W: 'E' } : { N: 'S', S: 'N', E: 'E', W: 'W' };
  const ports = emptyPorts();
  const blindNotches = emptyNotches();
  for (const d of DIRS) {
    ports[map[d]] = cell.ports[d];
    blindNotches[map[d]] = cell.blindNotches[d];
  }
  let routing = cell.routing;
  if (routing === 'elbow-ne') routing = 'elbow-nw';
  else if (routing === 'elbow-nw') routing = 'elbow-ne';
  return { ...cell, ports, blindNotches, routing };
}

// Which open outgoing edges are connected to incoming edge `inDir` inside a cell.
export function internalExits(cell, inDir) {
  if (!cell || cell.kind === 'broken') return [];
  if (cell.kind === 'start') return DIRS.filter(d => cell.ports[d]);
  if (cell.kind === 'blank') return DIRS.filter(d => d !== inDir);
  switch (cell.routing) {
    case 'overpass':
      if (inDir === 'N') return cell.ports.S ? ['S'] : [];
      if (inDir === 'S') return cell.ports.N ? ['N'] : [];
      if (inDir === 'E') return cell.ports.W ? ['W'] : [];
      if (inDir === 'W') return cell.ports.E ? ['E'] : [];
      return [];
    case 'elbow-ne':
      if (inDir === 'N') return cell.ports.E ? ['E'] : [];
      if (inDir === 'E') return cell.ports.N ? ['N'] : [];
      if (inDir === 'S') return cell.ports.W ? ['W'] : [];
      if (inDir === 'W') return cell.ports.S ? ['S'] : [];
      return [];
    case 'elbow-nw':
      if (inDir === 'N') return cell.ports.W ? ['W'] : [];
      if (inDir === 'W') return cell.ports.N ? ['N'] : [];
      if (inDir === 'E') return cell.ports.S ? ['S'] : [];
      if (inDir === 'S') return cell.ports.E ? ['E'] : [];
      return [];
    default: // 'hub'
      return DIRS.filter(d => d !== inDir && cell.ports[d]);
  }
}

export function slugify(s) {
  return String(s || 'puzzle').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'puzzle';
}

/* Compact share-code codec: VPATH1:<base64url(JSON)> */
const PORT_IDX = { '': 0, A: 1, B: 2, AB: 3 };
const IDX_PORT = ['', 'A', 'B', 'AB'];
const KIND_CH = { normal: 'n', start: 's', blank: 'b', broken: 'x' };
const CH_KIND = { n: 'normal', s: 'start', b: 'blank', x: 'broken' };
const ROUTE_CH = { hub: 'h', overpass: 'o', 'elbow-ne': '/', 'elbow-nw': '\\' };
const CH_ROUTE = { h: 'hub', o: 'overpass', '/': 'elbow-ne', '\\': 'elbow-nw' };

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const pad = b64.length % 4 ? '='.repeat(4 - (b64.length % 4)) : '';
  const bin = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function encodeShareCode(puzzle) {
  const p = normalizePuzzle(puzzle);
  const packedCells = layoutCoords(p.cols, p.rows, p.footerCols).map(([r, c]) => {
    const cell = p.cells[cellKey(r, c)];
    const pk = (PORT_IDX[cell.ports.N] << 6) | (PORT_IDX[cell.ports.E] << 4) | (PORT_IDX[cell.ports.S] << 2) | PORT_IDX[cell.ports.W];
    const nk = (PORT_IDX[cell.blindNotches.N] << 6) | (PORT_IDX[cell.blindNotches.E] << 4) | (PORT_IDX[cell.blindNotches.S] << 2) | PORT_IDX[cell.blindNotches.W];
    const base = `${KIND_CH[cell.kind]}${ROUTE_CH[cell.routing]}${pk.toString(36).padStart(2, '0')}`;
    return nk ? `${base}.${nk.toString(36)}` : base;
  });
  const payload = {
    v: 1,
    t: p.title,
    st: p.subtitle,
    cl: p.clue,
    au: p.author,
    w: p.cols,
    h: p.rows,
    f: p.footerCols,
    r: [
      p.rules.noConsecutiveBlanks ? 1 : 0,
      p.rules.maxAttempts,
      p.rules.allowPathSight ? 1 : 0,
      p.rules.allowPulseStart ? 1 : 0,
      p.rules.penalizeBroken ? 1 : 0,
    ],
    ok: [p.successTitle, p.successMessage],
    ex: p.exits.map(e => [e.cellId, e.dir, e.label, e.message]),
    c: packedCells.join(','),
  };
  return 'VPATH1:' + toBase64Url(JSON.stringify(payload));
}

export function decodeShareCode(input) {
  const raw = String(input || '').trim();
  if (!raw) throw new Error('Empty puzzle code.');
  // Accept full JSON puzzle object or VPATH1 share code
  if (raw.startsWith('{')) return normalizePuzzle(JSON.parse(raw));
  const code = raw.startsWith('VPATH1:') ? raw.slice(7) : raw;
  const payload = JSON.parse(fromBase64Url(code));
  if (payload?.v !== 1 || !payload.c) throw new Error('Unrecognized puzzle code format.');
  const cols = Number(payload.w) || 3;
  const rows = Number(payload.h) || 3;
  const footerCols = cleanFooterCols(cols, payload.f);
  const coords = layoutCoords(cols, rows, footerCols);
  const items = String(payload.c).split(',');
  const cells = {};
  coords.forEach(([r, c], i) => {
    const token = items[i] || 'nh00';
    const [head, notchHex] = token.split('.');
    const kind = CH_KIND[head[0]] || 'normal';
    const routing = CH_ROUTE[head[1]] || 'hub';
    const pk = parseInt(head.slice(2) || '0', 36) || 0;
    const nk = notchHex ? parseInt(notchHex, 36) || 0 : 0;
    const ports = {
      N: IDX_PORT[(pk >> 6) & 3],
      E: IDX_PORT[(pk >> 4) & 3],
      S: IDX_PORT[(pk >> 2) & 3],
      W: IDX_PORT[pk & 3],
    };
    const blindNotches = {
      N: IDX_PORT[(nk >> 6) & 3],
      E: IDX_PORT[(nk >> 4) & 3],
      S: IDX_PORT[(nk >> 2) & 3],
      W: IDX_PORT[nk & 3],
    };
    cells[cellKey(r, c)] = makeCell(r, c, { kind, routing, ports, blindNotches });
  });
  const [no2b = 1, maxA = 0, allowS = 1, allowP = 1, penB = 0] = payload.r || [];
  return normalizePuzzle({
    id: `imp-${Math.abs(code.split('').reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7)).toString(36)}`,
    title: payload.t,
    subtitle: payload.st,
    clue: payload.cl,
    author: payload.au,
    cols,
    rows,
    footerCols,
    rules: {
      noConsecutiveBlanks: !!no2b,
      maxAttempts: Number(maxA) || 0,
      allowPathSight: !!allowS,
      allowPulseStart: !!allowP,
      penalizeBroken: !!penB,
    },
    successTitle: payload.ok?.[0],
    successMessage: payload.ok?.[1],
    exits: (payload.exits || payload.ex || []).map((e, i) => ({
      id: `exit-${i + 1}`,
      cellId: e[0],
      dir: e[1],
      label: e[2],
      message: e[3],
    })),
    cells,
  });
}

export function exportPuzzleJson(puzzle) {
  return JSON.stringify(normalizePuzzle(puzzle), null, 2) + '\n';
}

export function importPuzzleJson(text) {
  const trimmed = String(text || '').trim();
  if (trimmed.startsWith('VPATH1:')) return decodeShareCode(trimmed);
  const parsed = JSON.parse(trimmed);
  if (!parsed || typeof parsed !== 'object' || !parsed.cells) throw new Error('Not a valid MazeLang puzzle file.');
  return normalizePuzzle(parsed);
}
