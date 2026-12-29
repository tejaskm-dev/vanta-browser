// Persistence for custom MazeLang puzzles, player progress, skin choice,
// and VANTA virtual disk sync (~/Documents/puzzles/*.mzl.json).
import * as fs from '../../os/fs.js';
import { exportPuzzleJson, importPuzzleJson, normalizePuzzle, slugify } from './model.js';

const KEY_CUSTOM = 'vanta.path.custom.v1';
const KEY_PROG = 'vanta.path.progress.v1';
const KEY_SKIN = 'vanta.path.skin';
export const DISK_DIR = '~/Documents/puzzles';

export function loadSkin() {
  try {
    return localStorage.getItem(KEY_SKIN) === 'congregation' ? 'congregation' : 'vanta';
  } catch {
    return 'vanta';
  }
}

export function saveSkin(skin) {
  try { localStorage.setItem(KEY_SKIN, skin); } catch { /* ignore */ }
}

export function loadCustomPuzzles() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_CUSTOM) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.map(x => {
      try { return normalizePuzzle(x); } catch { return null; }
    }).filter(Boolean);
  } catch {
    return [];
  }
}

export function saveCustomPuzzles(list) {
  try { localStorage.setItem(KEY_CUSTOM, JSON.stringify(list)); } catch { /* ignore */ }
}

export function loadProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY_PROG) || '{}');
    return raw && typeof raw === 'object' ? raw : {};
  } catch {
    return {};
  }
}

export function saveProgress(prog) {
  try { localStorage.setItem(KEY_PROG, JSON.stringify(prog)); } catch { /* ignore */ }
}

export function saveToDisk(puzzle) {
  const dir = fs.normalize(DISK_DIR);
  if (!fs.isDir(dir)) fs.mkdir(dir, { parents: true });
  const name = `${slugify(puzzle.title)}.mzl.json`;
  const path = `${dir}/${name}`;
  fs.write(path, exportPuzzleJson(puzzle));
  return path;
}

export function listDiskPuzzles() {
  try {
    const dir = fs.normalize(DISK_DIR);
    if (!fs.isDir(dir)) return [];
    return fs.list(dir)
      .filter(it => it.node.type === 'file' && /\.(mzl\.json|mzl|json)$/i.test(it.name))
      .map(it => ({ name: it.name, path: it.path, mtime: it.node.mtime || 0 }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return [];
  }
}

export function readDiskPuzzle(path) {
  const text = fs.read(path);
  return importPuzzleJson(text);
}

export function downloadJson(puzzle) {
  const blob = new Blob([exportPuzzleJson(puzzle)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slugify(puzzle.title)}.mzl.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
