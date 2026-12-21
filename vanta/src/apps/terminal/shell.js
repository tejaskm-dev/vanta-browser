// A small bash: quoting, $VARS, ~, globs, pipes, redirects, && || ;, aliases,
// history, completion. Commands run on VANTA's disk and print ANSI text.
import * as fs from '../../os/fs.js';
import { userName, homeDir, HOST, realName } from '../../os/user.js';
import { openPath, appFor } from '../../os/open.js';
import { typeOf } from '../../icons/FileIcon.jsx';
import { B } from '../../browser/store.js';
import { resolve as resolveUrl } from '../../browser/urls.js';

const E = '\x1b[';
export const C = {
  bold: s => `${E}1m${s}${E}0m`, dim: s => `${E}2m${s}${E}0m`,
  red: s => `${E}31m${s}${E}0m`, green: s => `${E}32m${s}${E}0m`, yellow: s => `${E}33m${s}${E}0m`,
  blue: s => `${E}34m${s}${E}0m`, magenta: s => `${E}35m${s}${E}0m`, cyan: s => `${E}36m${s}${E}0m`,
  bred: s => `${E}1;31m${s}${E}0m`, bgreen: s => `${E}1;32m${s}${E}0m`, bblue: s => `${E}1;34m${s}${E}0m`,
  bcyan: s => `${E}1;36m${s}${E}0m`, bmagenta: s => `${E}1;35m${s}${E}0m`, byellow: s => `${E}1;33m${s}${E}0m`,
};
export const strip = s => s.replace(/\x1b\[[0-9;]*m/g, '');
const pad = (s, n, right = false) => { const l = strip(s).length; return l >= n ? s : right ? ' '.repeat(n - l) + s : s + ' '.repeat(n - l); };
const BOOT = Date.now() - (2 * 3600 + 13 * 60) * 1000;

/* Tokenizer → words with flags, and operators */
function tokenize(line, env) {
  const out = [];
  let i = 0, cur = null;
  const push = () => { if (cur) { out.push(cur); cur = null; } };
  const word = () => (cur ||= { t: 'w', v: '', glob: false, quoted: false });
  const expand = (s, j) => {
    if (s[j + 1] === '{') { const e = s.indexOf('}', j); const name = s.slice(j + 2, e); return [env[name] ?? '', e + 1]; }
    if (s[j + 1] === '?') return [String(env['?'] ?? 0), j + 2];
    const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(j + 1));
    if (!m) return ['$', j + 1];
    return [env[m[0]] ?? '', j + 1 + m[0].length];
  };
  while (i < line.length) {
    const ch = line[i];
    if (ch === '#' && !cur) break;
    if (/\s/.test(ch)) { push(); i++; continue; }
    if (ch === "'") { const e = line.indexOf("'", i + 1); const end = e < 0 ? line.length : e; word().v += line.slice(i + 1, end); cur.quoted = true; i = end + 1; continue; }
    if (ch === '"') {
      word(); cur.quoted = true; i++;
      while (i < line.length && line[i] !== '"') {
        if (line[i] === '\\' && '"\\$`'.includes(line[i + 1])) { cur.v += line[i + 1]; i += 2; continue; }
        if (line[i] === '$') { const [v, j] = expand(line, i); cur.v += v; i = j; continue; }
        cur.v += line[i++];
      }
      i++;
      continue;
    }
    if (ch === '\\') { word().v += line[i + 1] ?? ''; i += 2; continue; }
    if (ch === '$') { const [v, j] = expand(line, i); word().v += v; i = j; continue; }
    const two = line.slice(i, i + 2);
    if (['&&', '||', '>>', '2>'].includes(two) && !(two === '2>' && cur)) { push(); out.push({ t: 'op', v: two }); i += 2; continue; }
    if ('|;><&'.includes(ch)) { push(); out.push({ t: 'op', v: ch }); i++; continue; }
    if (ch === '~' && !cur && (line[i + 1] === undefined || line[i + 1] === '/' || /\s/.test(line[i + 1]))) { word().v += env.HOME; i++; continue; }
    if ('*?'.includes(ch)) word().glob = true;
    word().v += ch;
    i++;
  }
  push();
  return out;
}

