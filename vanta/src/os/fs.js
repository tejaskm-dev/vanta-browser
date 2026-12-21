// VANTA's own disk. A tree kept in localStorage; nothing here touches the real
// filesystem. Files, Terminal, the text editor and DevTools all share it.
import { useSyncExternalStore } from 'react';
import { buildDisk, DISK_REV, MEDIA } from './disk.js';
import { userName, homeDir } from './user.js';

const KEY = 'vanta.fs.v1';
const now = () => Date.now();

export class FsError extends Error {
  constructor(code, path) {
    const msg = { ENOENT: 'No such file or directory', EEXIST: 'File exists', ENOTDIR: 'Not a directory', EISDIR: 'Is a directory', EACCES: 'Permission denied', ENOTEMPTY: 'Directory not empty', EINVAL: 'Invalid argument', EPERM: 'Operation not permitted' }[code];
    super(msg);
    this.code = code;
    this.path = path;
  }
}

let root = null;
let version = 0;
const subs = new Set();

function boot() {
  if (root) return;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved && saved.user === userName()) {
      root = saved.root;
      if ((saved.rev || 1) < DISK_REV) { upgrade(); save(); }
      return;
    }
  } catch { /* rebuild */ }
  root = buildDisk(userName());
  save();
}

// Disks made by an older VANTA get the media files added since, unless the
// player already moved or deleted them.
function upgrade() {
  for (const [path, info] of Object.entries(MEDIA(userName()))) {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    let dir = root;
    for (const p of parts) { dir = dir?.children?.[p]; }
    if (!dir || dir.type !== 'dir') continue;
    const have = dir.children[name];
    if (have && have.type === 'file') Object.assign(have, { size: info.size, src: info.src, poster: info.poster, binary: true });
    else if (!have) dir.children[name] = { type: 'file', content: '', binary: true, mtime: info.mtime || now(), mode: '-rw-r--r--', owner: userName(), ...info };
  }
}

// Every VANTA window has its own copy of the disk; when another window saves,
// take its copy so Files, Terminal and the browser agree.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', e => {
    if (e.key !== KEY || !e.newValue || !root) return;
    try {
      const saved = JSON.parse(e.newValue);
      if (saved?.user !== userName()) return;
      clearTimeout(timer);
      root = saved.root;
      version++;
      subs.forEach(f => f());
    } catch { /* ignore a half-written copy */ }
  });
}

let timer = 0;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ user: userName(), rev: DISK_REV, root })); } catch { /* disk full */ }
  }, 200);
}
function changed() { version++; save(); subs.forEach(f => f()); }

export const subscribe = f => { subs.add(f); return () => subs.delete(f); };
export const useFs = () => useSyncExternalStore(subscribe, () => version);

/* Paths */
export function normalize(path, cwd = homeDir()) {
  let p = path || '.';
  if (p === '~' || p.startsWith('~/')) p = homeDir() + p.slice(1);
  if (!p.startsWith('/')) p = `${cwd}/${p}`;
  const out = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return '/' + out.join('/');
}
export const basename = p => p.split('/').filter(Boolean).pop() || '/';
export const dirname = p => { const a = p.split('/').filter(Boolean); a.pop(); return '/' + a.join('/'); };
export const join = (...a) => normalize(a.join('/'), '/');
export const pretty = p => {
  const h = homeDir();
  return p === h ? '~' : p.startsWith(h + '/') ? '~' + p.slice(h.length) : p;
};

/* Permissions: your home and /tmp are yours, everything else is read-only,
   and a few places are closed outright. */
const CLOSED = ['/root', '/etc/shadow', '/var/log/vanta/watch.log', '/home/guest-list'];
const writable = p => { const h = homeDir(); return p === h || p.startsWith(h + '/') || p === '/tmp' || p.startsWith('/tmp/'); };
const closed = p => CLOSED.some(c => p === c || p.startsWith(c + '/'));

function walk(path, { follow = true } = {}) {
  boot();
  if (closed(path) && path !== '/') {
    const parent = CLOSED.find(c => path === c || path.startsWith(c + '/'));
    if (path !== parent) throw new FsError('EACCES', path);
  }
  let node = root;
  const parts = path.split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    if (node.type !== 'dir') throw new FsError('ENOTDIR', path);
    node = node.children[parts[i]];
    if (!node) return null;
    if (node.type === 'link' && (follow || i < parts.length - 1)) node = walk(normalize(node.target, '/' + parts.slice(0, i).join('/')));
    if (!node) return null;
  }
  return node;
}

