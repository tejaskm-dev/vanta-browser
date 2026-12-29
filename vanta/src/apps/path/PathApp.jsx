// vanta://path — MazeLang ("The Path") Player & Creator Studio.
// Inspired by Echo Weaver's MazeLang ("The Path") ability and Congregation keypad puzzles:
// dual-track A/B port mazes, blind decoy notches, 4-way blank wildcards, broken keys,
// overpass / double-elbow tiles, multi-exit branching passkeys, live solver, generator,
// and VPATH1 share codes / VANTA virtual disk persistence.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { B } from '../../browser/store.js';
import {
  DIRS, GRID_PRESETS, NOTCH_CYCLE, ROUTINGS, TRACK_CYCLE,
  clonePuzzle, createEmptyPuzzle, decodeShareCode, encodeShareCode,
  flipCell, getNeighbor, importPuzzleJson,
  normalizePuzzle, resizePuzzle, rotateCell, slugify,
} from './model.js';
import { analyzePuzzle, lockToSolutions, traceSequence } from './solver.js';
import { generatePuzzle } from './generator.js';
import { PRESET_PUZZLES } from './presets.js';
import { Board } from './Board.jsx';
import { TileGlyph } from './TileGlyph.jsx';
import { PATH_EDGES, PATH_UI } from './assets.js';
import { pathSound } from './sound.js';
import {
  DISK_DIR, downloadJson, listDiskPuzzles, loadCustomPuzzles,
  loadProgress, loadSkin, readDiskPuzzle, saveCustomPuzzles,
  saveProgress, saveSkin, saveToDisk,
} from './storage.js';
import './path.css';

const ROUTING_LABELS = {
  hub: 'Hub',
  overpass: 'Overpass',
  'elbow-ne': 'Elbow ╱',
  'elbow-nw': 'Elbow ╲',
};

const BRUSHES = [
  { id: 'select', label: 'Edit Tile' },
  { id: 'start', label: 'Set Start' },
  { id: 'blank', label: 'Blank 4-Way' },
  { id: 'broken', label: 'Broken Key' },
  { id: 'clear', label: 'Clear Tile' },
  { id: 'exit', label: 'Mark Exit' },
];

const REASON_MSG = {
  'not-start': 'Begin at the single-notch Start tile.',
  'sealed-start': 'That Start tile has no opening.',
  broken: 'Key fault — signal shorted.',
  revisit: 'Cannot cross the same key twice.',
  jump: 'Keys must step orthogonally.',
  wall: 'Blocked by a solid wall.',
  mismatch: 'Offset seam — grooves do not align.',
  'double-blank': 'Cannot cross two blank keys in a row.',
  routing: 'Split lane — internal channel does not connect.',
  incomplete: 'The path has not exited the grid.',
};

