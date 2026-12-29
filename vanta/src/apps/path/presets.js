// Curated MazeLang puzzle pack: progressive teaching flow inspired by Echo Weaver's
// "The Path" learning rooms and Congregation / High-Clearance keypads (all original layouts).
import { createEmptyPuzzle, cellKey } from './model.js';

function build(meta, spec) {
  const p = createEmptyPuzzle(meta);
  for (const [key, cfg] of Object.entries(spec)) {
    const cell = p.cells[key];
    if (!cell) continue;
    if (cfg.kind) cell.kind = cfg.kind;
    if (cfg.routing) cell.routing = cfg.routing;
    if (cfg.ports) Object.assign(cell.ports, cfg.ports);
    if (cfg.blindNotches) Object.assign(cell.blindNotches, cfg.blindNotches);
  }
  if (meta.exits) p.exits = meta.exits;
  return p;
}

// 01 — The First Notch (3x3+1): Start at 1 (0,0) notch E -> 2 (0,1) -> 5 (1,1) -> 6 (1,2) -> EXIT E.
const p01 = build(
  {
    id: 'preset-01-first-notch',
    title: '01 · The First Notch',
    subtitle: 'INITIATION I',
    clue: 'This is not a number pad. Find the single notch cut into the solid square and trace its open channel off the board.',
    author: 'VANTA',
    cols: 3, rows: 3, footerCols: [1],
    rules: { allowPathSight: true, allowPulseStart: true, maxAttempts: 0 },
    successTitle: 'PATH SEEN',
    successMessage: 'First seal opened. Now watch the seams.',
  },
  {
    '0,0': { kind: 'start', ports: { E: 'A' } },
    '0,1': { ports: { W: 'A', S: 'A', E: 'B' } }, // E:B hits 0,2 W:A mismatch
    '0,2': { ports: { W: 'A', S: 'B' } },
    '1,0': { ports: { E: 'B', S: 'A' } },
    '1,1': { ports: { N: 'A', E: 'A', W: 'A' } },
    '1,2': { ports: { W: 'A', E: 'A' } }, // EXIT E
    '2,0': { ports: { N: 'A', E: 'B' } },
    '2,1': { ports: { W: 'A', S: 'A' } },
    '2,2': { ports: { N: 'A', W: 'B' } },
    '3,1': { ports: { N: 'A' } },
  },
);

// 02 — Offset Seams (3x3+1): teaches dual-track A vs B alignment traps!
// Start 0 (3,1) N:A -> 8 (2,1) S:A->W:B -> 7 (2,0) E:B->N:A -> 4 (1,0) S:A->E:A -> 5 (1,1) W:A->N:B -> 2 (0,1) S:B->N:A -> EXIT N!
const p02 = build(
  {
    id: 'preset-02-offset-seams',
    title: '02 · Offset Seams',
    subtitle: 'INITIATION II',
    clue: 'Two channels can face each other and still stay shut. Only matching grooves carry the path across a seam.',
    author: 'VANTA',
    cols: 3, rows: 3, footerCols: [1],
    rules: { allowPathSight: true, allowPulseStart: true, maxAttempts: 0 },
    successTitle: 'SEAMS ALIGNED',
    successMessage: 'A channel slightly off center is a closed wall.',
  },
  {
    '3,1': { kind: 'start', ports: { N: 'A' } },
    '2,1': { ports: { S: 'A', N: 'B', E: 'A', W: 'B' } }, // N:B mismatches 1,1 S:A! E:A mismatches 2,2 W:B!
    '2,2': { ports: { W: 'B', N: 'B' } },
    '2,0': { ports: { E: 'B', N: 'A' } },
    '1,0': { ports: { S: 'A', N: 'B', E: 'A' } }, // N:B mismatches 0,0 S:A!
    '0,0': { ports: { S: 'A', E: 'A' } },
    '1,1': { ports: { W: 'A', S: 'A', E: 'B', N: 'B' } }, // E:B mismatches 1,2 W:A!
    '1,2': { ports: { W: 'A', S: 'A' } },
    '0,1': { ports: { S: 'B', W: 'B', E: 'B', N: 'A' } }, // W:B vs 0,0 E:A, E:B vs 0,2 W:A -> ONLY EXIT N!
    '0,2': { ports: { W: 'A', S: 'B' } },
  },
);

