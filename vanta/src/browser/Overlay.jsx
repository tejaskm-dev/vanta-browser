// The overlay page: a transparent copy of VANTA that the native side keeps
// above the websites (see overlay_* in lib.rs). It only draws menus. The
// window that owns it sends a menu, and gets back the item picked, or "closed".
import { useCallback, useEffect, useRef, useState } from 'react';
import { listen, emitTo } from '@tauri-apps/api/event';
import { getCurrentWebview } from '@tauri-apps/api/webview';
import { MenuLayer } from './Menu.jsx';

const owner = getCurrentWebview().label.replace(/--overlay$/, '');
const reply = payload => emitTo(owner, 'ov:reply', { win: owner, ...payload });

export function Overlay() {
  const [menu, setMenu] = useState(null);
  const open = useRef(null);
  open.current = menu;

  useEffect(() => {
    document.documentElement.classList.add('ov');
    const p = listen('ov:cmd', e => {
      const m = e.payload;
      if (m.win !== owner) return;
      if (m.mode) document.documentElement.dataset.mode = m.mode;
      if (m.type === 'menu') setMenu({ ...m, key: m.id });
      else if (m.type === 'update') setMenu(cur => (cur && cur.id === m.id ? { ...cur, items: m.items } : cur));
      else if (m.type === 'close') setMenu(null);
    });
    reply({ type: 'ready' });
    return () => { p.then(un => un()); };
  }, []);

  const close = useCallback(() => {
    if (open.current) reply({ type: 'closed', id: open.current.id });
    open.current = null;
    setMenu(null);
  }, []);

  if (!menu) return null;
  return (
    <MenuLayer key={menu.key} overlay menu={{
      at: menu.at, items: menu.items, label: menu.label,
      // The item travels back by its place in the menu; zoom buttons have none.
      onPick: item => reply({ type: 'pick', id: menu.id, path: item.p ?? null, item: { id: item.id, cmd: item.cmd, keep: !!item.keep } }),
    }} onClose={close} />
  );
}