function BrandGlyph() {
  return (
    <svg className="mz-brand-icon" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="5" cy="5" r="2.2" fill="currentColor" />
      <circle cx="12" cy="5" r="2.2" fill="currentColor" />
      <circle cx="19" cy="5" r="2.2" fill="currentColor" />
      <circle cx="5" cy="12" r="2.2" fill="currentColor" />
      <circle cx="12" cy="12" r="2.2" fill="var(--kp-head)" />
      <circle cx="19" cy="12" r="2.2" fill="currentColor" />
      <circle cx="5" cy="19" r="2.2" fill="var(--kp-head)" />
      <circle cx="12" cy="19" r="2.2" fill="var(--kp-head)" />
      <circle cx="19" cy="19" r="2.2" fill="currentColor" />
      <path d="M5 19 H12 V12 H19" fill="none" stroke="var(--kp-head)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ShareModal({ puzzle, onClose, onImport, toast }) {
  const shareCode = useMemo(() => encodeShareCode(puzzle), [puzzle]);
  const lockedUrl = useMemo(() => `vanta://path?code=${encodeURIComponent(shareCode)}&locked=1`, [shareCode]);
  const [paste, setPaste] = useState('');
  const [err, setErr] = useState('');
  const fileRef = useRef(null);

  const copy = (txt, label) => {
    navigator.clipboard?.writeText(txt).then(() => toast(`${label} copied`), () => toast('Clipboard unavailable'));
  };

  const handleImport = () => {
    setErr('');
    try {
      const p = decodeShareCode(paste);
      onImport(p);
      onClose();
    } catch (e) {
      setErr(e?.message || 'Invalid puzzle code.');
    }
  };

  const handleFile = e => {
    const f = e.target.files?.[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const p = importPuzzleJson(String(reader.result || ''));
        onImport(p);
        onClose();
      } catch (ex) {
        setErr(ex?.message || 'Could not parse file.');
      }
    };
    reader.readAsText(f);
  };

  return (
    <div className="mz-modal-bg" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="mz-modal" role="dialog" aria-label="Share or Import Puzzle">
        <header>
          <h3>Share &amp; Import</h3>
          <button type="button" className="mz-btn sm" onClick={onClose}>Close</button>
        </header>

        <div className="mz-field">
          <label><span>Share Code (VPATH1)</span><span>{shareCode.length} chars</span></label>
          <textarea className="mz-code-box" readOnly value={shareCode} />
          <div className="mz-row">
            <button type="button" className="mz-btn primary sm" onClick={() => copy(shareCode, 'Share code')}>Copy Code</button>
            <button type="button" className="mz-btn sm" onClick={() => copy(lockedUrl, 'Locked player URL')}>Copy Locked ARG URL</button>
            <button type="button" className="mz-btn sm" onClick={() => { downloadJson(puzzle); toast('Downloaded .mzl.json'); }}>Download JSON</button>
          </div>
        </div>

        <div className="mz-field">
          <label><span>Import Share Code or JSON</span></label>
          <textarea
            className="mz-code-box"
            placeholder="Paste VPATH1:... or full puzzle JSON here"
            value={paste}
            onChange={e => setPaste(e.target.value)}
          />
          {err && <div className="mz-warn error">{err}</div>}
          <div className="mz-row">
            <button type="button" className="mz-btn primary sm" disabled={!paste.trim()} onClick={handleImport}>Load Puzzle</button>
            <button type="button" className="mz-btn sm" onClick={() => fileRef.current?.click()}>Import File…</button>
            <input ref={fileRef} type="file" accept=".json,.mzl,application/json,text/plain" hidden onChange={handleFile} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function PathApp({ tab, path: urlPath, query }) {
  const locked = query?.get('locked') === '1';

  const [skin, setSkin] = useState(loadSkin);
  const [muted, setMuted] = useState(() => localStorage.getItem('vanta.path.mute') === '1');
  const [customs, setCustoms] = useState(loadCustomPuzzles);
  const [progress, setProgress] = useState(loadProgress);
  const [diskFiles, setDiskFiles] = useState(listDiskPuzzles);

  // Determine initial puzzle from URL query (?code=..., ?file=..., ?puzzle=...) or preset 01.
  const [activePuzzle, setActivePuzzle] = useState(() => {
    const code = query?.get('code');
    if (code) {
      try { return decodeShareCode(code); } catch { /* fallback */ }
    }
    const qFile = query?.get('file') || (urlPath ? '/' + urlPath : '');
    if (qFile && /\.(json|mzl)$/i.test(qFile)) {
      try { return readDiskPuzzle(qFile); } catch { /* fallback */ }
    }
    const pid = query?.get('puzzle');
    if (pid) {
      const hit = PRESET_PUZZLES.find(p => p.id === pid) || loadCustomPuzzles().find(p => p.id === pid);
      if (hit) return clonePuzzle(hit);
    }
    return clonePuzzle(PRESET_PUZZLES[0]);
  });

  const [mode, setMode] = useState(() => (!locked && query?.get('mode') === 'create' ? 'create' : 'play'));
  const [shareOpen, setShareOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const toastTimer = useRef(0);

  const toast = useCallback(msg => {
    setToastMsg(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToastMsg(''), 2400);
  }, []);

  useEffect(() => { B.setTitle(tab.id, `${activePuzzle.title} — The Path`); }, [tab.id, activePuzzle.title]);
  useEffect(() => { saveSkin(skin); }, [skin]);
  useEffect(() => { localStorage.setItem('vanta.path.mute', muted ? '1' : '0'); }, [muted]);

  const sfx = useCallback((name, arg) => {
    if (!muted) pathSound[name]?.(arg);
  }, [muted]);

  /* ---------------- PLAYER STATE ---------------- */
  const [seqIds, setSeqIds] = useState([]);
  const [attemptsLeft, setAttemptsLeft] = useState(() => activePuzzle.rules?.maxAttempts || 0);
  const [lockedOut, setLockedOut] = useState(false);
  const [status, setStatus] = useState({ kind: 'idle', text: 'Select the Start notch, then trace the open path off the edge.' });
  const [shake, setShake] = useState(false);
  const [granted, setGranted] = useState(null); // { title, message, exit? }
  const [sight, setSight] = useState('off'); // 'off' | 'tracks' | 'trace'
  const [pulseStart, setPulseStart] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false);

  const resetPlayState = useCallback(p => {
    setSeqIds([]);
    setAttemptsLeft(p.rules?.maxAttempts || 0);
    setLockedOut(false);
    setGranted(null);
    setPulseStart(false);
    setStatus({ kind: 'idle', text: 'Select the Start notch, then trace the open path off the edge.' });
    if (!p.rules?.allowPathSight) setSight('off');
  }, []);

  const selectPuzzle = useCallback(p => {
    const next = clonePuzzle(p);
    setActivePuzzle(next);
    setDraft(next);
    setSelectedCellId(Object.keys(next.cells)[0] || null);
    setPreviewSolIdx(-1);
    resetPlayState(next);
  }, [resetPlayState]);

  const liveTrace = useMemo(() => traceSequence(activePuzzle, seqIds), [activePuzzle, seqIds]);

  const playTriggerShake = useCallback(() => {
    setShake(false);
    requestAnimationFrame(() => setShake(true));
    setTimeout(() => setShake(false), 380);
  }, []);

  const spendAttempt = useCallback((reasonText) => {
    const maxA = activePuzzle.rules?.maxAttempts || 0;
    if (!maxA) {
      setStatus({ kind: 'bad', text: reasonText });
      return;
    }
    setAttemptsLeft(prev => {
      const next = Math.max(0, prev - 1);
      if (next === 0) {
        setLockedOut(true);
        setStatus({ kind: 'lock', text: 'LOCKED OUT — maximum attempts exhausted.' });
      } else {
        setStatus({ kind: 'bad', text: `${reasonText} (${next} attempt${next === 1 ? '' : 's'} left)` });
      }
      return next;
    });
  }, [activePuzzle.rules?.maxAttempts]);

  const onPlayTileClick = useCallback(id => {
    if (lockedOut || granted) return;
    const cell = activePuzzle.cells[id];
    if (!cell) return;
    if (cell.kind === 'broken') {
      sfx('broken');
      playTriggerShake();
      if (activePuzzle.rules?.penalizeBroken) spendAttempt('Key fault — cracked switch shorted.');
      else setStatus({ kind: 'bad', text: 'Key fault — that switch is cracked and inert.' });
      return;
    }
    setSeqIds(prev => {
      // Clicking the previous tip removes it smoothly (natural toggle feel).
      if (prev.length > 0 && prev[prev.length - 1] === id) {
        sfx('back');
        return prev.slice(0, -1);
      }
      if (prev.includes(id)) {
        sfx('fail');
        playTriggerShake();
        setStatus({ kind: 'bad', text: 'Cannot revisit a key already in your sequence.' });
        return prev;
      }
      sfx('press', prev.length);
      return [...prev, id];
    });
    setStatus(s => (s.kind === 'bad' ? { kind: 'idle', text: 'Sequence updated.' } : s));
  }, [lockedOut, granted, activePuzzle, sfx, playTriggerShake, spendAttempt]);

  const onPlayBack = useCallback(() => {
    if (lockedOut || granted || !seqIds.length) return;
    sfx('back');
    setSeqIds(prev => prev.slice(0, -1));
  }, [lockedOut, granted, seqIds.length, sfx]);

  const onPlayClear = useCallback(() => {
    if (lockedOut) return;
    sfx('back');
    setSeqIds([]);
    setGranted(null);
    setStatus({ kind: 'idle', text: 'Cleared. Begin at the Start notch.' });
  }, [lockedOut, sfx]);

  const onPlaySubmit = useCallback(() => {
    if (lockedOut || !seqIds.length) return;
    const res = traceSequence(activePuzzle, seqIds);
    if (res.valid && res.complete) {
      sfx('grant');
      const ex = res.matchedExit;
      setGranted({
        title: ex ? `${ex.label} UNLOCKED` : activePuzzle.successTitle,
        message: ex ? ex.message : activePuzzle.successMessage,
        exit: ex,
      });
      setStatus({ kind: 'ok', text: ex ? `Exit reached: ${ex.label}.` : activePuzzle.successTitle });
      setProgress(prev => {
        const curEntry = prev[activePuzzle.id] || { solved: false, exits: [] };
        const nextExits = ex ? [...new Set([...(curEntry.exits || []), ex.id])] : (curEntry.exits || []);
        const totalEx = activePuzzle.exits?.length || 0;
        const solved = totalEx > 0 ? nextExits.length >= totalEx : true;
        const next = { ...prev, [activePuzzle.id]: { solved, exits: nextExits } };
        saveProgress(next);
        return next;
      });
      return;
    }
    sfx('fail');
    playTriggerShake();
    // Stay faithful to Echo Weaver: only explain exact mismatch when Path Sight Trace is on.
    const hint = sight === 'trace'
      ? (REASON_MSG[res.reason] || 'Passkey rejected.')
      : 'ACCESS DENIED — sequence does not form a valid path.';
    spendAttempt(hint);
  }, [lockedOut, seqIds, activePuzzle, sight, sfx, playTriggerShake, spendAttempt]);

  // Keyboard shortcuts in Player mode
  useEffect(() => {
    if (mode !== 'play' || shareOpen) return undefined;
    const onKey = e => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.key === 'Backspace') { e.preventDefault(); onPlayBack(); }
      else if (e.key === 'Enter' && seqIds.length && !granted && !lockedOut) { e.preventDefault(); onPlaySubmit(); }
      else if (e.key.toLowerCase() === 'r' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); onPlayClear(); }
      else if (e.key === 'Escape' && granted) { setGranted(null); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, shareOpen, seqIds.length, granted, lockedOut, onPlayBack, onPlaySubmit, onPlayClear]);

  /* ---------------- CREATOR STATE ---------------- */
  const [draft, setDraft] = useState(() => clonePuzzle(activePuzzle));
  const [brush, setBrush] = useState('select');
  const [selectedCellId, setSelectedCellId] = useState(() => Object.keys(activePuzzle.cells)[0] || null);
  const [creatorTab, setCreatorTab] = useState('verify'); // 'verify' | 'generate' | 'rules'
  const [previewSolIdx, setPreviewSolIdx] = useState(-1);
  const [clipboardCell, setClipboardCell] = useState(null);
  const [showCreatorNumbers, setShowCreatorNumbers] = useState(true);
  const [showCreatorTracks, setShowCreatorTracks] = useState(true);

  const [genOpts, setGenOpts] = useState({
    presetId: '4x4',
    seed: 1313,
    complexity: 0.65,
    exitCount: 1,
    blankCount: 1,
    brokenCount: 1,
    decoyDensity: 0.72,
    mismatchBias: 0.72,
    blindNotchBias: 0.4,
    useBridges: true,
    maxAttempts: 0,
  });

  const analysis = useMemo(() => analyzePuzzle(draft, { maxSolutions: 24 }), [draft]);
  const selectedCell = selectedCellId ? draft.cells[selectedCellId] : null;
  const previewSol = previewSolIdx >= 0 ? analysis.solutions[previewSolIdx] || null : null;

  const updateDraft = useCallback(fn => {
    setDraft(prev => {
      const next = clonePuzzle(prev);
      fn(next);
      return normalizePuzzle(next);
    });
    setPreviewSolIdx(-1);
  }, []);

  const onCreatorToggleExit = useCallback((cellId, dir) => {
    updateDraft(p => {
      const cell = p.cells[cellId];
      if (!cell || getNeighbor(p, cell, dir)) return;
      const idx = p.exits.findIndex(e => e.cellId === cellId && e.dir === dir);
      if (idx >= 0) {
        p.exits.splice(idx, 1);
      } else {
        if (!cell.ports[dir] && cell.kind !== 'blank') cell.ports[dir] = 'A';
        p.exits.push({
          id: `exit-${Date.now().toString(36).slice(-4)}`,
          cellId,
          dir,
          label: `EXIT ${p.exits.length + 1}`,
          message: 'Destination unsealed.',
        });
      }
    });
    sfx('edit');
  }, [updateDraft, sfx]);

  const onCreatorTileClick = useCallback(id => {
    setSelectedCellId(id);
    if (brush === 'select') return;
    if (brush === 'exit') {
      const cell = draft.cells[id];
      const outer = DIRS.find(d => !getNeighbor(draft, cell, d));
      if (outer) onCreatorToggleExit(id, outer);
      else toast('Only outer-edge keys can carry an exit seal.');
      return;
    }
    updateDraft(p => {
      const c = p.cells[id];
      if (!c) return;
      if (brush === 'start') {
        Object.values(p.cells).forEach(x => { if (x.kind === 'start') x.kind = 'normal'; });
        c.kind = 'start';
        const openD = DIRS.find(d => c.ports[d]) || (getNeighbor(p, c, 'N') ? 'N' : DIRS.find(d => getNeighbor(p, c, d)) || 'N');
        const tr = c.ports[openD] ? c.ports[openD][0] : 'A';
        c.ports = { N: '', E: '', S: '', W: '', [openD]: tr };
      } else if (brush === 'blank') {
        c.kind = 'blank';
        c.ports = { N: '', E: '', S: '', W: '' };
        c.blindNotches = { N: '', E: '', S: '', W: '' };
      } else if (brush === 'broken') {
        c.kind = 'broken';
        c.ports = { N: '', E: '', S: '', W: '' };
        c.blindNotches = { N: '', E: '', S: '', W: '' };
      } else if (brush === 'clear') {
        c.kind = 'normal';
        c.routing = 'hub';
        c.ports = { N: '', E: '', S: '', W: '' };
        c.blindNotches = { N: '', E: '', S: '', W: '' };
      }
    });
    sfx('edit');
  }, [brush, draft, onCreatorToggleExit, updateDraft, sfx, toast]);

  const cyclePort = (dir) => {
    if (!selectedCell) return;
    updateDraft(p => {
      const c = p.cells[selectedCell.id];
      const cur = c.ports[dir] || '';
      if (c.kind === 'start') {
        // Start tiles keep one clean opening notch.
        const next = cur === '' ? 'A' : cur === 'A' ? 'B' : '';
        c.ports = { N: '', E: '', S: '', W: '', [dir]: next };
      } else {
        const next = TRACK_CYCLE[(TRACK_CYCLE.indexOf(cur) + 1) % TRACK_CYCLE.length];
        c.ports[dir] = next;
      }
    });
    sfx('edit');
  };

  const toggleBlind = (dir) => {
    if (!selectedCell) return;
    updateDraft(p => {
      const c = p.cells[selectedCell.id];
      const cur = c.blindNotches[dir] || '';
      c.blindNotches[dir] = NOTCH_CYCLE[(NOTCH_CYCLE.indexOf(cur) + 1) % NOTCH_CYCLE.length];
    });
    sfx('edit');
  };

  const handleGenerate = (newSeed = genOpts.seed) => {
    const preset = GRID_PRESETS.find(g => g.id === genOpts.presetId) || GRID_PRESETS[2];
    const generated = generatePuzzle({
      cols: preset.cols,
      rows: preset.rows,
      footerCols: preset.footerCols,
      seed: newSeed,
      complexity: genOpts.complexity,
      exitCount: genOpts.exitCount,
      blankCount: genOpts.blankCount,
      brokenCount: genOpts.brokenCount,
      decoyDensity: genOpts.decoyDensity,
      mismatchBias: genOpts.mismatchBias,
      blindNotchBias: genOpts.blindNotchBias,
      useBridges: genOpts.useBridges,
      maxAttempts: genOpts.maxAttempts,
    });
    setDraft(generated);
    setSelectedCellId(Object.keys(generated.cells)[0] || null);
    setPreviewSolIdx(0);
    setGenOpts(o => ({ ...o, seed: newSeed }));
    toast(`Generated ${preset.label} (seed ${newSeed})`);
    sfx('grant');
  };

  const handleAutoLockUnique = () => {
    if (!analysis.solutions.length) {
      toast('No solution exists yet to lock onto.');
      return;
    }
    const keep = draft.exits.length
      ? draft.exits.map(ex => analysis.solutions.find(s => s.exit?.id === ex.id)).filter(Boolean)
      : [previewSol || analysis.solutions[0]];
    if (!keep.length) return;
    const lockedPuzzle = lockToSolutions(draft, keep);
    setDraft(lockedPuzzle);
    setPreviewSolIdx(0);
    toast('Locked decoy seams around chosen path(s).');
    sfx('edit');
  };

  const handleSaveToLibrary = () => {
    const clean = normalizePuzzle(draft);
    if (!clean.id || clean.id.startsWith('preset-')) {
      clean.id = `usr-${slugify(clean.title)}-${Date.now().toString(36).slice(-4)}`;
    }
    const next = [clean, ...customs.filter(x => x.id !== clean.id)];
    setCustoms(next);
    saveCustomPuzzles(next);
    setDraft(clean);
    toast(`Saved “${clean.title}” to library.`);
  };

  const handleDeleteCustom = (id, e) => {
    e.stopPropagation();
    const next = customs.filter(x => x.id !== id);
    setCustoms(next);
    saveCustomPuzzles(next);
    toast('Removed from library.');
  };

  const handleSaveDisk = () => {
    try {
      const savedPath = saveToDisk(draft);
      setDiskFiles(listDiskPuzzles());
      toast(`Saved to ${savedPath}`);
    } catch (e) {
      toast(`Disk save failed: ${e.message}`);
    }
  };

  const handlePlaytest = () => {
    const clean = clonePuzzle(draft);
    setActivePuzzle(clean);
    resetPlayState(clean);
    setMode('play');
  };

  const handleEditCopy = () => {
    const copy = clonePuzzle(activePuzzle);
    copy.id = `usr-${slugify(copy.title)}-${Date.now().toString(36).slice(-4)}`;
    setDraft(copy);
    setSelectedCellId(Object.keys(copy.cells)[0] || null);
    setPreviewSolIdx(-1);
    setMode('create');
  };

  const handleImport = (imported) => {
    if (mode === 'create') {
      setDraft(imported);
      setSelectedCellId(Object.keys(imported.cells)[0] || null);
      setPreviewSolIdx(-1);
    } else {
      selectPuzzle(imported);
    }
    toast(`Loaded “${imported.title}”.`);
  };

  const curProg = progress[activePuzzle.id] || { solved: false, exits: [] };
  const activeGridPreset = GRID_PRESETS.find(
    g => g.cols === draft.cols && g.rows === draft.rows && JSON.stringify(g.footerCols) === JSON.stringify(draft.footerCols),
  )?.id || 'custom';

  return (
    <div className="mz-root" data-skin={skin}>
      {/* Top Bar */}
      <header className="mz-head">
        <div className="mz-brand">
          <BrandGlyph />
          <div>
            <b>THE PATH</b>{' '}
            <small>{skin === 'congregation' ? 'CONGREGATION' : 'MAZELANG'}</small>
          </div>
        </div>

        {!locked && (
          <div className="mz-seg" role="tablist" aria-label="Mode">
            <button type="button" role="tab" aria-selected={mode === 'play'} className={mode === 'play' ? 'on' : ''} onClick={() => setMode('play')}>Play</button>
            <button type="button" role="tab" aria-selected={mode === 'create'} className={mode === 'create' ? 'on' : ''} onClick={() => setMode('create')}>Create</button>
          </div>
        )}

        <div className="mz-grow" />

        <div className="mz-head-acts">
          <div className="mz-seg" aria-label="Skin">
            <button type="button" className={skin === 'vanta' ? 'on' : ''} onClick={() => setSkin('vanta')}>VANTA</button>
            <button type="button" className={skin === 'congregation' ? 'on' : ''} onClick={() => setSkin('congregation')}>Congregation</button>
          </div>
          <button type="button" className={`mz-btn sm ${muted ? '' : 'active'}`} onClick={() => setMuted(m => !m)} title="Toggle keypad audio">
            {muted ? 'Muted' : 'Audio'}
          </button>
          {!locked && (
            <button type="button" className="mz-btn sm" onClick={() => setShareOpen(true)}>Share / Import</button>
          )}
        </div>
      </header>

      {/* ---------------- PLAYER MODE ---------------- */}
      {mode === 'play' && (
        <div className={`mz-body mode-play ${locked ? 'is-locked' : ''}`}>
          {!locked && (
            <aside className="mz-side">
              <div>
                <div className="mz-sec-t">Curated Gates</div>
                <div className="mz-list">
                  {PRESET_PUZZLES.map(p => {
                    const pr = progress[p.id];
                    const exTotal = p.exits?.length || 0;
                    const badge = pr?.solved ? '✓' : (exTotal > 0 && pr?.exits?.length ? `${pr.exits.length}/${exTotal}` : '');
                    return (
                      <button
                        key={p.id}
                        type="button"
                        className={`mz-item ${activePuzzle.id === p.id ? 'on' : ''}`}
                        onClick={() => selectPuzzle(p)}
                      >
                        <div className="mz-item-t">
                          <b>{p.title}</b>
                          <small>{p.cols}×{p.rows}{p.footerCols?.length ? `+${p.footerCols.length}` : ''} · {p.subtitle}</small>
                        </div>
                        {badge && <span className="mz-item-ok">{badge}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>

              {customs.length > 0 && (
                <div>
                  <div className="mz-sec-t">Your Library</div>
                  <div className="mz-list">
                    {customs.map(p => (
                      <button
                        key={p.id}
                        type="button"
                        className={`mz-item ${activePuzzle.id === p.id ? 'on' : ''}`}
                        onClick={() => selectPuzzle(p)}
                      >
                        <div className="mz-item-t">
                          <b>{p.title}</b>
                          <small>{p.cols}×{p.rows}{p.footerCols?.length ? `+${p.footerCols.length}` : ''} · CUSTOM</small>
                        </div>
                        {progress[p.id]?.solved && <span className="mz-item-ok">✓</span>}
                        <span className="mz-item-del" title="Delete" onClick={e => handleDeleteCustom(p.id, e)}>×</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {diskFiles.length > 0 && (
                <div>
                  <div className="mz-sec-t">VANTA Disk</div>
                  <div className="mz-list">
                    {diskFiles.map(f => (
                      <button
                        key={f.path}
                        type="button"
                        className="mz-item"
                        onClick={() => {
                          try { selectPuzzle(readDiskPuzzle(f.path)); toast(`Opened ${f.name}`); } catch (e) { toast(e.message); }
                        }}
                      >
                        <div className="mz-item-t">
                          <b>{f.name}</b>
                          <small>{DISK_DIR}</small>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </aside>
          )}

          <main className="mz-stage" style={{ backgroundImage: `url(${PATH_UI[skin === 'vanta' ? 'terminal-bg-vanta' : 'terminal-bg-cong']})`, backgroundSize: '128px 128px', backgroundRepeat: 'repeat' }}>
            <div className={`mz-terminal ${skin === 'vanta' ? 'has-vanta-frame' : ''} ${shake ? 'is-shake' : ''}`}>
              {skin === 'vanta' ? (
                <>
                  <img src={PATH_EDGES['corner-tl']} alt="" className="mz-frame-c tl" draggable={false} />
                  <img src={PATH_EDGES['corner-tr']} alt="" className="mz-frame-c tr" draggable={false} />
                  <img src={PATH_EDGES['corner-bl']} alt="" className="mz-frame-c bl" draggable={false} />
                  <img src={PATH_EDGES['corner-br']} alt="" className="mz-frame-c br" draggable={false} />
                  <span className="mz-frame-e top" style={{ backgroundImage: `url(${PATH_EDGES['edge-top']})` }} aria-hidden="true" />
                  <span className="mz-frame-e bottom" style={{ backgroundImage: `url(${PATH_EDGES['edge-bottom']})` }} aria-hidden="true" />
                  <span className="mz-frame-e left" style={{ backgroundImage: `url(${PATH_EDGES['edge-left']})` }} aria-hidden="true" />
                  <span className="mz-frame-e right" style={{ backgroundImage: `url(${PATH_EDGES['edge-right']})` }} aria-hidden="true" />
                </>
              ) : (
                <>
                  <i className="mz-corner tl" /><i className="mz-corner tr" />
                  <i className="mz-corner bl" /><i className="mz-corner br" />
                </>
              )}

              <div className="mz-term-head">
                <div className="mz-term-title">
                  <h2>{activePuzzle.title}</h2>
                  <span>{activePuzzle.subtitle}</span>
                </div>
                {activePuzzle.rules?.maxAttempts > 0 && (
                  <div className="mz-attempts" title={`${attemptsLeft} attempts remaining`}>
                    {Array.from({ length: activePuzzle.rules.maxAttempts }).map((_, i) => (
                      <i key={i} className={i < attemptsLeft ? 'on' : 'spent'} />
                    ))}
                  </div>
                )}
              </div>
              {skin === 'vanta' && <img src={PATH_UI['crest-divider']} alt="" className="mz-crest" draggable={false} />}

              {/* Entered sequence tape */}
              <div className="mz-seq" aria-label="Entered key sequence">
                {seqIds.length === 0 ? (
                  <span className="mz-seq-empty">AWAITING PATH INPUT…</span>
                ) : (
                  seqIds.map((id, i) => (
                    <div key={`${id}-${i}`} className="mz-seq-slot">
                      <TileGlyph
                        cell={activePuzzle.cells[id]}
                        size={34}
                        skin={skin}
                        compact
                        inSeq
                        badStep={sight === 'trace' && liveTrace.brokenAt === i}
                      />
                    </div>
                  ))
                )}
                <span className="mz-seq-count">{seqIds.length}</span>
              </div>

              <Board
                puzzle={activePuzzle}
                mode="play"
                skin={skin}
                seqIds={seqIds}
                brokenAt={sight === 'trace' ? liveTrace.brokenAt : -1}
                showNumbers={showNumbers}
                showTracks={sight === 'tracks'}
                showExits={activePuzzle.exits?.length > 0 || sight !== 'off'}
                pulseStart={pulseStart}
                trace={sight === 'trace' ? {
                  seqIds,
                  brokenAt: liveTrace.brokenAt,
                  exitDir: liveTrace.exitCandidates?.[0]?.dir || null,
                } : null}
                disabled={lockedOut}
                onTileClick={onPlayTileClick}
                onBack={onPlayBack}
                onSubmit={onPlaySubmit}
                onClear={onPlayClear}
              />

              <div className={`mz-status ${status.kind === 'ok' ? 'ok' : status.kind === 'bad' ? 'bad' : status.kind === 'lock' ? 'lock' : ''}`}>
                <span>{status.text}</span>
                {lockedOut && (
                  <button type="button" className="mz-btn sm" onClick={() => resetPlayState(activePuzzle)}>Reset</button>
                )}
              </div>

              {granted && (
                <div className="mz-granted">
                  <div className={`mz-granted-card ${skin === 'vanta' ? 'is-stamped' : ''}`}>
                    <small>{activePuzzle.subtitle}</small>
                    {skin === 'vanta' ? (
                      <div className="mz-stamp-wrap">
                        <img src={PATH_UI['stamp-granted']} alt="" className="mz-stamp-img" draggable={false} />
                        <h3>{granted.title}</h3>
                      </div>
                    ) : (
                      <h3>{granted.title}</h3>
                    )}
                    <p>{granted.message}</p>
                    <div className="mz-row" style={{ justifyContent: 'center', marginTop: 6 }}>
                      <button type="button" className="mz-btn sm" onClick={() => { setGranted(null); setSeqIds([]); }}>
                        {activePuzzle.exits?.length > 1 ? 'Find Another Exit' : 'Replay'}
                      </button>
                      {!locked && activePuzzle.id.startsWith('preset-') && (() => {
                        const i = PRESET_PUZZLES.findIndex(p => p.id === activePuzzle.id);
                        const nxt = PRESET_PUZZLES[i + 1];
                        return nxt ? (
                          <button type="button" className="mz-btn primary sm" onClick={() => selectPuzzle(nxt)}>
                            Next Gate →
                          </button>
                        ) : null;
                      })()}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Path Sight & helper bar */}
            <div className="mz-sight-bar">
              {activePuzzle.rules?.allowPathSight !== false && (
                <div className="mz-seg" aria-label="Path Sight lens">
                  <button type="button" className={sight === 'off' ? 'on' : ''} onClick={() => setSight('off')}>Sight: Off</button>
                  <button type="button" className={sight === 'tracks' ? 'on' : ''} onClick={() => setSight('tracks')}>Tracks</button>
                  <button type="button" className={sight === 'trace' ? 'on' : ''} onClick={() => setSight('trace')}>Trace</button>
                </div>
              )}
              {activePuzzle.rules?.allowPulseStart !== false && (
                <button type="button" className={`mz-btn sm ${pulseStart ? 'active' : ''}`} onClick={() => setPulseStart(v => !v)}>
                  {pulseStart ? 'Hide Start Hint' : 'Pulse Start'}
                </button>
              )}
              <button type="button" className={`mz-btn sm ${showNumbers ? 'active' : ''}`} onClick={() => setShowNumbers(v => !v)}>
                Key Numbers
              </button>
              <button type="button" className="mz-btn sm" onClick={onPlayClear} disabled={!seqIds.length && !lockedOut}>
                Reset
              </button>
            </div>
          </main>

          <aside className="mz-side mz-side-r">
            <div className="mz-card">
              <div className="mz-sec-t" style={{ marginTop: 0 }}>Inscription</div>
              <p className="mz-clue">“{activePuzzle.clue || 'No inscription carved.'}”</p>
            </div>

            <div className="mz-card">
              <div className="mz-sec-t" style={{ marginTop: 0 }}>Rules</div>
              <div className="mz-tags">
                <span className="mz-tag">{activePuzzle.cols}×{activePuzzle.rows}{activePuzzle.footerCols?.length ? `+${activePuzzle.footerCols.length}` : ''}</span>
                {activePuzzle.rules?.noConsecutiveBlanks && <span className="mz-tag gold">No 2× Blank</span>}
                {activePuzzle.rules?.maxAttempts > 0 && <span className="mz-tag bad">Max {activePuzzle.rules.maxAttempts} Tries</span>}
                {activePuzzle.rules?.penalizeBroken && <span className="mz-tag bad">Cracked Faults Cost Try</span>}
                {activePuzzle.exits?.length > 1 && <span className="mz-tag gold">{activePuzzle.exits.length} Exits</span>}
              </div>
              <p className="mz-muted">
                Every keycap holds carved grooves along two parallel tracks (A and B). Matching grooves connect across seams; offset grooves stay shut. Shallow cuts are decoys.
              </p>
            </div>

            {activePuzzle.exits?.length > 0 && (
              <div className="mz-card">
                <div className="mz-sec-t" style={{ marginTop: 0 }}>Destinations ({curProg.exits?.length || 0}/{activePuzzle.exits.length})</div>
                {activePuzzle.exits.map(ex => {
                  const found = curProg.exits?.includes(ex.id);
                  return (
                    <div key={ex.id} className="mz-row" style={{ justifyContent: 'space-between', fontFamily: 'var(--f-mono)', fontSize: 11.5 }}>
                      <span>{ex.label}</span>
                      <span style={{ color: found ? 'var(--kp-ok)' : 'var(--kp-fg-3)' }}>{found ? 'UNSEALED' : 'SEALED'}</span>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mz-card">
              <div className="mz-sec-t" style={{ marginTop: 0 }}>Controls</div>
              <p className="mz-muted">Click keys in order · Click last key or <kbd>Backspace</kbd> to undo · <kbd>Enter</kbd> to submit · <kbd>R</kbd> to clear.</p>
              {!locked && (
                <button type="button" className="mz-btn sm" onClick={handleEditCopy}>Edit Copy in Creator</button>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ---------------- CREATOR MODE ---------------- */}
      {mode === 'create' && !locked && (
        <div className="mz-body mode-create">
          {/* Left Panel: Grid & Tile Inspector */}
          <aside className="mz-side">
            <div>
              <div className="mz-sec-t">Grid Layout</div>
              <div className="mz-field">
                <select
                  value={activeGridPreset}
                  onChange={e => {
                    const pr = GRID_PRESETS.find(g => g.id === e.target.value);
                    if (pr) updateDraft(p => Object.assign(p, resizePuzzle(p, pr.cols, pr.rows, pr.footerCols)));
                  }}
                >
                  {GRID_PRESETS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                  {activeGridPreset === 'custom' && <option value="custom">Custom ({draft.cols}×{draft.rows})</option>}
                </select>
              </div>
              <div className="mz-row-2" style={{ marginTop: 6 }}>
                <div className="mz-field">
                  <label>Cols</label>
                  <input type="number" min={2} max={7} value={draft.cols} onChange={e => updateDraft(p => Object.assign(p, resizePuzzle(p, Number(e.target.value), p.rows, p.footerCols)))} />
                </div>
                <div className="mz-field">
                  <label>Rows</label>
                  <input type="number" min={2} max={7} value={draft.rows} onChange={e => updateDraft(p => Object.assign(p, resizePuzzle(p, p.cols, Number(e.target.value), p.footerCols)))} />
                </div>
              </div>
            </div>

            <div>
              <div className="mz-sec-t">Paint Brush</div>
              <div className="mz-tools-grid">
                {BRUSHES.map(b => (
                  <button key={b.id} type="button" className={`mz-btn sm ${brush === b.id ? 'primary' : ''}`} onClick={() => setBrush(b.id)}>
                    {b.label}
                  </button>
                ))}
              </div>
            </div>

            {selectedCell && (
              <div className="mz-card">
                <div className="mz-row" style={{ justifyContent: 'space-between' }}>
                  <div className="mz-sec-t" style={{ margin: 0 }}>Tile #{selectedCell.code} ({selectedCell.r},{selectedCell.c})</div>
                  <div className="mz-row">
                    <button type="button" className="mz-btn sm" title="Copy tile" onClick={() => { setClipboardCell(JSON.parse(JSON.stringify(selectedCell))); toast('Tile copied'); }}>Cp</button>
                    <button type="button" className="mz-btn sm" title="Paste tile" disabled={!clipboardCell} onClick={() => updateDraft(p => {
                      const c = p.cells[selectedCell.id];
                      c.kind = clipboardCell.kind === 'start' ? 'normal' : clipboardCell.kind;
                      c.routing = clipboardCell.routing;
                      c.ports = { ...clipboardCell.ports };
                      c.blindNotches = { ...clipboardCell.blindNotches };
                    })}>Ps</button>
                  </div>
                </div>

                <div className="mz-field">
                  <label>Kind</label>
                  <div className="mz-tools-grid">
                    {['normal', 'start', 'blank', 'broken'].map(k => (
                      <button
                        key={k}
                        type="button"
                        className={`mz-btn sm ${selectedCell.kind === k ? 'active' : ''}`}
                        onClick={() => updateDraft(p => {
                          if (k === 'start') Object.values(p.cells).forEach(x => { if (x.kind === 'start') x.kind = 'normal'; });
                          p.cells[selectedCell.id].kind = k;
                          if (k === 'blank' || k === 'broken') {
                            p.cells[selectedCell.id].ports = { N: '', E: '', S: '', W: '' };
                          }
                        })}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>

                {(selectedCell.kind === 'normal' || selectedCell.kind === 'start') && (
                  <>
                    <div className="mz-field">
                      <label><span>Ports (click: Off → A → B → AB)</span></label>
                      <div className="mz-port-pad">
                        <div />
                        <button type="button" className={`mz-port-btn ${selectedCell.ports.N ? 'has-port' : ''}`} onClick={() => cyclePort('N')}>
                          <span>N</span><b>{selectedCell.ports.N || '—'}</b>
                        </button>
                        <div />
                        <button type="button" className={`mz-port-btn ${selectedCell.ports.W ? 'has-port' : ''}`} onClick={() => cyclePort('W')}>
                          <span>W</span><b>{selectedCell.ports.W || '—'}</b>
                        </button>
                        <div className="mz-port-center">
                          <TileGlyph cell={selectedCell} size={74} skin={skin} />
                        </div>
                        <button type="button" className={`mz-port-btn ${selectedCell.ports.E ? 'has-port' : ''}`} onClick={() => cyclePort('E')}>
                          <span>E</span><b>{selectedCell.ports.E || '—'}</b>
                        </button>
                        <div />
                        <button type="button" className={`mz-port-btn ${selectedCell.ports.S ? 'has-port' : ''}`} onClick={() => cyclePort('S')}>
                          <span>S</span><b>{selectedCell.ports.S || '—'}</b>
                        </button>
                        <div />
                      </div>
                    </div>

                    {selectedCell.kind === 'normal' && (
                      <div className="mz-field">
                        <label>Internal Routing</label>
                        <div className="mz-tools-grid">
                          {ROUTINGS.map(rt => (
                            <button
                              key={rt}
                              type="button"
                              className={`mz-btn sm ${selectedCell.routing === rt ? 'active' : ''}`}
                              onClick={() => updateDraft(p => { p.cells[selectedCell.id].routing = rt; })}
                            >
                              {ROUTING_LABELS[rt]}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="mz-field">
                      <label>Blind Decoy Notches (A/B)</label>
                      <div className="mz-notch-row">
                        {DIRS.map(d => (
                          <button
                            key={d}
                            type="button"
                            className={`mz-notch-btn ${selectedCell.blindNotches[d] ? 'on' : ''}`}
                            onClick={() => toggleBlind(d)}
                          >
                            {d}:{selectedCell.blindNotches[d] || '—'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="mz-row">
                      <button type="button" className="mz-btn sm" onClick={() => updateDraft(p => { p.cells[selectedCell.id] = rotateCell(p.cells[selectedCell.id], true); })}>↻ 90°</button>
                      <button type="button" className="mz-btn sm" onClick={() => updateDraft(p => { p.cells[selectedCell.id] = flipCell(p.cells[selectedCell.id], 'h'); })}>Flip H</button>
                      <button type="button" className="mz-btn sm" onClick={() => updateDraft(p => { p.cells[selectedCell.id] = flipCell(p.cells[selectedCell.id], 'v'); })}>Flip V</button>
                    </div>
                  </>
                )}
              </div>
            )}
          </aside>

          {/* Center Stage: Live Editable Board */}
          <main className="mz-stage" style={{ backgroundImage: `url(${PATH_UI[skin === 'vanta' ? 'terminal-bg-vanta' : 'terminal-bg-cong']})`, backgroundSize: '128px 128px', backgroundRepeat: 'repeat' }}>
            <div className={`mz-terminal ${skin === 'vanta' ? 'has-vanta-frame' : ''}`}>
              {skin === 'vanta' ? (
                <>
                  <img src={PATH_EDGES['corner-tl']} alt="" className="mz-frame-c tl" draggable={false} />
                  <img src={PATH_EDGES['corner-tr']} alt="" className="mz-frame-c tr" draggable={false} />
                  <img src={PATH_EDGES['corner-bl']} alt="" className="mz-frame-c bl" draggable={false} />
                  <img src={PATH_EDGES['corner-br']} alt="" className="mz-frame-c br" draggable={false} />
                  <span className="mz-frame-e top" style={{ backgroundImage: `url(${PATH_EDGES['edge-top']})` }} aria-hidden="true" />
                  <span className="mz-frame-e bottom" style={{ backgroundImage: `url(${PATH_EDGES['edge-bottom']})` }} aria-hidden="true" />
                  <span className="mz-frame-e left" style={{ backgroundImage: `url(${PATH_EDGES['edge-left']})` }} aria-hidden="true" />
                  <span className="mz-frame-e right" style={{ backgroundImage: `url(${PATH_EDGES['edge-right']})` }} aria-hidden="true" />
                </>
              ) : (
                <>
                  <i className="mz-corner tl" /><i className="mz-corner tr" />
                  <i className="mz-corner bl" /><i className="mz-corner br" />
                </>
              )}

              <div className="mz-term-head">
                <div className="mz-term-title">
                  <h2>{draft.title}</h2>
                  <span>{draft.subtitle} · EDITOR</span>
                </div>
                <span className={`mz-tag ${analysis.solvable ? (analysis.unique ? 'ok' : 'gold') : 'bad'}`}>
                  {!analysis.solvable ? 'UNSOLVABLE' : analysis.unique ? 'UNIQUE' : `${analysis.solutionCount}${analysis.truncated ? '+' : ''} PATHS`}
                </span>
              </div>
              {skin === 'vanta' && <img src={PATH_UI['crest-divider']} alt="" className="mz-crest" draggable={false} />}

              <Board
                puzzle={draft}
                mode="create"
                skin={skin}
                selectedId={selectedCellId}
                showNumbers={showCreatorNumbers}
                showTracks={showCreatorTracks}
                showExits
                highlightPath={previewSol ? { path: previewSol.path, exitDir: previewSol.exitDir } : null}
                onTileClick={onCreatorTileClick}
                onToggleExit={onCreatorToggleExit}
              />
            </div>

            <div className="mz-sight-bar">
              <button type="button" className={`mz-btn sm ${showCreatorTracks ? 'active' : ''}`} onClick={() => setShowCreatorTracks(v => !v)}>Seam Guides</button>
              <button type="button" className={`mz-btn sm ${showCreatorNumbers ? 'active' : ''}`} onClick={() => setShowCreatorNumbers(v => !v)}>Numbers</button>
              <button type="button" className="mz-btn primary sm" onClick={handlePlaytest}>Playtest Draft →</button>
              <button type="button" className="mz-btn sm" onClick={() => setDraft(createEmptyPuzzle({ title: 'Blank Gate', cols: draft.cols, rows: draft.rows, footerCols: draft.footerCols }))}>New Blank</button>
            </div>
          </main>

          {/* Right Panel: Verify | Generate | Rules & Save */}
          <aside className="mz-side mz-side-r">
            <div className="mz-tabs" role="tablist">
              <button type="button" className={creatorTab === 'verify' ? 'on' : ''} onClick={() => setCreatorTab('verify')}>Verify</button>
              <button type="button" className={creatorTab === 'generate' ? 'on' : ''} onClick={() => setCreatorTab('generate')}>Generate</button>
              <button type="button" className={creatorTab === 'rules' ? 'on' : ''} onClick={() => setCreatorTab('rules')}>Rules</button>
            </div>

            {creatorTab === 'verify' && (
              <>
                <div className="mz-card">
                  <div className="mz-row" style={{ justifyContent: 'space-between' }}>
                    <span className={`mz-tag ${analysis.solvable ? (analysis.unique ? 'ok' : 'gold') : 'bad'}`}>
                      {!analysis.solvable ? 'UNSOLVABLE' : analysis.unique ? 'SOLVABLE · UNIQUE' : `SOLVABLE · ${analysis.solutionCount}${analysis.truncated ? '+' : ''} PATHS`}
                    </span>
                    <span className="mz-tag">{analysis.difficulty}</span>
                  </div>
                  <div className="mz-metrics">
                    <div className="mz-metric"><b>{analysis.stats.shortestLen || '—'}</b><span>Min Steps</span></div>
                    <div className="mz-metric"><b>{analysis.stats.mismatches}</b><span>Traps</span></div>
                    <div className="mz-metric"><b>{analysis.stats.blindNotches}</b><span>Blinds</span></div>
                    <div className="mz-metric"><b>{analysis.stats.deadEnds}</b><span>Dead Ends</span></div>
                    <div className="mz-metric"><b>{analysis.stats.blanks}</b><span>Blanks</span></div>
                    <div className="mz-metric"><b>{analysis.stats.bridges}</b><span>Bridges</span></div>
                  </div>
                </div>

                {analysis.warnings.length > 0 && (
                  <div className="mz-card">
                    <div className="mz-sec-t" style={{ marginTop: 0 }}>Diagnostics</div>
                    {analysis.warnings.map((w, i) => (
                      <div key={i} className={`mz-warn ${w.level}`}>{w.msg}</div>
                    ))}
                  </div>
                )}

                <div className="mz-card">
                  <div className="mz-row" style={{ justifyContent: 'space-between' }}>
                    <div className="mz-sec-t" style={{ margin: 0 }}>Solutions ({analysis.solutionCount}{analysis.truncated ? '+' : ''})</div>
                    {analysis.solutionCount > 1 && (
                      <button type="button" className="mz-btn sm" onClick={handleAutoLockUnique}>Auto-lock Unique</button>
                    )}
                  </div>
                  {analysis.solutions.length === 0 ? (
                    <p className="mz-muted">No valid path currently reaches an exit edge.</p>
                  ) : (
                    <div className="mz-list">
                      {analysis.solutions.slice(0, 10).map((s, i) => (
                        <button
                          key={i}
                          type="button"
                          className={`mz-sol-item ${previewSolIdx === i ? 'on' : ''}`}
                          onClick={() => setPreviewSolIdx(v => (v === i ? -1 : i))}
                        >
                          <span>{s.codes.join('→')}</span>
                          <span style={{ color: 'var(--kp-trace)', flex: 'none' }}>{s.exit ? s.exit.label : `EXIT ${s.exitDir}`}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {creatorTab === 'generate' && (
              <div className="mz-card">
                <div className="mz-field">
                  <label>Grid Preset</label>
                  <select value={genOpts.presetId} onChange={e => setGenOpts(o => ({ ...o, presetId: e.target.value }))}>
                    {GRID_PRESETS.map(g => <option key={g.id} value={g.id}>{g.label}</option>)}
                  </select>
                </div>
                <div className="mz-row-2">
                  <div className="mz-field">
                    <label>Seed</label>
                    <input type="number" value={genOpts.seed} onChange={e => setGenOpts(o => ({ ...o, seed: Number(e.target.value) || 1 }))} />
                  </div>
                  <div className="mz-field">
                    <label>Exits (1–4)</label>
                    <input type="number" min={1} max={4} value={genOpts.exitCount} onChange={e => setGenOpts(o => ({ ...o, exitCount: Math.max(1, Math.min(4, Number(e.target.value) || 1)) }))} />
                  </div>
                </div>
                <div className="mz-field">
                  <label><span>Path Length</span><span>{Math.round(genOpts.complexity * 100)}%</span></label>
                  <input type="range" min={0.1} max={1} step={0.05} value={genOpts.complexity} onChange={e => setGenOpts(o => ({ ...o, complexity: Number(e.target.value) }))} />
                </div>
                <div className="mz-field">
                  <label><span>Decoy Density</span><span>{Math.round(genOpts.decoyDensity * 100)}%</span></label>
                  <input type="range" min={0} max={1} step={0.05} value={genOpts.decoyDensity} onChange={e => setGenOpts(o => ({ ...o, decoyDensity: Number(e.target.value) }))} />
                </div>
                <div className="mz-field">
                  <label><span>A/B Mismatch Traps</span><span>{Math.round(genOpts.mismatchBias * 100)}%</span></label>
                  <input type="range" min={0} max={1} step={0.05} value={genOpts.mismatchBias} onChange={e => setGenOpts(o => ({ ...o, mismatchBias: Number(e.target.value) }))} />
                </div>
                <div className="mz-field">
                  <label><span>Blind Decoy Notches</span><span>{Math.round(genOpts.blindNotchBias * 100)}%</span></label>
                  <input type="range" min={0} max={1} step={0.05} value={genOpts.blindNotchBias} onChange={e => setGenOpts(o => ({ ...o, blindNotchBias: Number(e.target.value) }))} />
                </div>
                <div className="mz-row-2">
                  <div className="mz-field">
                    <label>Blank Wildcards</label>
                    <input type="number" min={0} max={4} value={genOpts.blankCount} onChange={e => setGenOpts(o => ({ ...o, blankCount: Math.max(0, Math.min(4, Number(e.target.value) || 0)) }))} />
                  </div>
                  <div className="mz-field">
                    <label>Broken Keys</label>
                    <input type="number" min={0} max={4} value={genOpts.brokenCount} onChange={e => setGenOpts(o => ({ ...o, brokenCount: Math.max(0, Math.min(4, Number(e.target.value) || 0)) }))} />
                  </div>
                </div>
                <label className="mz-check">
                  <span>Include Overpass / Elbow Tiles</span>
                  <input type="checkbox" checked={genOpts.useBridges} onChange={e => setGenOpts(o => ({ ...o, useBridges: e.target.checked }))} />
                </label>
                <div className="mz-row">
                  <button type="button" className="mz-btn primary" style={{ flex: 1 }} onClick={() => handleGenerate(genOpts.seed)}>Generate</button>
                  <button type="button" className="mz-btn" onClick={() => handleGenerate(Math.floor(Math.random() * 99999) + 1)}>Random Seed</button>
                </div>
              </div>
            )}

            {creatorTab === 'rules' && (
              <>
                <div className="mz-card">
                  <div className="mz-field"><label>Title</label><input type="text" value={draft.title} onChange={e => updateDraft(p => { p.title = e.target.value; })} /></div>
                  <div className="mz-field"><label>Subtitle</label><input type="text" value={draft.subtitle} onChange={e => updateDraft(p => { p.subtitle = e.target.value; })} /></div>
                  <div className="mz-field"><label>Inscription / Clue</label><textarea value={draft.clue} onChange={e => updateDraft(p => { p.clue = e.target.value; })} /></div>
                  <div className="mz-row-2">
                    <div className="mz-field"><label>Success Title</label><input type="text" value={draft.successTitle} onChange={e => updateDraft(p => { p.successTitle = e.target.value; })} /></div>
                    <div className="mz-field"><label>Max Attempts (0=∞)</label><input type="number" min={0} max={9} value={draft.rules.maxAttempts} onChange={e => updateDraft(p => { p.rules.maxAttempts = Math.max(0, Math.min(9, Number(e.target.value) || 0)); })} /></div>
                  </div>
                  <div className="mz-field"><label>Success Message</label><input type="text" value={draft.successMessage} onChange={e => updateDraft(p => { p.successMessage = e.target.value; })} /></div>
                  <label className="mz-check"><span>No 2× consecutive blanks</span><input type="checkbox" checked={draft.rules.noConsecutiveBlanks} onChange={e => updateDraft(p => { p.rules.noConsecutiveBlanks = e.target.checked; })} /></label>
                  <label className="mz-check"><span>Allow Path Sight lens</span><input type="checkbox" checked={draft.rules.allowPathSight} onChange={e => updateDraft(p => { p.rules.allowPathSight = e.target.checked; })} /></label>
                  <label className="mz-check"><span>Allow Pulse Start hint</span><input type="checkbox" checked={draft.rules.allowPulseStart} onChange={e => updateDraft(p => { p.rules.allowPulseStart = e.target.checked; })} /></label>
                  <label className="mz-check"><span>Cracked keys cost an attempt</span><input type="checkbox" checked={draft.rules.penalizeBroken} onChange={e => updateDraft(p => { p.rules.penalizeBroken = e.target.checked; })} /></label>
                </div>

                {draft.exits.length > 0 && (
                  <div className="mz-card">
                    <div className="mz-sec-t" style={{ marginTop: 0 }}>Labeled Exits</div>
                    {draft.exits.map((ex, i) => (
                      <div key={ex.id} className="mz-exit-row">
                        <div className="mz-exit-row-top">
                          <span>#{draft.cells[ex.cellId]?.code} · {ex.dir}</span>
                          <button type="button" className="mz-item-del" onClick={() => updateDraft(p => { p.exits.splice(i, 1); })}>×</button>
                        </div>
                        <div className="mz-field"><input type="text" value={ex.label} onChange={e => updateDraft(p => { p.exits[i].label = e.target.value; })} placeholder="Label" /></div>
                        <div className="mz-field"><input type="text" value={ex.message} onChange={e => updateDraft(p => { p.exits[i].message = e.target.value; })} placeholder="Unlock message" /></div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mz-card">
                  <div className="mz-sec-t" style={{ marginTop: 0 }}>Save &amp; Export</div>
                  <div className="mz-tools-grid">
                    <button type="button" className="mz-btn primary sm" onClick={handleSaveToLibrary}>Save to Library</button>
                    <button type="button" className="mz-btn sm" onClick={handleSaveDisk}>Save to VANTA Disk</button>
                    <button type="button" className="mz-btn sm" onClick={() => { downloadJson(draft); toast('Downloaded .mzl.json'); }}>Download JSON</button>
                    <button type="button" className="mz-btn sm" onClick={() => setShareOpen(true)}>Share Code</button>
                  </div>
                  <p className="mz-muted">VANTA Disk saves to <code>{DISK_DIR}/{slugify(draft.title)}.mzl.json</code> so you can also inspect it in Files &amp; Terminal.</p>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {shareOpen && (
        <ShareModal puzzle={mode === 'create' ? draft : activePuzzle} onClose={() => setShareOpen(false)} onImport={handleImport} toast={toast} />
      )}

      {toastMsg && <div className="mz-toast" role="status">{toastMsg}</div>}
    </div>
  );
}