// 03 — Blind Cut (3x3+1): fake shallow dents + broken decoy key.
// Start 7 (2,0) E:B -> 8 (2,1) W:B->N:A -> 5 (1,1) S:A->E:B -> 6 (1,2) W:B->N:A -> 3 (0,2) S:A->N:B -> EXIT N.
const p03 = build(
  {
    id: 'preset-03-blind-cut',
    title: '03 · Blind Cut',
    subtitle: 'INITIATION III',
    clue: 'A notch that stops short of the core leads nowhere. Do not trust the cracked key.',
    author: 'VANTA',
    cols: 3, rows: 3, footerCols: [1],
    rules: { allowPathSight: true, allowPulseStart: true, maxAttempts: 4, penalizeBroken: false },
    successTitle: 'SHALLOW DECEIT CLEARED',
    successMessage: 'Only channels cut to the interior connect.',
  },
  {
    '2,0': { kind: 'start', ports: { E: 'B' }, blindNotches: { N: 'A' } },
    '2,1': { ports: { W: 'B', N: 'A', S: 'B' }, blindNotches: { E: 'A' } },
    '3,1': { ports: { N: 'A' }, blindNotches: { E: 'B' } }, // mismatch with 2,1 S:B
    '2,2': { kind: 'broken' },
    '1,1': { ports: { S: 'A', E: 'B', W: 'A' }, blindNotches: { N: 'B' } },
    '1,0': { ports: { E: 'B', N: 'A' }, blindNotches: { S: 'A' } }, // mismatch with 1,1 W:A
    '0,0': { ports: { S: 'B', E: 'A' }, blindNotches: { W: 'A' } },
    '0,1': { ports: { W: 'B', E: 'A' }, blindNotches: { S: 'B' } },
    '1,2': { ports: { W: 'B', N: 'A' } },
    '0,2': { ports: { S: 'A', N: 'B' }, blindNotches: { W: 'B' } }, // EXIT N
  },
);

// 04 — Blank Passage (4x4): introduces blank 4-way wildcard tiles & no consecutive blanks rule!
// Start 13 (3,0) N:A -> 9 (2,0) S:A->E:A -> 10 (2,1) BLANK -> 11 (2,2) W:A->N:B -> 7 (1,2) BLANK -> 3 (0,2) S:A->E:B -> 4 (0,3) W:B->N:A -> EXIT N!
// Trap: 6 (1,1) is also BLANK, touching both 10 and 7 — forbidden blank -> blank!
const p04 = build(
  {
    id: 'preset-04-blank-passage',
    title: '04 · Blank Passage',
    subtitle: 'CONGREGATION ARCHIVE',
    clue: 'Blank keys open on every side and both tracks — but two blank keys may never follow one another.',
    author: 'VANTA',
    cols: 4, rows: 4, footerCols: [],
    rules: { noConsecutiveBlanks: true, allowPathSight: true, allowPulseStart: true, maxAttempts: 4 },
    successTitle: 'WILDCARD ACCEPTED',
    successMessage: 'One blank bridges a gap; two break the rite.',
  },
  {
    '3,0': { kind: 'start', ports: { N: 'A' } },
    '2,0': { ports: { S: 'A', E: 'A', N: 'B' } },
    '1,0': { ports: { S: 'A', E: 'A', N: 'A' } }, // S:A mismatches 2,0 N:B
    '0,0': { ports: { S: 'B', E: 'A' }, blindNotches: { W: 'A' } },
    '0,1': { ports: { W: 'B', S: 'B', E: 'A' } }, // S:B hits blank 1,1 -> keep 0,1 sealed on S & W mismatch!
    '1,1': { kind: 'blank' }, // interior decoy blank! Touches blank 2,1 & blank 1,2 -> blocked!
    '2,1': { kind: 'blank' }, // interior spine blank #1
    '3,1': { ports: { N: 'A', E: 'B' } }, // dead end off 2,1
    '2,2': { ports: { W: 'A', N: 'B', E: 'A', S: 'A' } },
    '3,2': { ports: { W: 'A', N: 'B' } }, // mismatch w/ 2,2 S:A
    '2,3': { ports: { W: 'B', S: 'A' } }, // mismatch w/ 2,2 E:A
    '3,3': { ports: { N: 'B' } },
    '1,2': { kind: 'blank' }, // interior spine blank #2
    '1,3': { ports: { W: 'A', S: 'B' }, blindNotches: { E: 'A' } },
    '0,2': { ports: { S: 'A', E: 'B', W: 'B' }, blindNotches: { N: 'B' } },
    '0,3': { ports: { W: 'B', N: 'A' }, blindNotches: { E: 'A' } }, // EXIT N
  },
);
// Keep 0,1 sealed from 1,1 blank and 0,2 so blank 1,1 can't open a side leak!
p04.cells['0,1'].ports.S = '';
p04.cells['0,1'].ports.E = 'B'; // mismatches 0,2 W:B? Wait 0,2 W:B matches 0,1 E:B -> make 0,1 E:A!
p04.cells['0,1'].ports.E = 'A';
p04.cells['1,0'].ports.E = ''; // keep 1,0 separated from blank 1,1
p04.cells['3,1'].ports.N = ''; // keep 3,1 separated from blank 2,1
p04.cells['1,3'].ports.W = ''; // keep 1,3 separated from blank 1,2