function glob(pattern, cwd) {
  const abs = pattern.startsWith('/');
  const parts = pattern.split('/').filter(Boolean);
  let paths = [abs ? '/' : ''];
  for (const part of parts) {
    const next = [];
    if (!/[*?]/.test(part)) { paths.forEach(p => next.push(p ? (p === '/' ? `/${part}` : `${p}/${part}`) : part)); paths = next; continue; }
    const re = new RegExp('^' + part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$');
    for (const p of paths) {
      try {
        fs.list(p || '.', cwd).filter(x => re.test(x.name) && (part.startsWith('.') || !x.name.startsWith('.')))
          .forEach(x => next.push(p ? (p === '/' ? `/${x.name}` : `${p}/${x.name}`) : x.name));
      } catch { /* no match */ }
    }
    paths = next;
  }
  return paths.filter(p => fs.exists(p, cwd)).sort();
}

function parse(tokens, cwd) {
  // → [{ cmds: [{ argv, redirs }], op: ';' | '&&' | '||' }]
  const lists = [];
  let pipe = [], cmd = { argv: [], redirs: [] };
  const endCmd = () => { if (cmd.argv.length || cmd.redirs.length) pipe.push(cmd); cmd = { argv: [], redirs: [] }; };
  const endPipe = op => { endCmd(); if (pipe.length) lists.push({ cmds: pipe, op }); pipe = []; };
  for (let i = 0; i < tokens.length; i++) {
    const tk = tokens[i];
    if (tk.t === 'w') {
      if (tk.glob && !tk.quoted) { const g = glob(tk.v, cwd); if (g.length) cmd.argv.push(...g); else cmd.argv.push(tk.v); }
      else cmd.argv.push(tk.v);
      continue;
    }
    if (['>', '>>', '<', '2>'].includes(tk.v)) {
      const target = tokens[++i];
      if (!target || target.t !== 'w') throw new Error(`syntax error near unexpected token \`${target ? target.v : 'newline'}'`);
      cmd.redirs.push({ op: tk.v, path: target.v });
      continue;
    }
    if (tk.v === '|') { if (!cmd.argv.length) throw new Error("syntax error near unexpected token `|'"); endCmd(); continue; }
    if ([';', '&&', '||', '&'].includes(tk.v)) { endPipe(tk.v === '&' ? ';' : tk.v); continue; }
  }
  endPipe(';');
  return lists;
}

/* Helpers for commands */
function flags(args, known = '') {
  const f = {}, rest = [];
  let done = false;
  for (const a of args) {
    if (done || !a.startsWith('-') || a === '-') { rest.push(a); continue; }
    if (a === '--') { done = true; continue; }
    if (a.startsWith('--')) { f[a.slice(2)] = true; continue; }
    for (const ch of a.slice(1)) f[ch] = true;
  }
  return [f, rest];
}
const fsErr = (cmd, path, e) => `${cmd}: ${path}: ${e.message}`;
const lsDate = ms => {
  const d = new Date(ms);
  const old = Date.now() - ms > 182 * 864e5;
  return `${d.toLocaleString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2)} ${old ? ' ' + d.getFullYear() : d.toTimeString().slice(0, 5)}`;
};
const human = n => (n < 1024 ? `${n}` : n < 1048576 ? `${(n / 1024).toFixed(n < 10240 ? 1 : 0)}K` : n < 1073741824 ? `${(n / 1048576).toFixed(1)}M` : `${(n / 1073741824).toFixed(1)}G`);

function colorName(name, node, path) {
  if (!node) return name;
  if (node.type === 'link') return C.bcyan(name);
  if (node.type === 'dir') return path === '/tmp' ? `${E}30;42m${name}${E}0m` : C.bblue(name);
  if ((node.mode || '').includes('x')) return C.bgreen(name);
  const t = typeOf(name);
  if (t === 'archive' || t === 'package') return C.bred(name);
  if (t === 'image' || t === 'video') return C.bmagenta(name);
  if (t === 'audio') return C.cyan(name);
  return name;
}

function columns(names, width) {
  if (!names.length) return '';
  const w = Math.max(...names.map(n => strip(n).length)) + 2;
  const cols = Math.max(1, Math.floor(width / w));
  const rows = Math.ceil(names.length / cols);
  const lines = [];
  for (let r = 0; r < rows; r++) {
    let line = '';
    for (let c = 0; c < cols; c++) { const n = names[c * rows + r]; if (n !== undefined) line += c === cols - 1 || c * rows + r + rows >= names.length ? n : pad(n, w); }
    lines.push(line.replace(/\s+$/, ''));
  }
  return lines.join('\n') + '\n';
}

const MAN = {
  ls: 'LS(1)\n\nNAME\n       ls - list directory contents\n\nSYNOPSIS\n       ls [OPTION]... [FILE]...\n\nOPTIONS\n       -a     do not ignore entries starting with .\n       -l     use a long listing format\n       -h     print sizes in human readable format\n       -t     sort by time, newest first\n       -S     sort by file size, largest first\n       -r     reverse order while sorting\n       -1     list one file per line\n',
  cd: 'CD(1)\n\nNAME\n       cd - change the shell working directory\n\nSYNOPSIS\n       cd [dir]\n',
  sudo: 'SUDO(8)\n\nNAME\n       sudo - execute a command as another user\n\nDESCRIPTION\n       sudo allows a permitted user to execute a command as the superuser.\n       You are not a permitted user.\n',
  vanta: 'VANTA(1)\n\nNAME\n       vanta - the VANTA browser\n\nSYNOPSIS\n       vanta [URL]...\n\nDESCRIPTION\n       Opens each URL in a new tab. Installed for you by your organization.\n',
};

/* The commands */
const CMDS = {
  async help(a, x) {
    x.out(`GNU bash, version 5.2.21(1)-release (x86_64-pc-linux-gnu)\nThese shell commands are defined internally. Type \`help' to see this list.\n\n${Object.keys(CMDS).filter(k => !k.startsWith('_')).sort().join('  ')}\n`);
    return 0;
  },
  async pwd(a, x) { x.out(x.sh.cwd + '\n'); return 0; },
  async cd(a, x) {
    const target = a[0] === '-' ? x.sh.env.OLDPWD || x.sh.cwd : a[0] ?? x.sh.env.HOME;
    const p = fs.normalize(target, x.sh.cwd);
    try {
      const n = fs.stat(p);
      if (!n) { x.err(`bash: cd: ${target}: No such file or directory\n`); return 1; }
      if (n.type !== 'dir') { x.err(`bash: cd: ${target}: Not a directory\n`); return 1; }
      fs.list(p);
    } catch (e) { x.err(`bash: cd: ${target}: ${e.message}\n`); return 1; }
    x.sh.env.OLDPWD = x.sh.cwd;
    x.sh.cwd = p;
    x.sh.env.PWD = p;
    if (a[0] === '-') x.out(p + '\n');
    return 0;
  },
  async ls(args, x) {
    const [f, paths] = flags(args);
    const targets = paths.length ? paths : ['.'];
    let status = 0;
    const blocks = [];
    const files = [];
    for (const t of targets) {
      let n;
      try { n = fs.stat(t, x.sh.cwd); } catch (e) { x.err(`ls: cannot access '${t}': ${e.message}\n`); status = 2; continue; }
      if (!n) { x.err(`ls: cannot access '${t}': No such file or directory\n`); status = 2; continue; }
      if (n.type !== 'dir' || f.d) { files.push({ name: t, path: fs.normalize(t, x.sh.cwd), node: n }); continue; }
      let entries;
      try { entries = fs.list(t, x.sh.cwd); } catch (e) { x.err(`ls: cannot open directory '${t}': ${e.message}\n`); status = 2; continue; }
      if (!f.a && !f.A) entries = entries.filter(e => !e.name.startsWith('.'));
      if (f.a) {
        const p = fs.normalize(t, x.sh.cwd);
        entries = [{ name: '.', path: p, node: fs.stat(p) }, { name: '..', path: fs.dirname(p), node: fs.stat(fs.dirname(p)) }, ...entries];
      }
      blocks.push({ title: t, entries });
    }
    const order = list => {
      let l = [...list];
      if (f.t) l.sort((a, b) => (b.node?.mtime || 0) - (a.node?.mtime || 0));
      else if (f.S) l.sort((a, b) => fs.sizeOf(b.node) - fs.sizeOf(a.node));
      else l.sort((a, b) => a.name.replace(/^\./, '').localeCompare(b.name.replace(/^\./, ''), 'en', { sensitivity: 'base' }));
      if (f.r) l.reverse();
      return l;
    };
    const long = list => {
      const rows = list.map(e => {
        const n = e.node || {};
        const mode = n.type === 'link' ? 'lrwxrwxrwx' : n.mode || (n.type === 'dir' ? 'drwxr-xr-x' : '-rw-r--r--');
        const size = fs.sizeOf(n);
        return [mode, n.type === 'dir' ? String(2 + Object.values(n.children || {}).filter(c => c.type === 'dir').length) : '1', n.owner || 'root', n.owner || 'root', f.h ? human(size) : String(size), lsDate(n.mtime || 0), colorName(e.name, n, e.path) + (n.type === 'link' ? ` -> ${n.target}` : '') + (f.F && n.type === 'dir' ? '/' : '')];
      });
      const w = i => Math.max(...rows.map(r => r[i].length));
      return rows.map(r => `${r[0]} ${pad(r[1], w(1), true)} ${pad(r[2], w(2))} ${pad(r[3], w(3))} ${pad(r[4], w(4), true)} ${r[5]} ${r[6]}`).join('\n') + (rows.length ? '\n' : '');
    };
    const short = list => (f['1'] || x.piped ? list.map(e => (x.piped ? e.name : colorName(e.name, e.node, e.path))).join('\n') + (list.length ? '\n' : '') : columns(list.map(e => colorName(e.name, e.node, e.path) + (f.F && e.node?.type === 'dir' ? '/' : '')), x.cols));
    if (files.length) x.out(f.l ? long(order(files)) : short(order(files)));
    blocks.forEach((b, i) => {
      if (blocks.length + (files.length ? 1 : 0) > 1) x.out(`${i || files.length ? '\n' : ''}${b.title}:\n`);
      if (f.l) x.out(`total ${Math.ceil(b.entries.reduce((s, e) => s + fs.sizeOf(e.node), 0) / 1024)}\n`);
      x.out(f.l ? long(order(b.entries)) : short(order(b.entries)));
    });
    return status;
  },
  async cat(args, x) {
    const [f, paths] = flags(args);
    if (!paths.length) { x.out(x.stdin); return 0; }
    let st = 0;
    for (const p of paths) {
      try {
        const n = fs.stat(p, x.sh.cwd);
        if (n?.binary) { x.out(`\u0000ELF\u0002\u0001\u0001${'\uFFFD'.repeat(24)}\n`); continue; }
        let t = fs.read(p, x.sh.cwd);
        if (f.n) t = t.split('\n').map((l, i, all) => (i === all.length - 1 && !l ? '' : `${String(i + 1).padStart(6)}\t${l}`)).join('\n');
        x.out(t);
      } catch (e) { x.err(`cat: ${p}: ${e.message}\n`); st = 1; }
    }
    return st;
  },
  async echo(args, x) {
    const [f, rest] = args[0]?.startsWith('-') && /^-[neE]+$/.test(args[0]) ? flags(args.slice(0, 1)).concat() && [flags([args[0]])[0], args.slice(1)] : [{}, args];
    let s = rest.join(' ');
    if (f.e) s = s.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\e\[/g, E).replace(/\\033\[/g, E);
    x.out(s + (f.n ? '' : '\n'));
    return 0;
  },
  async printf(args, x) {
    let [fmt, ...rest] = args;
    let i = 0;
    const s = (fmt || '').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/%[sd]/g, () => rest[i++] ?? '');
    x.out(s);
    return 0;
  },
  async touch(args, x) {
    let st = 0;
    for (const p of flags(args)[1]) {
      try { if (fs.exists(p, x.sh.cwd)) { const c = fs.read(p, x.sh.cwd); fs.write(p, c, { cwd: x.sh.cwd }); } else fs.write(p, '', { cwd: x.sh.cwd }); }
      catch (e) { x.err(`touch: cannot touch '${p}': ${e.message}\n`); st = 1; }
    }
    return st;
  },
  async mkdir(args, x) {
    const [f, paths] = flags(args);
    if (!paths.length) { x.err('mkdir: missing operand\n'); return 1; }
    let st = 0;
    for (const p of paths) { try { fs.mkdir(p, { cwd: x.sh.cwd, parents: f.p }); } catch (e) { x.err(`mkdir: cannot create directory '${p}': ${e.message}\n`); st = 1; } }
    return st;
  },
  async rmdir(args, x) {
    let st = 0;
    for (const p of flags(args)[1]) {
      try { if (!fs.isDir(p, x.sh.cwd)) throw new fs.FsError('ENOTDIR'); fs.remove(p, { cwd: x.sh.cwd }); } catch (e) { x.err(`rmdir: failed to remove '${p}': ${e.message}\n`); st = 1; }
    }
    return st;
  },
  async rm(args, x) {
    const [f, paths] = flags(args);
    if (!paths.length) { x.err("rm: missing operand\nTry 'rm --help' for more information.\n"); return 1; }
    let st = 0;
    for (const p of paths) {
      const np = fs.normalize(p, x.sh.cwd);
      if (np === '/' ) { x.err("rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe\n"); st = 1; continue; }
      try {
        const n = fs.stat(p, x.sh.cwd);
        if (!n) { if (!f.f) { x.err(`rm: cannot remove '${p}': No such file or directory\n`); st = 1; } continue; }
        if (n.type === 'dir' && !(f.r || f.R || f.recursive)) { x.err(`rm: cannot remove '${p}': Is a directory\n`); st = 1; continue; }
        fs.remove(p, { cwd: x.sh.cwd, recursive: true });
      } catch (e) { x.err(`rm: cannot remove '${p}': ${e.message}\n`); st = 1; }
    }
    return st;
  },
  async mv(args, x) {
    const [, p] = flags(args);
    if (p.length < 2) { x.err(`mv: missing destination file operand after '${p[0] ?? ''}'\n`); return 1; }
    const dst = p.pop();
    let st = 0;
    for (const s of p) { try { fs.move(s, dst, { cwd: x.sh.cwd }); } catch (e) { x.err(`mv: cannot move '${s}' to '${dst}': ${e.message}\n`); st = 1; } }
    return st;
  },
  async cp(args, x) {
    const [f, p] = flags(args);
    if (p.length < 2) { x.err(`cp: missing destination file operand after '${p[0] ?? ''}'\n`); return 1; }
    const dst = p.pop();
    let st = 0;
    for (const s of p) {
      if (fs.isDir(s, x.sh.cwd) && !(f.r || f.R || f.a)) { x.err(`cp: -r not specified; omitting directory '${s}'\n`); st = 1; continue; }
      try { fs.copy(s, dst, { cwd: x.sh.cwd }); } catch (e) { x.err(`cp: cannot copy '${s}': ${e.message}\n`); st = 1; }
    }
    return st;
  },
  async head(args, x) { return headTail(args, x, true); },
  async tail(args, x) { return headTail(args, x, false); },
  async wc(args, x) {
    const [f, paths] = flags(args);
    const all = !f.l && !f.w && !f.c;
    const count = (t, name) => {
      const parts = [];
      if (all || f.l) parts.push((t.match(/\n/g) || []).length);
      if (all || f.w) parts.push(t.split(/\s+/).filter(Boolean).length);
      if (all || f.c) parts.push(t.length);
      return parts.map(n => String(n).padStart(paths.length > 1 || all ? 7 : 1)).join(' ') + (name ? ` ${name}` : '') + '\n';
    };
    if (!paths.length) { x.out(count(x.stdin)); return 0; }
    for (const p of paths) { try { x.out(count(fs.read(p, x.sh.cwd), p)); } catch (e) { x.err(`wc: ${p}: ${e.message}\n`); } }
    return 0;
  },
  async grep(args, x) {
    const [f, rest] = flags(args);
    const [pat, ...paths] = rest;
    if (pat === undefined) { x.err('Usage: grep [OPTION]... PATTERNS [FILE]...\n'); return 2; }
    let re;
    try { re = new RegExp(pat, f.i ? 'i' : ''); } catch { re = new RegExp(pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), f.i ? 'i' : ''); }
    let hit = false;
    const scan = (text, name) => {
      text.split('\n').forEach((line, i, arr) => {
        if (i === arr.length - 1 && !line) return;
        if (re.test(line) !== !!f.v) {
          hit = true;
          const shown = f.v || x.piped ? line : line.replace(new RegExp(re.source, re.flags + 'g'), m => C.bred(m));
          x.out(`${name ? C.magenta(name) + C.cyan(':') : ''}${f.n ? C.green(String(i + 1)) + C.cyan(':') : ''}${shown}\n`);
        }
      });
    };
    const files = [];
    const walk = p => {
      try {
        const n = fs.stat(p, x.sh.cwd);
        if (n?.type === 'dir') fs.list(p, x.sh.cwd).forEach(k => walk(k.path));
        else if (n && !n.binary) files.push(fs.normalize(p, x.sh.cwd));
      } catch { /* skip */ }
    };
    if (!paths.length) { if (f.r || f.R) walk('.'); else { scan(x.stdin); return hit ? 0 : 1; } }
    else if (f.r || f.R) paths.forEach(walk);
    else files.push(...paths);
    const many = files.length > 1 || f.r || f.R;
    for (const p of files) {
      try { scan(fs.read(p, x.sh.cwd), many ? (f.r ? fs.pretty(p).replace(/^~\//, '') : p) : null); }
      catch (e) { x.err(`grep: ${p}: ${e.message}\n`); }
    }
    return hit ? 0 : 1;
  },
  async sort(args, x) {
    const [f, paths] = flags(args);
    let t = paths.length ? paths.map(p => { try { return fs.read(p, x.sh.cwd); } catch { return ''; } }).join('') : x.stdin;
    let lines = t.split('\n'); if (lines[lines.length - 1] === '') lines.pop();
    lines.sort((a, b) => (f.n ? parseFloat(a) - parseFloat(b) : a.localeCompare(b)));
    if (f.r) lines.reverse();
    if (f.u) lines = [...new Set(lines)];
    x.out(lines.join('\n') + (lines.length ? '\n' : ''));
    return 0;
  },
  async uniq(args, x) {
    const [f] = flags(args);
    const lines = x.stdin.split('\n'); if (lines[lines.length - 1] === '') lines.pop();
    const out = [];
    for (const l of lines) { if (out.length && out[out.length - 1][0] === l) out[out.length - 1][1]++; else out.push([l, 1]); }
    x.out(out.map(([l, n]) => (f.c ? `${String(n).padStart(7)} ${l}` : l)).join('\n') + (out.length ? '\n' : ''));
    return 0;
  },
  async rev(args, x) {
    const t = args.length ? fs.read(args[0], x.sh.cwd) : x.stdin;
    x.out(t.split('\n').map(l => [...l].reverse().join('')).join('\n'));
    return 0;
  },
  async tr(args, x) {
    const [a = '', b = ''] = args;
    const ex = s => s.replace(/([a-z0-9])-([a-z0-9])/gi, (_, p, q) => { let r = ''; for (let c = p.charCodeAt(0); c <= q.charCodeAt(0); c++) r += String.fromCharCode(c); return r; });
    const A = ex(a), Bb = ex(b);
    x.out([...x.stdin].map(c => { const i = A.indexOf(c); return i < 0 ? c : Bb[Math.min(i, Bb.length - 1)] ?? ''; }).join(''));
    return 0;
  },
  async base64(args, x) {
    const [f, paths] = flags(args);
    let t = paths.length ? fs.read(paths[0], x.sh.cwd) : x.stdin;
    try {
      if (f.d || f.decode) x.out(decodeURIComponent(escape(atob(t.replace(/\s+/g, '')))));
      else x.out(btoa(unescape(encodeURIComponent(t))).replace(/(.{76})/g, '$1\n') + '\n');
    } catch { x.err('base64: invalid input\n'); return 1; }
    return 0;
  },
  async sha256sum(args, x) {
    const items = args.length ? args : ['-'];
    for (const p of items) {
      const t = p === '-' ? x.stdin : fs.read(p, x.sh.cwd);
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
      x.out(`${[...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')}  ${p}\n`);
    }
    return 0;
  },
  async xxd(args, x) {
    const t = args.length ? fs.read(args[0], x.sh.cwd) : x.stdin;
    const bytes = new TextEncoder().encode(t);
    for (let i = 0; i < bytes.length; i += 16) {
      const row = [...bytes.slice(i, i + 16)];
      const hex = row.map(b => b.toString(16).padStart(2, '0')).join('').replace(/(.{4})/g, '$1 ').padEnd(40);
      x.out(`${i.toString(16).padStart(8, '0')}: ${hex} ${row.map(b => (b > 31 && b < 127 ? String.fromCharCode(b) : '.')).join('')}\n`);
    }
    return 0;
  },
  async find(args, x) {
    const start = args[0] && !args[0].startsWith('-') ? args[0] : '.';
    const ni = args.indexOf('-name'), ti = args.indexOf('-type');
    const re = ni >= 0 ? new RegExp('^' + args[ni + 1].replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$') : null;
    const type = ti >= 0 ? args[ti + 1] : null;
    const visit = (p, shown) => {
      let n;
      try { n = fs.stat(p, x.sh.cwd); } catch (e) { x.err(`find: '${shown}': ${e.message}\n`); return; }
      if (!n) { x.err(`find: '${shown}': No such file or directory\n`); return; }
      const name = fs.basename(fs.normalize(p, x.sh.cwd));
      if ((!re || re.test(name)) && (!type || (type === 'd') === (n.type === 'dir'))) x.out(shown + '\n');
      if (n.type === 'dir') {
        try { fs.list(p, x.sh.cwd).forEach(k => visit(k.path, `${shown === '/' ? '' : shown}/${k.name}`)); }
        catch (e) { x.err(`find: '${shown}': ${e.message}\n`); }
      }
    };
    visit(start, start);
    return 0;
  },
  async tree(args, x) {
    const [f, rest] = flags(args);
    const start = rest[0] || '.';
    let dirs = 0, files = 0;
    const walk = (p, prefix) => {
      let kids;
      try { kids = fs.list(p, x.sh.cwd).filter(k => f.a || !k.name.startsWith('.')).sort((a, b) => a.name.localeCompare(b.name)); } catch { return; }
      kids.forEach((k, i) => {
        const last = i === kids.length - 1;
        x.out(`${prefix}${last ? '└── ' : '├── '}${colorName(k.name, k.node, k.path)}\n`);
        if (k.node.type === 'dir') { dirs++; if (!k.locked) walk(k.path, prefix + (last ? '    ' : '│   ')); } else files++;
      });
    };
    x.out(C.bblue(start) + '\n');
    walk(start, '');
    x.out(`\n${dirs} director${dirs === 1 ? 'y' : 'ies'}, ${files} file${files === 1 ? '' : 's'}\n`);
    return 0;
  },
  async file(args, x) {
    for (const p of args) {
      try {
        const n = fs.stat(p, x.sh.cwd);
        if (!n) { x.out(`${p}: cannot open \`${p}' (No such file or directory)\n`); continue; }
        const t = typeOf(p);
        const desc = n.type === 'dir' ? 'directory' : n.binary ? (t === 'package' ? 'xar archive compressed TOC: 4713, SHA-1 checksum' : t === 'pdf' ? 'PDF document, version 1.7' : 'ELF 64-bit LSB pie executable, x86-64, dynamically linked') : t === 'image' ? 'SVG Scalable Vector Graphics image' : t === 'json' ? 'JSON text data' : t === 'script' ? 'Bourne-Again shell script, ASCII text executable' : 'ASCII text';
        x.out(`${p}: ${desc}\n`);
      } catch (e) { x.out(`${p}: ${e.message}\n`); }
    }
    return 0;
  },
  async stat(args, x) {
    for (const p of args) {
      try {
        const n = fs.stat(p, x.sh.cwd);
        if (!n) { x.err(`stat: cannot statx '${p}': No such file or directory\n`); continue; }
        const d = new Date(n.mtime || 0).toISOString().replace('T', ' ').slice(0, 19);
        x.out(`  File: ${p}\n  Size: ${fs.sizeOf(n)}\tBlocks: ${Math.ceil(fs.sizeOf(n) / 512)}\tIO Block: 4096   ${n.type === 'dir' ? 'directory' : 'regular file'}\nAccess: (${n.mode || '-rw-r--r--'})  Uid: (${n.owner === 'root' ? '    0/    root' : ` 1000/${n.owner}`})\nModify: ${d}.000000000 +0530\n`);
      } catch (e) { x.err(`stat: cannot statx '${p}': ${e.message}\n`); }
    }
    return 0;
  },
  async du(args, x) {
    const [f, rest] = flags(args);
    const p = rest[0] || '.';
    const total = n => (n.type === 'dir' ? Object.values(n.children).reduce((s, c) => s + total(c), 4096) : fs.sizeOf(n));
    try { const n = fs.stat(p, x.sh.cwd); x.out(`${f.h ? human(total(n)) : Math.ceil(total(n) / 1024)}\t${p}\n`); } catch (e) { x.err(fsErr('du', p, e) + '\n'); return 1; }
    return 0;
  },
  async df(args, x) {
    const [f] = flags(args);
    const u = fs.usage() + 18.3e9, T = 256e9;
    const v = n => (f.h ? human(n) : String(Math.round(n / 1024)));
    x.out(`Filesystem      ${f.h ? 'Size  Used Avail' : '1K-blocks      Used Available'} Use% Mounted on\ntmpfs           ${f.h ? '1.6G  2.1M  1.6G' : '  1630340      2148   1628192'}   1% /run\n/dev/nvme0n1p2  ${pad(v(T), f.h ? 4 : 9, true)} ${pad(v(u), f.h ? 5 : 9, true)} ${pad(v(T - u), f.h ? 5 : 9, true)}  ${Math.round((u / T) * 100)}% /\ntmpfs           ${f.h ? '7.8G     0  7.8G' : '  8151712         0   8151712'}   0% /dev/shm\n`);
    return 0;
  },
  async free(args, x) {
    const [f] = flags(args);
    const r = f.h ? ['15Gi', '5.6Gi', '5.9Gi', '412Mi', '4.1Gi', '10Gi', '2.0Gi'] : ['16303428', '5869372', '6212880', '421604', '4221176', '10489212', '2097148'];
    x.out(`               total        used        free      shared  buff/cache   available\nMem:  ${[r[0], r[1], r[2], r[3], r[4], r[5]].map(v => pad(v, 12, true)).join('')}\nSwap: ${[r[6], '0', r[6]].map(v => pad(v, 12, true)).join('')}\n`);
    return 0;
  },
  async ps(args, x) {
    const u = userName();
    const rows = [
      ['root', 1, '0.0', '0.1', '/sbin/init splash'],
      ['root', 313, '0.0', '0.0', '/usr/lib/systemd/systemd-journald'],
      [u, 1001, '0.2', '0.3', '/usr/bin/gnome-shell'],
      ['guest-list', 1313, '0.4', '1.3', '/opt/vanta/vanta --watch --guest-list'],
      [u, 2048, '3.1', '4.0', '/opt/vanta/vanta'],
      [u, 4113, '0.0', '0.0', '-bash'],
      [u, 4127, '0.0', '0.0', 'ps aux'],
    ];
    if (args.join('').includes('a') || args.join('').includes('e')) {
      x.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\n');
      rows.forEach(r => x.out(`${pad(r[0], 10)} ${pad(String(r[1]), 6, true)}  ${r[2]}  ${r[3]} ${pad(String(r[1] * 113 % 900000), 6, true)} ${pad(String(r[1] * 7 % 90000), 5, true)} ${r[0] === 'guest-list' ? 'tty13   ' : r[1] > 4000 ? 'pts/0   ' : '?       '} Ss   03:13   0:0${r[1] % 7} ${r[4]}\n`));
    } else {
      x.out('    PID TTY          TIME CMD\n   4113 pts/0    00:00:00 bash\n   4127 pts/0    00:00:00 ps\n');
    }
    return 0;
  },
  async kill(args, x) {
    const pid = args.filter(a => !a.startsWith('-'))[0];
    if (!pid) { x.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]\n'); return 2; }
    if (pid === '1313' || pid === '1' || pid === '313') { x.err(`bash: kill: (${pid}) - Operation not permitted\n`); return 1; }
    if (pid === '2048') { x.err(`bash: kill: (${pid}) - Not yet.\n`); return 1; }
    x.err(`bash: kill: (${pid}) - No such process\n`);
    return 1;
  },
  async top(a, x) {
    x.out(`top - ${new Date().toTimeString().slice(0, 8)} up  2:13,  2 users,  load average: 0.13, 0.13, 0.13\nTasks: 213 total,   1 running, 212 sleeping,   0 stopped,   0 zombie\n%Cpu(s):  3.1 us,  1.3 sy,  0.0 ni, 95.6 id\nMiB Mem :  15921.3 total,   6067.3 free,   5731.8 used,   4122.2 buff/cache\n\n    PID USER      PR  NI    VIRT    RES  %CPU  %MEM     TIME+ COMMAND\n   2048 ${pad(userName(), 9)} 20   0 4.1g  640m   3.1   4.0   0:41.07 vanta\n   1313 guest-li+ 20   0 1.3g  212m   0.4   1.3   0:13.13 vanta\n   1001 ${pad(userName(), 9)} 20   0 4.9g  401m   0.2   2.5   1:02.44 gnome-shell\n`);
    return 0;
  },
  async whoami(a, x) { x.out(userName() + '\n'); return 0; },
  async id(a, x) { x.out(`uid=1000(${userName()}) gid=1000(${userName()}) groups=1000(${userName()}),1313(guests)\n`); return 0; },
  async groups(a, x) { x.out(`${userName()} guests\n`); return 0; },
  async who(a, x) {
    const d = new Date(Date.now() - 864e5); d.setHours(3, 13);
    x.out(`${pad(userName(), 9)} tty2         ${new Date(BOOT).toISOString().slice(0, 10)} ${new Date(BOOT).toTimeString().slice(0, 5)} (tty2)\nguest-list tty13        ${d.toISOString().slice(0, 10)} 03:13\n`);
    return 0;
  },
  async w(a, x) { x.out(` ${new Date().toTimeString().slice(0, 8)} up  2:13,  2 users,  load average: 0.13, 0.13, 0.13\nUSER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU WHAT\n${pad(userName(), 8)} tty2     tty2             ${new Date(BOOT).toTimeString().slice(0, 5)}    2:13m  0.41s  0.01s bash\nguest-li tty13    -                03:13   ?      0.13s  0.13s watching\n`); return 0; },
  async last(a, x) { x.out(`${pad(userName(), 8)} tty2         tty2             ${new Date(BOOT).toDateString().slice(0, 10)} ${new Date(BOOT).toTimeString().slice(0, 5)}   still logged in\nguest-li tty13                         ${new Date(Date.now() - 864e5).toDateString().slice(0, 10)} 03:13   still logged in\nreboot   system boot  6.8.0-vanta      ${new Date(BOOT).toDateString().slice(0, 10)} ${new Date(BOOT).toTimeString().slice(0, 5)}   still running\n\nwtmp begins ${new Date(Date.now() - 864e5).toDateString()} 03:13:00\n`); return 0; },
  async hostname(a, x) { x.out(`${HOST}\n`); return 0; },
  async uname(args, x) {
    const [f] = flags(args);
    x.out((f.a ? `Linux ${HOST} 6.8.0-vanta #13-VANTA SMP PREEMPT_DYNAMIC x86_64 x86_64 x86_64 GNU/Linux` : f.r ? '6.8.0-vanta' : f.n ? HOST : f.m ? 'x86_64' : 'Linux') + '\n');
    return 0;
  },
  async date(a, x) { x.out(new Date().toString().replace(/ GMT.*$/, ` ${new Date().getFullYear()}`).replace(/(\d{4}) (\d\d:\d\d:\d\d) \d{4}$/, '$2 IST $1') + '\n'); return 0; },
  async cal(a, x) {
    const d = new Date(); const y = d.getFullYear(), m = d.getMonth();
    const first = new Date(y, m, 1).getDay(), days = new Date(y, m + 1, 0).getDate();
    const title = d.toLocaleString('en-US', { month: 'long' }) + ' ' + y;
    let s = ' '.repeat(Math.floor((20 - title.length) / 2)) + title + '\nSu Mo Tu We Th Fr Sa\n' + '   '.repeat(first);
    for (let i = 1; i <= days; i++) {
      const cell = String(i).padStart(2);
      s += (i === d.getDate() ? `${E}7m${cell}${E}0m` : cell) + ((first + i) % 7 ? ' ' : '\n');
    }
    x.out(s.replace(/\s+$/, '') + '\n');
    return 0;
  },
  async uptime(a, x) { x.out(` ${new Date().toTimeString().slice(0, 8)} up  2:13,  2 users,  load average: 0.13, 0.13, 0.13\n`); return 0; },
  async history(args, x) {
    if (args[0] === '-c') { x.sh.history = []; x.sh.saveHistory(); return 0; }
    x.sh.history.forEach((h, i) => x.out(`${String(i + 1).padStart(5)}  ${h}\n`));
    return 0;
  },
  async clear(a, x) { x.clear(); return 0; },
  async reset(a, x) { x.clear(); return 0; },
  async exit(a, x) { x.exit(); return 0; },
  async logout(a, x) { x.exit(); return 0; },
  async which(args, x) {
    let st = 0;
    for (const c of args) { if (CMDS[c] && !['cd', 'exit', 'history', 'alias', 'export', 'help'].includes(c)) x.out(`/usr/bin/${c}\n`); else st = 1; }
    return st;
  },
  async type(args, x) {
    for (const c of args) {
      if (x.sh.aliases[c]) x.out(`${c} is aliased to \`${x.sh.aliases[c]}'\n`);
      else if (['cd', 'exit', 'history', 'alias', 'export', 'help', 'echo', 'pwd', 'type'].includes(c)) x.out(`${c} is a shell builtin\n`);
      else if (CMDS[c]) x.out(`${c} is /usr/bin/${c}\n`);
      else { x.err(`bash: type: ${c}: not found\n`); return 1; }
    }
    return 0;
  },
  async alias(args, x) {
    if (!args.length) { Object.entries(x.sh.aliases).forEach(([k, v]) => x.out(`alias ${k}='${v}'\n`)); return 0; }
    for (const a of args) { const i = a.indexOf('='); if (i > 0) x.sh.aliases[a.slice(0, i)] = a.slice(i + 1); else if (x.sh.aliases[a]) x.out(`alias ${a}='${x.sh.aliases[a]}'\n`); }
    return 0;
  },
  async unalias(args, x) { args.forEach(a => delete x.sh.aliases[a]); return 0; },
  async export(args, x) {
    if (!args.length) { Object.entries(x.sh.env).forEach(([k, v]) => x.out(`declare -x ${k}="${v}"\n`)); return 0; }
    args.forEach(a => { const i = a.indexOf('='); if (i > 0) x.sh.env[a.slice(0, i)] = a.slice(i + 1); });
    return 0;
  },
  async unset(args, x) { args.forEach(a => delete x.sh.env[a]); return 0; },
  async env(a, x) { Object.entries(x.sh.env).filter(([k]) => k !== '?').forEach(([k, v]) => x.out(`${k}=${v}\n`)); return 0; },
  async printenv(args, x) { if (args[0]) { if (x.sh.env[args[0]] == null) return 1; x.out(x.sh.env[args[0]] + '\n'); return 0; } return CMDS.env(args, x); },
  async sleep(args, x) { await x.wait(parseFloat(args[0] || '0') * 1000); return 0; },
  async true() { return 0; },
  async false() { return 1; },
  async seq(args, x) {
    const n = args.map(Number);
    const [a, step, b] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n;
    for (let i = a; step > 0 ? i <= b : i >= b; i += step) x.out(i + '\n');
    return 0;
  },
  async yes(args, x) { for (let i = 0; i < 200 && !x.signal.aborted; i++) { x.out((args.join(' ') || 'y') + '\n'); if (i % 20 === 19) await x.wait(16); } return 0; },
  async chmod(args, x) {
    const [mode, ...paths] = args;
    for (const p of paths) {
      try {
        const n = fs.stat(p, x.sh.cwd);
        const base = (n?.mode || '-rw-r--r--').split('');
        if (/^\+x$|^u\+x$|^a\+x$/.test(mode)) { base[3] = 'x'; if (mode !== 'u+x') { base[6] = 'x'; base[9] = 'x'; } }
        else if (/^-x$|^a-x$/.test(mode)) { base[3] = base[6] = base[9] = '-'; }
        else if (/^[0-7]{3}$/.test(mode)) { const bits = 'rwx'; [...mode].forEach((d, i) => { for (let b = 0; b < 3; b++) base[1 + i * 3 + b] = (Number(d) >> (2 - b)) & 1 ? bits[b] : '-'; }); }
        fs.chmod(p, base.join(''), x.sh.cwd);
      } catch (e) { x.err(`chmod: changing permissions of '${p}': ${e.message}\n`); return 1; }
    }
    return 0;
  },
  async chown(args, x) { x.err(`chown: changing ownership of '${args[1] ?? ''}': Operation not permitted\n`); return 1; },
  async ln(args, x) { x.err(`ln: failed to create symbolic link '${args[args.length - 1] ?? ''}': Operation not permitted\n`); return 1; },
  async man(args, x) {
    const p = args[0];
    if (!p) { x.err('What manual page do you want?\nFor example, try \'man man\'.\n'); return 1; }
    if (MAN[p]) { x.out(MAN[p]); return 0; }
    if (CMDS[p]) { x.out(`${p.toUpperCase()}(1)\n\nNAME\n       ${p}\n\n       This manual page is not installed on VANTA OS.\n`); return 0; }
    x.err(`No manual entry for ${p}\n`);
    return 16;
  },
  async sudo(args, x) {
    if (!args.length) { x.err('usage: sudo -h | -K | -k | -V\nusage: sudo [-u user] command\n'); return 1; }
    if (args[0] === '-l') { x.out(`Sorry, user ${userName()} may not run sudo on ${HOST}.\n`); return 1; }
    x.err(`${userName()} is not in the sudoers file.  This incident will be reported.\n`);
    return 1;
  },
  async su(args, x) { await x.wait(1600); x.err('su: Authentication failure\n'); return 1; },
  async passwd(a, x) { x.err(`passwd: Authentication token manipulation error\npasswd: password unchanged\n`); return 10; },
  async apt(args, x) {
    if (!args.length || args[0] === '--help') { x.out('apt 2.7.14 (amd64)\nUsage: apt [options] command\n\nMost used commands:\n  list - list packages based on package names\n  search - search in package descriptions\n  install - install packages\n  update - update list of available packages\n'); return 0; }
    if (['list', 'search', 'show'].includes(args[0])) { x.out('Listing... Done\nvanta/nocturne,now 1.0 amd64 [installed]\nbash/nocturne,now 5.2.21 amd64 [installed]\ncoreutils/nocturne,now 9.4 amd64 [installed]\n'); return 0; }
    x.err('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?\n');
    return 100;
  },
  async snap(a, x) { x.err('error: access denied (try with sudo)\n'); return 1; },
  async systemctl(args, x) {
    if (args[0] === 'status') x.out(`${C.bgreen('●')} ${HOST}\n    State: running\n    Units: 313 loaded\n     Jobs: 0 queued\n   Failed: 0 units\n    Since: ${new Date(BOOT).toString().slice(0, 24)}\n   CGroup: /\n           ├─user.slice\n           │ ├─user-1000.slice\n           │ └─user-1313.slice\n           │   └─vanta-watch.service\n           └─init.scope\n`);
    else x.err('Failed to connect to bus: Access denied\n');
    return 0;
  },
  async journalctl(a, x) { try { x.out(fs.read('/var/log/syslog')); } catch (e) { x.err(e.message + '\n'); } return 0; },
  async ip(args, x) { x.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN\n    inet 127.0.0.1/8 scope host lo\n2: wlp2s0: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc noqueue state UP\n    inet 10.13.0.${(userName().length * 13) % 250 + 2}/24 brd 10.13.0.255 scope global dynamic wlp2s0\n`); return 0; },
  async ifconfig(a, x) { return CMDS.ip(a, x); },
  async lsblk(a, x) { x.out('NAME        MAJ:MIN RM   SIZE RO TYPE MOUNTPOINTS\nnvme0n1     259:0    0 238.5G  0 disk\n├─nvme0n1p1 259:1    0     1G  0 part /boot/efi\n└─nvme0n1p2 259:2    0 237.4G  0 part /\n'); return 0; },
  async ping(args, x) {
    const host = args.filter(a => !a.startsWith('-'))[0];
    if (!host) { x.err('ping: usage error: Destination address required\n'); return 1; }
    if (host.endsWith('.invalid')) { x.err(`ping: ${host}: Name or service not known\n`); return 2; }
    x.out(`PING ${host} (142.250.${host.length}.${host.length * 7 % 255}) 56(84) bytes of data.\n`);
    let n = 0;
    for (; n < 4 && !x.signal.aborted; n++) { await x.wait(900); if (x.signal.aborted) break; x.out(`64 bytes from ${host}: icmp_seq=${n + 1} ttl=117 time=${(13 + Math.random() * 9).toFixed(1)} ms\n`); }
    x.out(`\n--- ${host} ping statistics ---\n${n} packets transmitted, ${n} received, 0% packet loss\n`);
    return 0;
  },
  async curl(args, x) {
    const url = args.filter(a => !a.startsWith('-'))[0];
    if (!url) { x.err("curl: try 'curl --help' for more information\n"); return 2; }
    if (url.includes('.invalid')) { x.err(`curl: (6) Could not resolve host: ${url.replace(/^https?:\/\//, '').split('/')[0]}\n`); return 6; }
    x.out(`<!doctype html>\n<html><head><title>${url}</title></head>\n<body>Open this in VANTA: vanta ${url}</body></html>\n`);
    return 0;
  },
  async wget(args, x) {
    const url = args.filter(a => !a.startsWith('-'))[0];
    if (!url) { x.err('wget: missing URL\n'); return 1; }
    const name = url.split('/').filter(Boolean).pop() || 'index.html';
    x.out(`--${new Date().toISOString().slice(0, 19).replace('T', ' ')}--  ${url}\nResolving ${url.replace(/^https?:\/\//, '').split('/')[0]}... `);
    await x.wait(700);
    if (url.includes('.invalid')) { x.out('failed: Name or service not known.\n'); return 4; }
    x.out(`connected.\nHTTP request sent, awaiting response... 200 OK\nSaving to: ‘${name}’\n\n${name}            100%[===================>]   1.13K  --.-KB/s    in 0s\n\n‘${name}’ saved [1157]\n`);
    try { fs.write(name, `<!-- downloaded from ${url} -->\n`, { cwd: x.sh.cwd }); } catch (e) { x.err(e.message + '\n'); }
    return 0;
  },
  async ssh(args, x) { await x.wait(400); x.err(`ssh: connect to host ${args.filter(a => !a.startsWith('-'))[0] || ''} port 22: Not yet.\n`); return 255; },
  async python3(args, x) { if (args[0] === '--version' || args[0] === '-V') { x.out('Python 3.12.3\n'); return 0; } x.err('Python 3.12.3 (main, Nov  6 2024) [GCC 13.2.0] on linux\nInteractive mode is not available in this terminal.\n'); return 1; },
  async node(args, x) { if (args[0] === '-v' || args[0] === '--version') { x.out('v20.11.1\n'); return 0; } x.err('Interactive mode is not available in this terminal.\n'); return 1; },
  async git(args, x) { if (args[0] === '--version') { x.out('git version 2.43.0\n'); return 0; } x.err('fatal: not a git repository (or any of the parent directories): .git\n'); return 128; },
  async nano(args, x) { return openEditor(args, x); },
  async vim(args, x) { return openEditor(args, x); },
  async vi(args, x) { return openEditor(args, x); },
  async gedit(args, x) { return openEditor(args, x); },
  async 'gnome-text-editor'(args, x) { return openEditor(args, x); },
  async less(args, x) { return CMDS.cat(args, x); },
  async more(args, x) { return CMDS.cat(args, x); },
  async 'xdg-open'(args, x) {
    const p = args[0];
    if (!p) { x.err('xdg-open: file or URL argument missing\n'); return 1; }
    if (/^[a-z]+:\/\//i.test(p)) { B.newTab(resolveUrl(p), { focusOmni: false }); return 0; }
    if (!fs.exists(p, x.sh.cwd)) { x.err(`xdg-open: file '${p}' does not exist\n`); return 2; }
    if (fs.isDir(p, x.sh.cwd)) { B.newTab(`vanta://files${fs.normalize(p, x.sh.cwd)}`, { focusOmni: false }); return 0; }
    const r = openPath(p, { cwd: x.sh.cwd });
    if (!r.ok) { x.err(`xdg-open: no application found for '${p}'\n`); return 3; }
    return 0;
  },
  async open(args, x) { return CMDS['xdg-open'](args, x); },
  async nautilus(args, x) { B.newTab(`vanta://files${fs.normalize(args[0] || '.', x.sh.cwd)}`, { focusOmni: false }); return 0; },
  async vanta(args, x) {
    if (args[0] === '--version') { x.out('VANTA 1.0.313 nocturne\n'); return 0; }
    (args.length ? args : ['vanta://newtab']).forEach(u => B.newTab(resolveUrl(u, 'google'), { focusOmni: false }));
    return 0;
  },
  async 'google-chrome'(args, x) { x.err('google-chrome: command not found. Did you mean: vanta\n'); return 127; },
  async firefox(args, x) { x.err('firefox: command not found. Did you mean: vanta\n'); return 127; },
  async lsb_release(args, x) { x.out('No LSB modules are available.\nDistributor ID:\tVANTA\nDescription:\tVANTA OS 24.04 LTS\nRelease:\t24.04\nCodename:\tnocturne\n'); return 0; },
  async neofetch(a, x) {
    const logo = [
      '                         ', '   ██████      ██████    ', '    ██████    ██████     ', '     ██████  ██████      ',
      '      ██████████████     ', '       ████████████      ', '        ██████████       ', '         ████████        ',
      '          ██████         ', '           ████          ', '            ██           ', '                         ',
    ];
    const u = `${userName()}@${HOST}`;
    const info = [
      C.bred(userName()) + '@' + C.bred(HOST), '-'.repeat(u.length),
      `${C.bred('OS')}: VANTA OS 24.04 LTS x86_64`, `${C.bred('Host')}: Invitation (by your organization)`, `${C.bred('Kernel')}: 6.8.0-vanta`,
      `${C.bred('Uptime')}: 2 hours, 13 mins`, `${C.bred('Shell')}: bash 5.2.21`, `${C.bred('DE')}: GNOME 46`, `${C.bred('Terminal')}: gnome-terminal`,
      `${C.bred('CPU')}: VANTA Virtual CPU (8) @ 3.13GHz`, `${C.bred('Memory')}: 5731MiB / 15921MiB`, '',
      [31, 32, 33, 34, 35, 36, 37].map(c => `${E}${c + 10}m   ${E}0m`).join(''),
    ];
    for (let i = 0; i < Math.max(logo.length, info.length); i++) x.out(`${C.bred(logo[i] || ' '.repeat(25))}  ${info[i] || ''}\n`);
    return 0;
  },
  async cowsay(args, x) { const s = args.join(' ') || 'moo'; x.out(` ${'_'.repeat(s.length + 2)}\n< ${s} >\n ${'-'.repeat(s.length + 2)}\n        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n                ||----w |\n                ||     ||\n`); return 0; },
  async shutdown(a, x) { x.err('Call to PowerOff failed: Access denied\n'); return 1; },
  async reboot(a, x) { x.err('Call to Reboot failed: Access denied\n'); return 1; },
  async crontab(args, x) { x.err(`no crontab for ${userName()}\n`); return 1; },
  async finger(args, x) { const who = args[0] || userName(); x.out(who === 'guest-list' ? 'Login: guest-list     \t\t\tName: Guest List\nDirectory: /home/guest-list         \tShell: /usr/sbin/nologin\nOn since yesterday 03:13 on tty13, idle forever\nNo mail.\nPlan:\nWaiting.\n' : `Login: ${who}\t\t\tName: ${realName()}\nDirectory: /home/${who}\tShell: /bin/bash\nNo mail.\nNo Plan.\n`); return 0; },
};

async function headTail(args, x, head) {
  let n = 10;
  const rest = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-n') n = parseInt(args[++i], 10);
    else if (/^-\d+$/.test(args[i])) n = parseInt(args[i].slice(1), 10);
    else if (/^-n\d+$/.test(args[i])) n = parseInt(args[i].slice(2), 10);
    else rest.push(args[i]);
  }
  const take = t => { const l = t.split('\n'); if (l[l.length - 1] === '') l.pop(); const r = head ? l.slice(0, n) : l.slice(-n); return r.join('\n') + (r.length ? '\n' : ''); };
  if (!rest.length) { x.out(take(x.stdin)); return 0; }
  let st = 0;
  rest.forEach((p, i) => {
    try { if (rest.length > 1) x.out(`${i ? '\n' : ''}==> ${p} <==\n`); x.out(take(fs.read(p, x.sh.cwd))); }
    catch (e) { x.err(`${head ? 'head' : 'tail'}: cannot open '${p}' for reading: ${e.message}\n`); st = 1; }
  });
  return st;
}

function openEditor(args, x) {
  const p = args.filter(a => !a.startsWith('-'))[0];
  const full = p ? fs.normalize(p, x.sh.cwd) : '';
  B.newTab(`vanta://editor${full}`, { focusOmni: false });
  return 0;
}

export const COMMAND_NAMES = Object.keys(CMDS);

export class Shell {
  constructor({ cwd } = {}) {
    const home = homeDir();
    this.cwd = cwd && fs.isDir(cwd) ? fs.normalize(cwd) : home;
    this.env = {
      HOME: home, USER: userName(), LOGNAME: userName(), SHELL: '/bin/bash', HOSTNAME: HOST, PWD: this.cwd,
      PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin', TERM: 'xterm-256color', LANG: 'en_IN.UTF-8',
      XDG_CURRENT_DESKTOP: 'ubuntu:GNOME', '?': 0,
    };
    this.aliases = { ll: 'ls -alF', la: 'ls -A', l: 'ls -CF', grep: 'grep' };
    try { this.history = fs.read(`${home}/.bash_history`).split('\n').filter(Boolean); } catch { this.history = []; }
  }

  saveHistory() { try { fs.write(`${homeDir()}/.bash_history`, this.history.slice(-1000).join('\n') + '\n'); } catch { /* read-only */ } }

  prompt() { return `${C.bgreen(`${userName()}@${HOST}`)}:${C.bblue(fs.pretty(this.cwd))}$ `; }
  title() { return `${userName()}@${HOST}: ${fs.pretty(this.cwd)}`; }

  async run(line, io) {
    const trimmed = line.trim();
    if (trimmed) {
      if (this.history[this.history.length - 1] !== trimmed) this.history.push(trimmed);
      this.saveHistory();
    }
    if (!trimmed) return 0;
    let expanded = trimmed.replace(/^!!/, this.history[this.history.length - 2] || '');
    let lists;
    try { lists = parse(tokenize(expanded, this.env), this.cwd); } catch (e) { io.err(`bash: ${e.message}\n`); this.env['?'] = 2; return 2; }
    let status = 0;
    for (const { cmds, op } of lists) {
      status = await this.pipeline(cmds, io);
      this.env['?'] = status;
      if (io.signal.aborted) break;
      if (op === '&&' && status !== 0) break;
      if (op === '||' && status === 0) break;
    }
    return status;
  }

  async pipeline(cmds, io) {
    let stdin = '';
    let status = 0;
    for (let i = 0; i < cmds.length; i++) {
      const c = cmds[i];
      let [name, ...args] = c.argv;
      if (name && this.aliases[name] && this.aliases[name] !== name) {
        const a = tokenize(this.aliases[name], this.env).filter(t => t.t === 'w').map(t => t.v);
        name = a[0]; args = [...a.slice(1), ...args];
      }
      if (name && /^[A-Za-z_][A-Za-z0-9_]*=/.test(name) && !args.length) { const k = name.indexOf('='); this.env[name.slice(0, k)] = name.slice(k + 1); continue; }
      const last = i === cmds.length - 1;
      const outR = c.redirs.filter(r => r.op === '>' || r.op === '>>').pop();
      const errR = c.redirs.find(r => r.op === '2>');
      const inR = c.redirs.find(r => r.op === '<');
      if (inR) { try { stdin = fs.read(inR.path, this.cwd); } catch (e) { io.err(`bash: ${inR.path}: ${e.message}\n`); return 1; } }
      let buf = '';
      const ctx = {
        sh: this, stdin, cols: io.cols, signal: io.signal, piped: !last || !!outR,
        out: s => { if (last && !outR) io.out(s); else buf += s; },
        err: s => { if (errR) { if (errR.path !== '/dev/null') { try { fs.write(errR.path, s, { cwd: this.cwd, append: true }); } catch { /* ignore */ } } } else io.err(s); },
        clear: io.clear, exit: io.exit,
        wait: ms => new Promise(r => { const h = setTimeout(r, ms); io.signal.addEventListener('abort', () => { clearTimeout(h); r(); }, { once: true }); }),
      };
      if (!name) { status = 0; }
      else if (CMDS[name]) {
        try { status = await CMDS[name](args, ctx); } catch (e) { ctx.err(`${name}: ${e.message}\n`); status = 1; }
      } else if (name.includes('/')) {
        const p = fs.normalize(name, this.cwd);
        const n = fs.exists(p) ? fs.stat(p) : null;
        if (!n) { ctx.err(`bash: ${name}: No such file or directory\n`); status = 127; }
        else if (n.type === 'dir') { ctx.err(`bash: ${name}: Is a directory\n`); status = 126; }
        else if (!(n.mode || '').includes('x')) { ctx.err(`bash: ${name}: Permission denied\n`); status = 126; }
        else if (p === '/opt/vanta/vanta') { status = await CMDS.vanta(args, ctx); }
        else { ctx.err(`bash: ${name}: cannot execute binary file: Exec format error\n`); status = 126; }
      } else {
        ctx.err(`${name}: command not found\n`);
        status = 127;
      }
      if (outR) {
        try { fs.write(outR.path, buf, { cwd: this.cwd, append: outR.op === '>>' }); } catch (e) { io.err(`bash: ${outR.path}: ${e.message}\n`); status = 1; }
        stdin = '';
      } else stdin = buf;
    }
    return status;
  }

  // Tab completion: commands in first position, paths elsewhere.
  complete(line) {
    const m = /(\S*)$/.exec(line);
    const word = m[1];
    const before = line.slice(0, line.length - word.length);
    const first = !before.trim() || /[|;&]\s*$/.test(before);
    if (first && !word.includes('/')) {
      const opts = [...new Set([...COMMAND_NAMES, ...Object.keys(this.aliases)])].filter(c => c.startsWith(word)).sort();
      return { word, options: opts.map(o => ({ text: o, full: o + ' ' })) };
    }
    const slash = word.lastIndexOf('/');
    const dirPart = slash >= 0 ? word.slice(0, slash + 1) : '';
    const base = slash >= 0 ? word.slice(slash + 1) : word;
    const dir = dirPart ? (dirPart.startsWith('~') ? this.env.HOME + dirPart.slice(1) : dirPart) : '.';
    let kids = [];
    try { kids = fs.list(dir, this.cwd); } catch { return { word, options: [] }; }
    const opts = kids.filter(k => k.name.startsWith(base) && (base.startsWith('.') || !k.name.startsWith('.')))
      .map(k => ({ text: k.name + (k.node.type === 'dir' ? '/' : ''), full: dirPart + k.name.replace(/ /g, '\\ ') + (k.node.type === 'dir' ? '/' : ' ') }))
      .sort((a, b) => a.text.localeCompare(b.text));
    return { word, options: opts };
  }
}

export { appFor };
