// Menus. VANTA draws its own everywhere: over its pages in this document, and
// over websites in the overlay page that sits above their native webviews. The
// system menu is only the last resort, if the overlay cannot be made.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Menu as NMenu, MenuItem, Submenu, PredefinedMenuItem, CheckMenuItem } from '@tauri-apps/api/menu';
import { LogicalPosition } from '@tauri-apps/api/dpi';
import { Icon } from '../components/Icon.jsx';
import { isTauri } from '../lib/native.js';
import { B } from './store.js';

const usable = i => !i.sep && !i.header && !i.disabled && !i.zoom;

function place(el, at) {
  const r = el.getBoundingClientRect();
  const W = window.innerWidth, H = window.innerHeight;
  // The overlay over websites is shrunk to a point while no menu is open.
  // Placing against that would pin the menu to the corner: wait for the
  // resize that grows it back (MenuList listens for it).
  if (W < 200 || H < 200) return false;
  const first = el.style.visibility !== 'visible';
  let x = at.x, y = at.y;
  if (at.alignRight) x = at.x - r.width;
  if (x + r.width > W - 6) x = Math.max(6, (at.flipX ?? W) - r.width);
  if (x < 6) x = 6;
  if (y + r.height > H - 6) y = Math.max(6, (at.flipY ?? H - 6) - r.height);
  el.style.left = `${Math.round(x)}px`;
  el.style.top = `${Math.round(y)}px`;
  // Grow out of the point it was opened from (see motion.css).
  const ox = Math.min(r.width, Math.max(0, at.x - x)), oy = Math.min(r.height, Math.max(0, at.y - y));
  el.style.transformOrigin = `${Math.round(ox)}px ${Math.round(oy)}px`;
  el.style.visibility = 'visible';
  // Start the entrance once it is really in place.
  if (first) { el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; }
  return true;
}