export function stat(path, cwd) {
  const p = normalize(path, cwd);
  try { return walk(p); } catch (e) { if (e.code === 'EACCES') return { type: 'dir', locked: true, children: {}, mtime: 0, mode: 'drwx------', owner: 'root' }; throw e; }
}
export const exists = (path, cwd) => { try { return !!stat(path, cwd); } catch { return false; } };
export const isDir = (path, cwd) => { try { return stat(path, cwd)?.type === 'dir'; } catch { return false; } };

export function list(path, cwd) {
  const p = normalize(path, cwd);
  if (closed(p)) throw new FsError('EACCES', p);
  const n = walk(p);
  if (!n) throw new FsError('ENOENT', p);
  if (n.type !== 'dir') throw new FsError('ENOTDIR', p);
  return Object.entries(n.children).map(([name, node]) => ({ name, path: p === '/' ? `/${name}` : `${p}/${name}`, node, locked: closed(p === '/' ? `/${name}` : `${p}/${name}`) }));
}

export function read(path, cwd) {
  const p = normalize(path, cwd);
  if (closed(p)) throw new FsError('EACCES', p);
  const n = walk(p);
  if (!n) throw new FsError('ENOENT', p);
  if (n.type === 'dir') throw new FsError('EISDIR', p);
  touchRecent(p);
  return typeof n.content === 'function' ? n.content() : n.content ?? '';
}

export const sizeOf = n => (!n ? 0 : n.type === 'dir' ? 4096 : n.size ?? (n.content || '').length);

function parentOf(p, create = false) {
  const dir = dirname(p);
  const n = walk(dir);
  if (!n) throw new FsError('ENOENT', dir);
  if (n.type !== 'dir') throw new FsError('ENOTDIR', dir);
  if (!writable(dir) && !writable(p)) throw new FsError('EACCES', p);
  if (create && !writable(p)) throw new FsError('EACCES', p);
  return n;
}

export function write(path, content, { cwd, append = false } = {}) {
  const p = normalize(path, cwd);
  if (!writable(p)) throw new FsError('EACCES', p);
  const dir = parentOf(p, true);
  const name = basename(p);
  const old = dir.children[name];
  if (old?.type === 'dir') throw new FsError('EISDIR', p);
  dir.children[name] = { type: 'file', content: append && old ? (old.content || '') + content : content, mtime: now(), mode: old?.mode || '-rw-r--r--', owner: userName() };
  dir.mtime = now();
  changed();
}

// A website download, saved for real on this computer, shown in ~/Downloads.
// Small text files are copied in so the editor and terminal can read them.
export function addDownload(name, real, size, text) {
  const dir = normalize('~/Downloads');
  if (!isDir(dir)) mkdir(dir, { parents: true });
  const p = `${dir}/${freeName(dir, name)}`;
  const parent = walk(dir);
  parent.children[basename(p)] = text != null
    ? { type: 'file', content: text, mtime: now(), mode: '-rw-r--r--', owner: userName() }
    : { type: 'file', content: '', binary: true, real, size: size || 0, mtime: now(), mode: '-rw-r--r--', owner: userName() };
  parent.mtime = now();
  changed();
  return p;
}

export function mkdir(path, { cwd, parents = false } = {}) {
  const p = normalize(path, cwd);
  if (!writable(p)) throw new FsError('EACCES', p);
  if (parents) {
    let cur = '';
    for (const part of p.split('/').filter(Boolean)) {
      cur += '/' + part;
      const n = walk(cur);
      if (!n) mkdir(cur);
      else if (n.type !== 'dir') throw new FsError('ENOTDIR', cur);
    }
    return;
  }
  const dir = parentOf(p, true);
  const name = basename(p);
  if (dir.children[name]) throw new FsError('EEXIST', p);
  dir.children[name] = { type: 'dir', children: {}, mtime: now(), mode: 'drwxr-xr-x', owner: userName() };
  dir.mtime = now();
  changed();
}

export function remove(path, { cwd, recursive = false } = {}) {
  const p = normalize(path, cwd);
  if (!writable(p) || p === homeDir()) throw new FsError('EACCES', p);
  const dir = parentOf(p);
  const name = basename(p);
  const n = dir.children[name];
  if (!n) throw new FsError('ENOENT', p);
  if (n.type === 'dir' && Object.keys(n.children).length && !recursive) throw new FsError('ENOTEMPTY', p);
  delete dir.children[name];
  dir.mtime = now();
  unstar(p);
  changed();
}

const clone = n => JSON.parse(JSON.stringify(n));

export function copy(src, dst, { cwd, recursive = true } = {}) {
  const s = normalize(src, cwd);
  let d = normalize(dst, cwd);
  const n = walk(s);
  if (!n) throw new FsError('ENOENT', s);
  if (n.type === 'dir' && !recursive) throw new FsError('EISDIR', s);
  if (isDir(d)) d = join(d, basename(s));
  if (d === s || d.startsWith(s + '/')) throw new FsError('EINVAL', d);
  if (!writable(d)) throw new FsError('EACCES', d);
  const dir = parentOf(d, true);
  dir.children[basename(d)] = { ...clone(n), mtime: now(), owner: userName() };
  changed();
  return d;
}