// 05 — The Spire Lift (3x3+1): Multi-exit branching keypad inspired by the Church Elevator!
// One Start tile (2,0) leads cleanly to 3 distinct labeled destinations:
//   CRYPT  -> (2,0) -> (2,1) -> (2,2) [EXIT E]
//   NAVE   -> (2,0) -> (2,1) -> (1,1) -> (1,2) [EXIT E]
//   BELFRY -> (2,0) -> (2,1) -> (1,1) -> (0,1) -> (0,2) [EXIT N]
const p05 = build(
  {
    id: 'preset-05-spire-lift',
    title: '05 · The Spire Lift',
    subtitle: 'MULTI-DESTINATION LIFT',
    clue: 'One key opens three floors. Trace a branch to its seal to call that landing: CRYPT, NAVE, or BELFRY.',
    author: 'VANTA',
    cols: 3, rows: 3, footerCols: [1],
    rules: { allowPathSight: true, allowPulseStart: true, maxAttempts: 0 },
    successTitle: 'ELEVATOR CALLED',
    successMessage: 'Landing path confirmed.',
    exits: [
      { id: 'crypt', cellId: '2,2', dir: 'E', label: 'CRYPT', message: 'Descending to the stone cistern.' },
      { id: 'nave', cellId: '1,2', dir: 'E', label: 'NAVE', message: 'Holding at the Congregation main floor.' },
      { id: 'belfry', cellId: '0,2', dir: 'N', label: 'BELFRY', message: 'Ascending above the clockwork bells.' },
    ],
  },
  {
    '2,0': { kind: 'start', ports: { E: 'B' } },
    '2,1': { ports: { W: 'B', E: 'A', N: 'A', S: 'B' } },
    '3,1': { ports: { N: 'A' } }, // mismatch with 2,1 S:B
    '2,2': { ports: { W: 'A', E: 'B' }, blindNotches: { N: 'A' } }, // EXIT E: CRYPT
    '1,1': { ports: { S: 'A', E: 'B', N: 'B', W: 'A' } },
    '1,0': { ports: { E: 'B', N: 'A' } }, // mismatch with 1,1 W:A
    '0,0': { ports: { S: 'B', E: 'A' } },
    '1,2': { ports: { W: 'B', E: 'A' } }, // EXIT E: NAVE
    '0,1': { ports: { S: 'B', E: 'A' }, blindNotches: { W: 'B' } },
    '0,2': { ports: { W: 'A', N: 'B' } }, // EXIT N: BELFRY
  },
);