export function MenuList({ items, at, onPick, onClose, level = 0, label = 'Menu' }) {
  const ref = useRef(null);
  const [hot, setHot] = useState(-1);
  const [sub, setSub] = useState(null); // { index, at }
  const timer = useRef(0);

  useLayoutEffect(() => {
    if (ref.current) place(ref.current, at);
    const again = () => ref.current && place(ref.current, at);
    window.addEventListener('resize', again);
    return () => window.removeEventListener('resize', again);
  }, [at, items]);
  useEffect(() => { if (level === 0) ref.current?.focus({ preventScroll: true }); }, [level]);

  const openSub = (i, el) => {
    const r = el.getBoundingClientRect();
    setSub({ index: i, at: { x: r.right + 2, y: r.top - 6, flipX: r.left - 2, flipY: r.bottom + 6 } });
  };
  const choose = (item, el) => {
    if (item.submenu) return openSub(items.indexOf(item), el);
    onPick(item);
  };
  const onKey = e => {
    if (sub && e.target === ref.current && ['ArrowLeft'].includes(e.key)) { setSub(null); return; }
    const list = items.map((it, i) => [it, i]).filter(([it]) => usable(it));
    const pos = list.findIndex(([, i]) => i === hot);
    if (e.key === 'ArrowDown') { e.preventDefault(); setHot(list[(pos + 1) % list.length]?.[1] ?? -1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHot(list[(pos - 1 + list.length) % list.length]?.[1] ?? -1); }
    else if (e.key === 'ArrowRight' && items[hot]?.submenu) { e.preventDefault(); openSub(hot, ref.current.children[hot]); }
    else if (e.key === 'ArrowLeft' && level > 0) { e.preventDefault(); e.stopPropagation(); onClose(false); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (items[hot]) choose(items[hot], ref.current.children[hot]); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(true); }
  };

  return (
    <>
      <div className={`vmenu ${level ? 'vmenu-sub' : ''}`} role="menu" aria-label={label} ref={ref} tabIndex={-1} onKeyDown={onKey}
        style={{ visibility: 'hidden' }} onContextMenu={e => e.preventDefault()}>
        {items.map((it, i) => {
          if (it.sep) return <div key={`s${i}`} className="vmenu-sep" role="separator" />;
          if (it.header && it.icon) {
            return (
              <button key={it.id} type="button" className="vmenu-profile" onClick={() => onPick(it)}>
                <span className="vmenu-avatar">{(it.label || '?')[0].toUpperCase()}</span>
                <span><b>{it.label}</b><small>{it.sub}</small></span>
              </button>
            );
          }
          if (it.header) return <div key={it.id} className="vmenu-head">{it.label}</div>;
          if (it.zoom) {
            return (
              <div key="zoom" className="vmenu-zoom" role="group" aria-label="Zoom">
                <Icon name="search" size={15} /><span className="vmenu-l">Zoom</span>
                <button type="button" aria-label="Zoom out" onClick={() => onPick({ id: 'zoom-out', keep: true })}>−</button>
                <output>{Math.round(it.value * 100)}%</output>
                <button type="button" aria-label="Zoom in" onClick={() => onPick({ id: 'zoom-in', keep: true })}>+</button>
                <button type="button" className="vmenu-fs" aria-label="Full screen" onClick={() => onPick({ id: 'fullscreen', cmd: 'fullscreen' })}><Icon name="maximize" size={13} /></button>
              </div>
            );
          }
          const on = hot === i || sub?.index === i;
          return (
            <button key={it.id + i} type="button" role={it.checked !== undefined ? 'menuitemcheckbox' : 'menuitem'}
              aria-checked={it.checked} aria-haspopup={it.submenu ? 'menu' : undefined} aria-expanded={it.submenu ? sub?.index === i : undefined}
              disabled={it.disabled} className={`vmenu-item ${on ? 'hot' : ''}`}
              onMouseEnter={e => {
                setHot(i);
                clearTimeout(timer.current);
                const el = e.currentTarget;
                timer.current = setTimeout(() => (it.submenu ? openSub(i, el) : setSub(null)), it.submenu ? 120 : 220);
              }}
              onClick={e => choose(it, e.currentTarget)}>
              <span className="vmenu-i">{it.checked ? <Icon name="check" size={15} /> : it.icon ? <Icon name={it.icon} size={15} /> : null}</span>
              <span className="vmenu-l">{it.label}</span>
              {it.shortcut && <kbd>{it.shortcut}</kbd>}
              {it.submenu && <Icon name="chevron" size={13} className="vmenu-more" />}
            </button>
          );
        })}
      </div>
      {sub && items[sub.index]?.submenu && (
        <MenuList items={items[sub.index].submenu} at={sub.at} level={level + 1} onPick={onPick}
          onClose={all => (all ? onClose(true) : (setSub(null), ref.current?.focus()))} label={items[sub.index].label} />
      )}
    </>
  );
}

// Context menus and the ⋮ menu share one layer. In the overlay (a separate
// transparent page above websites) the layer is resized as it opens, and the
// pick has to reach the browser before the close does.
export function MenuLayer({ menu, onClose, overlay = false }) {
  const box = useRef(null);
  useEffect(() => {
    if (!menu) return;
    const since = performance.now();
    const down = e => { if (!box.current?.contains(e.target)) onClose(); };
    const blur = () => { if (!overlay || performance.now() - since > 300) onClose(); };
    window.addEventListener('pointerdown', down, true);
    window.addEventListener('blur', blur);
    if (!overlay) window.addEventListener('resize', blur);
    return () => {
      window.removeEventListener('pointerdown', down, true);
      window.removeEventListener('blur', blur);
      window.removeEventListener('resize', blur);
    };
  }, [menu, onClose, overlay]);
  // Over websites the overlay hides itself as soon as the menu closes, so only
  // menus drawn in this window fade out.
  const pickIt = !menu ? null : overlay
    ? item => { menu.onPick(item); if (!item.keep) onClose(); }
    : item => { if (!item.keep) onClose(); menu.onPick(item); };
  return (
    <AnimatePresence>
      {menu && (
        <motion.div key="menu" className="vmenu-layer" ref={box}
          exit={overlay ? undefined : { opacity: 0, transition: { duration: 0.1 } }}>
          <MenuList items={menu.items} at={menu.at} label={menu.label} onClose={() => onClose()} onPick={pickIt} />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// The same items as a system menu, for when a website is showing.
let seq = 0;
export async function nativeMenu(items, onPick, at) {
  if (!isTauri) return false;
  const build = list => Promise.all(list.map(async it => {
    const id = `pop:${++seq}`;
    if (it.sep) return PredefinedMenuItem.new({ item: 'Separator' });
    if (it.zoom) {
      return Submenu.new({ text: `Zoom (${Math.round(it.value * 100)}%)`, items: await build([
        { id: 'zoom-in', label: 'Zoom In' }, { id: 'zoom-out', label: 'Zoom Out' }, { id: 'zoom-reset', label: 'Actual Size' },
      ]) });
    }
    if (it.submenu) return Submenu.new({ text: it.label, items: await build(it.submenu) });
    if (it.checked !== undefined) return CheckMenuItem.new({ id, text: it.label, checked: !!it.checked, enabled: !it.disabled, action: () => onPick(it) });
    return MenuItem.new({ id, text: it.label, enabled: !it.disabled && !it.header, action: () => onPick(it) });
  }));
  try {
    const m = await NMenu.new({ items: await build(items.filter(i => !(i.header && i.icon))) });
    await m.popup(at ? new LogicalPosition(at.x, at.y) : undefined);
    return true;
  } catch (e) {
    console.warn('[vanta] native menu', e);
    return false;
  }
}

export const closeMenus = () => B.closeBubble();