export function move(src, dst, { cwd } = {}) {
  const s = normalize(src, cwd);
  let d = normalize(dst, cwd);
  if (!writable(s)) throw new FsError('EACCES', s);
  const n = walk(s, { follow: false });
  if (!n) throw new FsError('ENOENT', s);
  if (isDir(d)) d = join(d, basename(s));
  if (d === s) return d;
  if (d.startsWith(s + '/')) throw new FsError('EINVAL', d);
  const to = parentOf(d, true);
  const from = parentOf(s);
  to.children[basename(d)] = n;
  delete from.children[basename(s)];
  n.mtime = now();
  if (starred().includes(s)) { unstar(s); star(d); }
  changed();
  return d;
}

// A name that isn't taken yet: "Untitled Folder", "Untitled Folder 2", "notes (copy).txt"…
export function freeName(dir, name) {
  const taken = new Set(Object.keys(walk(dir)?.children || {}));
  if (!taken.has(name)) return name;
  const m = /^(.*?)(\.[^.]+)?$/.exec(name);
  for (let i = 2; ; i++) {
    const n = `${m[1]} ${i}${m[2] || ''}`;
    if (!taken.has(n)) return n;
  }
}

/* Trash, as the freedesktop spec lays it out */
const trashDir = () => `${homeDir()}/.local/share/Trash`;
export const trashFiles = () => `${trashDir()}/files`;

export function trash(path, cwd) {
  const p = normalize(path, cwd);
  if (!writable(p) || p === homeDir()) throw new FsError('EACCES', p);
  mkdir(`${trashDir()}/files`, { parents: true });
  mkdir(`${trashDir()}/info`, { parents: true });
  const name = freeName(trashFiles(), basename(p));
  move(p, `${trashFiles()}/${name}`);
  write(`${trashDir()}/info/${name}.trashinfo`, `[Trash Info]\nPath=${p}\nDeletionDate=${new Date().toISOString().slice(0, 19)}\n`);
  return name;
}

export function trashInfo(name) {
  try {
    const t = read(`${trashDir()}/info/${name}.trashinfo`);
    return { path: /Path=(.*)/.exec(t)?.[1], date: /DeletionDate=(.*)/.exec(t)?.[1] };
  } catch { return {}; }
}

export function restore(name) {
  const { path } = trashInfo(name);
  if (!path) throw new FsError('ENOENT', name);
  mkdir(dirname(path), { parents: true });
  const target = exists(path) ? join(dirname(path), freeName(dirname(path), basename(path))) : path;
  move(`${trashFiles()}/${name}`, target);
  try { remove(`${trashDir()}/info/${name}.trashinfo`); } catch { /* fine */ }
  return target;
}

export function emptyTrash() {
  for (const sub of ['files', 'info']) {
    const n = walk(`${trashDir()}/${sub}`);
    if (n?.type === 'dir') n.children = {};
  }
  changed();
}

/* Starred and recent, kept beside the disk */
const listKey = k => `vanta.fs.${k}`;
const getList = k => { try { return JSON.parse(localStorage.getItem(listKey(k))) || []; } catch { return []; } };
const setList = (k, v) => { localStorage.setItem(listKey(k), JSON.stringify(v)); version++; subs.forEach(f => f()); };
export const starred = () => getList('starred');
export const star = p => setList('starred', [...new Set([...starred(), p])]);
export const unstar = p => { if (starred().includes(p)) setList('starred', starred().filter(x => x !== p)); };
export const recent = () => getList('recent');
export function touchRecent(p) {
  const h = homeDir();
  if (!p.startsWith(h) || p.includes('/.')) return;
  const next = [p, ...recent().filter(x => x !== p)].slice(0, 30);
  localStorage.setItem(listKey('recent'), JSON.stringify(next));
}

export function chmod(path, mode, cwd) {
  const p = normalize(path, cwd);
  if (!writable(p)) throw new FsError('EPERM', p);
  const n = walk(p);
  if (!n) throw new FsError('ENOENT', p);
  n.mode = mode;
  changed();
}

export function resetDisk() {
  root = buildDisk(userName());
  localStorage.removeItem(listKey('starred'));
  localStorage.removeItem(listKey('recent'));
  changed();
}

export const usage = () => {
  let total = 0;
  const sum = n => { if (n.type === 'dir') Object.values(n.children).forEach(sum); else total += sizeOf(n); };
  boot();
  sum(root);
  return total;
};