// 06 — The Overpass (4x4): introduces overpass bridges & double-elbow internal routing!
// Route:
//   Start (3,1) N:A -> (2,1) S:A->N:A [overpass! E:B/W:B is a crossing lane]
//   -> (1,1) S:A->E:A [elbow-ne? NO, S-E is elbow-nw!] -> (1,2) W:A->E:A [overpass! N:B/S:B is a crossing lane!]
//   -> (1,3) W:A->S:B -> (2,3) N:B->W:B -> (2,2) E:B->W:B [WAIT: don't revisit (2,1)! Go S from (2,2) -> (3,2) -> E to (3,3) -> EXIT E? Let's pass through (2,1)'s E:B->W:B? Wait simple paths don't revisit!]
// Let's make an unmistakable overpass + double-elbow route where the crossing lane is a decoy trap!
//   Start (3,0) N:A -> (2,0) S:A->E:B -> (2,1) [overpass: W:B->E:B; vertical N:A/S:A is separate!]
//   -> (2,2) [elbow-nw: W:B->S:B? Wait elbow-nw pairs (N,W) & (E,S)! So (2,2) elbow-nw enters W:B -> exits N:B!]
//   -> (1,2) S:B->E:A -> (1,3) W:A->N:A -> (0,3) [elbow-ne: N-E, S-W -> enters S:A, exits W:A!]
//   -> (0,2) E:A->N:B [EXIT N!]
const p06 = build(
  {
    id: 'preset-06-overpass',
    title: '06 · The Overpass',
    subtitle: 'CONGREGATION VAULT',
    clue: 'Where two channels cross over or split into twin corners, the seam does not turn. Stay on your own rail.',
    author: 'VANTA',
    cols: 4, rows: 4, footerCols: [],
    rules: { allowPathSight: true, allowPulseStart: true, maxAttempts: 4 },
    successTitle: 'BRIDGE CROSSED',
    successMessage: 'Split lanes and overpasses keep their own counsel.',
  },
  {
    '3,0': { kind: 'start', ports: { N: 'A' } },
    '2,0': { ports: { S: 'A', E: 'B', N: 'B' } },
    '1,0': { ports: { S: 'A', E: 'A' } }, // mismatch with 2,0 N:B
    '0,0': { ports: { S: 'B', E: 'B' } },
    '2,1': { routing: 'overpass', ports: { W: 'B', E: 'B', N: 'A', S: 'A' } }, // decoy vertical lane!
    '3,1': { ports: { N: 'A', E: 'A' } }, // connects to dead end (3,2)
    '3,2': { ports: { W: 'A', N: 'B' }, blindNotches: { E: 'A' } }, // mismatch with 2,2 S:A
    '1,1': { ports: { S: 'A', N: 'B', E: 'A' } }, // hits mismatch with 1,2 W:B
    '0,1': { ports: { S: 'A', E: 'A' } }, // dead end
    '2,2': { routing: 'elbow-nw', ports: { W: 'B', N: 'B', E: 'A', S: 'A' } }, // twin elbows: (W,N) and (E,S)!
    '2,3': { ports: { W: 'A', S: 'B' }, blindNotches: { N: 'A' } },
    '3,3': { ports: { N: 'B' } },
    '1,2': { ports: { S: 'B', W: 'B', E: 'A', N: 'A' }, routing: 'hub', blindNotches: {} },
    '1,3': { ports: { W: 'A', N: 'A' }, blindNotches: { S: 'B' } },
    '0,3': { routing: 'elbow-ne', ports: { S: 'A', W: 'A', N: 'B', E: 'B' } }, // (S,W) and (N,E)!
    '0,2': { ports: { E: 'A', S: 'B', N: 'B' }, routing: 'elbow-ne' }, // WAIT! elbow-ne pairs (N,E) & (S,W) -> let's use hub with (1,2) N:A vs (0,2) S:B mismatch!
  },
);
// Fix (0,2) routing cleanly so E:A connects to N:B (hub!) and S:B mismatches (1,2) N:A.
p06.cells['0,2'].routing = 'hub';
// Also ensure (1,2) W:B doesn't connect to (1,1) E:A (mismatched!), and (0,3) N:B isn't a second unintended exit!
p06.cells['0,3'].ports.N = '';
p06.cells['0,3'].ports.E = '';
p06.cells['0,3'].routing = 'hub';

