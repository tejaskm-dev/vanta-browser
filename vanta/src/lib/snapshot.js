import { FACES } from './fonts.js';

// A picture of a live element, for effects that need its pixels (the takeover's
// tube runs on the GPU). The element is copied into an SVG foreignObject with
// the page's styles, fonts and images inlined, then drawn into a canvas.
// Nothing on screen changes: callers may edit the copy first (`edit`).

const data = new Map();
function toDataURL(url) {
  if (!data.has(url)) {
    data.set(url, fetch(url)
      .then(r => (r.ok ? r.blob() : Promise.reject(new Error(`${r.status} ${url}`))))
      .then(b => new Promise((resolve, reject) => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result);
        fr.onerror = () => reject(fr.error);
        fr.readAsDataURL(b);
      })));
  }
  return data.get(url);
}

// WebKit loads images inside an SVG picture in the background and doesn't
// repaint the picture when they arrive, so the first picture with a large one
// misses it. Decoding it as an ordinary image first puts it in the cache the
// picture reads from.
const ready = new Map();
function decoded(url) {
  if (!ready.has(url)) {
    const i = new Image();
    i.src = url;
    ready.set(url, i.decode().then(() => url, () => url));
  }
  return ready.get(url);
}

const URL_RE = /url\((['"]?)([^'")]+)\1\)/g;
async function inlineUrls(text, base) {
  const found = new Set();
  for (const m of text.matchAll(URL_RE)) if (!/^(data:|#)/.test(m[2])) found.add(m[2]);
  const map = new Map();
  await Promise.all([...found].map(async u => {
    try { map.set(u, await toDataURL(new URL(u, base).href)); } catch { /* leave it: it just won't draw */ }
  }));
  return text.replace(URL_RE, (all, q, u) => (map.has(u) ? `url("${map.get(u)}")` : all));
}

// unicode-range → [[from, to], ...]
function ranges(s) {
  return s.split(',').map(p => p.trim().replace(/^U\+/i, '')).filter(Boolean).map(p => {
    if (p.includes('?')) return [parseInt(p.replace(/\?/g, '0'), 16), parseInt(p.replace(/\?/g, 'F'), 16)];
    const [a, b] = p.split('-');
    return [parseInt(a, 16), parseInt(b ?? a, 16)];
  });
}

// The page's own selectors for <html> and <body> point at stand-ins in the copy.
const PAGE = /(^|[\s,>+~(])(html|body)(?=$|[\s.#[:,>+~)])/g;
const pageSel = s => s.replace(PAGE, (all, pre, tag) => `${pre}.snap-${tag}`);

function ruleText(rule, used) {
  if (rule instanceof CSSFontFaceRule) {
    const ur = rule.style.getPropertyValue('unicode-range');
    if (ur && !ranges(ur).some(([a, b]) => used.some(c => c >= a && c <= b))) return '';
    return rule.cssText;
  }
  if (rule instanceof CSSStyleRule) {
    const inner = rule.cssRules?.length ? [...rule.cssRules].map(r => ruleText(r, used)).join('') : '';
    const body = rule.style.cssText;
    return `${pageSel(rule.selectorText)}{${body}${inner}}`;
  }
  if (rule.cssRules) {
    const head = rule.cssText.slice(0, rule.cssText.indexOf('{'));
    return `${head}{${[...rule.cssRules].map(r => ruleText(r, used)).join('')}}`;
  }
  return rule.cssText;
}

async function pageCSS(used) {
  const parts = await Promise.all([...document.styleSheets].map(async sheet => {
    let rules;
    try { rules = sheet.cssRules; } catch { return ''; }
    const text = [...rules].map(r => ruleText(r, used)).join('\n');
    return inlineUrls(text, sheet.href || document.baseURI);
  }));
  // The fonts are added by script (lib/fonts.js), so they're declared here.
  const faces = await Promise.all(FACES.map(async ([family, url, d]) => {
    const src = await toDataURL(new URL(url, document.baseURI).href).catch(() => url);
    const desc = Object.entries(d).map(([k, v]) => `font-${k}:${v};`).join('');
    return `@font-face{font-family:"${family}";src:url("${src}") format("woff2");${desc}}`;
  }));
  parts.unshift(faces.join('\n'));
  // A still: the copy shows each element as it stands, with nothing moving.
  return `${parts.join('\n')}\n*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}`;
}

function codepoints(node) {
  const set = new Set();
  for (const ch of node.textContent || '') set.add(ch.codePointAt(0));
  for (let c = 32; c < 127; c++) set.add(c);
  return [...set];
}

async function inlineImages(root) {
  const imgs = [...root.querySelectorAll('img')];
  await Promise.all(imgs.map(async img => {
    img.removeAttribute('srcset');
    img.removeAttribute('loading');
    // WebKit decodes large images in the background unless told not to, and
    // a picture doesn't wait for that: it would come out without them.
    img.setAttribute('decoding', 'sync');
    const src = img.getAttribute('src');
    if (!src || src.startsWith('data:')) return;
    try { img.setAttribute('src', await decoded(await toDataURL(new URL(src, document.baseURI).href))); } catch { /* drawn empty */ }
  }));
  for (const el of root.querySelectorAll('[style*="url("]')) {
    el.setAttribute('style', await inlineUrls(el.getAttribute('style'), document.baseURI));
  }
}

let cssCache = null;

// Prepare the styles ahead of time (fetching fonts and images takes a moment).
export function warmSnapshot(node) {
  cssCache ??= pageCSS(codepoints(node || document.body));
  return cssCache;
}

// Running animations and transitions (CSS, and motion's) are written into the
// copy as fixed values, so it shows each element exactly as it stands now.
function freeze(node, copy) {
  const twin = new Map();
  const a = document.createTreeWalker(node, NodeFilter.SHOW_ELEMENT);
  const b = document.createTreeWalker(copy, NodeFilter.SHOW_ELEMENT);
  for (let x = a.currentNode, y = b.currentNode; x && y; x = a.nextNode(), y = b.nextNode()) twin.set(x, y);
  const pseudo = [];
  let n = 0;
  for (const anim of document.getAnimations?.() ?? []) {
    const fx = anim.effect;
    const el = fx?.target;
    const to = el && twin.get(el);
    if (!to) continue;
    const props = new Set();
    for (const k of fx.getKeyframes()) for (const p of Object.keys(k)) if (!['offset', 'easing', 'composite', 'computedOffset'].includes(p)) props.add(p);
    if (anim.transitionProperty) props.add(anim.transitionProperty);
    const cs = getComputedStyle(el, fx.pseudoElement || null);
    const decl = [...props].map(p => p.replace(/[A-Z]/g, m => `-${m.toLowerCase()}`)).map(p => `${p}:${cs.getPropertyValue(p)} !important`).join(';');
    if (fx.pseudoElement) {
      const id = to.getAttribute('data-snap') || String(++n);
      to.setAttribute('data-snap', id);
      pseudo.push(`[data-snap="${id}"]${fx.pseudoElement}{${decl}}`);
    } else {
      to.setAttribute('style', `${to.getAttribute('style') || ''};${decl}`);
    }
  }
  return pseudo.join('\n');
}

export async function snapshot(node, { scale = window.devicePixelRatio || 1, edit } = {}) {
  const r = node.getBoundingClientRect();
  const w = Math.round(r.width), h = Math.round(r.height);
  const css = await warmSnapshot(node);
  const copy = node.cloneNode(true);
  const frozen = freeze(node, copy);
  copy.style.transform = 'none';
  copy.style.filter = 'none';
  copy.style.opacity = '1';
  edit?.(copy);
  await inlineImages(copy);

  const html = document.documentElement;
  const htmlAttrs = [...html.attributes].filter(a => a.name !== 'class' && a.name !== 'style').map(a => `${a.name}="${a.value.replace(/"/g, '&quot;')}"`).join(' ');
  const xml = new XMLSerializer().serializeToString(copy);
  // The picture is laid out at the window's own size (so vw units and media
  // queries match the screen), then drawn into the canvas at full resolution.
  const W = Math.round(w * scale), H = Math.round(h * scale);
  const doc = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">`
    + `<foreignObject x="0" y="0" width="${w}" height="${h}">`
    + `<div xmlns="http://www.w3.org/1999/xhtml" class="snap-html ${html.className}" ${htmlAttrs} style="width:${w}px;height:${h}px;${html.getAttribute('style') || ''}">`
    + `<style>${css.replace(/<\/style/gi, '<\\/style')}\n${frozen}</style>`
    + `<div class="snap-body ${document.body.className}" style="width:${w}px;height:${h}px;position:relative;overflow:hidden">${xml}</div>`
    + '</div></foreignObject></svg>';

  const img = new Image();
  img.decoding = 'sync';
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(doc)}`;
  await img.decode();
  // Images inside the picture load on its first paint: a throwaway draw lets
  // them arrive, so they are there when it is drawn for real.
  const t = document.createElement('canvas');
  t.width = t.height = 8;
  t.getContext('2d').drawImage(img, 0, 0, 8, 8);
  await new Promise(r => setTimeout(r, 60));
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}