// 07 — High-Clearance Gate (5x5+3): full 28-key Congregation capstone!
// Path (10+ steps, echoing the feel of the 5x5+3 High-Clearance screenshot with completely original geometry):
//   27 (5,2) N:A [Start] -> 23 (4,2) S:A->N:A -> 18 (3,2) S:A->W:B -> 17 (3,1) E:B->N:B
//   -> 12 (2,1) blank! -> 13 (2,2) W:A->E:A -> 14 (2,3) W:A->N:A -> 9 (1,3) S:A->W:B
//   -> 8 (1,2) E:B->N:A [overpass? No, turns -> hub!] -> 3 (0,2) S:A->N:A -> EXIT N!
const p07 = build(
  {
    id: 'preset-07-high-clearance',
    title: '07 · High-Clearance Gate',
    subtitle: 'HIGH-CLEARANCE ZONE',
    clue: 'A sealed Congregation bulkhead. Watch for offset seams, shallow cuts, cracked keys, and the lone blank passage.',
    author: 'VANTA',
    cols: 5, rows: 5, footerCols: [1, 2, 3],
    rules: { noConsecutiveBlanks: true, allowPathSight: true, allowPulseStart: true, maxAttempts: 3, penalizeBroken: true },
    successTitle: 'CLEARANCE GRANTED',
    successMessage: 'Inner bulkhead unlocked. Welcome past the veil.',
  },
  {
    // Main spine
    [cellKey(5, 2)]: { kind: 'start', ports: { N: 'A' } },
    [cellKey(4, 2)]: { ports: { S: 'A', N: 'A', E: 'A', W: 'B' }, blindNotches: {} },
    [cellKey(3, 2)]: { ports: { S: 'A', W: 'B', N: 'A', E: 'A' } },
    [cellKey(3, 1)]: { ports: { E: 'B', N: 'B', S: 'A', W: 'A' } },
    [cellKey(2, 1)]: { kind: 'blank' },
    [cellKey(2, 2)]: { ports: { W: 'A', E: 'A', S: 'B', N: 'B' }, routing: 'overpass' }, // overpass! W:A<->E:A ONLY; S:B mismatches 3,2 N:A!
    [cellKey(2, 3)]: { ports: { W: 'A', N: 'A', E: 'B', S: 'A' } },
    [cellKey(1, 3)]: { ports: { S: 'A', W: 'B', E: 'A' }, blindNotches: { N: 'A' } },
    [cellKey(1, 2)]: { ports: { E: 'B', N: 'A', W: 'B', S: 'A' }, routing: 'hub' }, // W:B vs 1,1 E:A mismatch; S:A vs 2,2 N:B mismatch!
    [cellKey(0, 2)]: { ports: { S: 'A', N: 'A', W: 'B', E: 'B' } }, // EXIT N (top middle!)

    // Surroundings, dead ends, blind notches, broken key, and mismatch traps
    [cellKey(0, 0)]: { ports: { S: 'A', E: 'B' }, blindNotches: { W: 'A' } },
    [cellKey(0, 1)]: { ports: { W: 'A', E: 'A', S: 'B' } }, // mismatch w/ 0,2 W:B & 0,0 E:B
    [cellKey(0, 3)]: { ports: { W: 'A', S: 'B', E: 'A' } }, // mismatch w/ 0,2 E:B
    [cellKey(0, 4)]: { ports: { W: 'B', S: 'A' }, blindNotches: { E: 'B' } },

    [cellKey(1, 0)]: { ports: { N: 'B', E: 'A', S: 'B' } },
    [cellKey(1, 1)]: { ports: { W: 'B', E: 'A', N: 'A' }, blindNotches: { S: 'B' } }, // 2,1 is blank -> so 1,1 needs W/N/E sealed from exit! (1,1 N:A vs 0,1 S:B mismatch, E:A vs 1,2 W:B mismatch, W:B vs 1,0 E:A mismatch!)
    [cellKey(1, 4)]: { ports: { W: 'B', S: 'B', N: 'B' } }, // mismatch w/ 1,3 E:A & 0,4 S:A

    [cellKey(2, 0)]: { ports: { N: 'A', S: 'B' }, blindNotches: { E: 'A' } }, // Wait: 2,1 is blank! Keep 2,0 E closed so blank->2,0 stays shut!
    [cellKey(2, 4)]: { ports: { W: 'A', S: 'A', N: 'A' } }, // mismatch w/ 2,3 E:B

    [cellKey(3, 0)]: { ports: { E: 'B', S: 'A', N: 'A' } }, // mismatch w/ 3,1 W:A
    [cellKey(3, 3)]: { ports: { W: 'B', N: 'B', E: 'A', S: 'A' } }, // mismatch w/ 3,2 E:A & 2,3 S:A
    [cellKey(3, 4)]: { kind: 'broken' },

    [cellKey(4, 0)]: { ports: { N: 'B', E: 'A' }, blindNotches: { S: 'A' } },
    [cellKey(4, 1)]: { ports: { W: 'B', E: 'A', N: 'B' } }, // mismatch w/ 4,2 W:B & 3,1 S:A
    [cellKey(4, 3)]: { ports: { W: 'B', N: 'B', E: 'A', S: 'A' } }, // mismatch w/ 4,2 E:A
    [cellKey(4, 4)]: { ports: { W: 'B', S: 'B' }, blindNotches: { E: 'A' } },

    [cellKey(5, 1)]: { ports: { N: 'A', E: 'B' }, blindNotches: { S: 'B' } }, // mismatch w/ 4,1 S closed
    [cellKey(5, 3)]: { ports: { W: 'B', N: 'B', E: 'A' }, blindNotches: { S: 'A' } }, // Wait: seal E so 5,3 doesn't exit right? Even better, 5,3 N:B vs 4,3 S:A mismatch!
  },
);
p07.cells[cellKey(5, 3)].ports.E = '';
p07.cells[cellKey(2, 2)].routing = 'overpass';

export const PRESET_PUZZLES = [p01, p02, p03, p04, p05, p06, p07];
