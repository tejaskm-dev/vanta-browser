// The browser's own chrome: tabs, the toolbar, the address bar, the main menu
// and the permission prompt. During setup most of it politely refuses.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Icon } from './Icon.jsx';
import { VMark } from './VMark.jsx';
import { Slab, Stamp } from './Bits.jsx';
import { useToast } from './Toast.jsx';
import { isMac, isTauri, mod, minimize, toggleMaximize, closeWindow } from '../lib/native.js';

const LOCKED = 'Finish setup first.';

function useOutside(ref, open, close) {
  useEffect(() => {
    if (!open) return;
    const down = e => { if (!ref.current?.contains(e.target)) close(); };
    const key = e => { if (e.key === 'Escape') close(); };
    document.addEventListener('pointerdown', down);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('pointerdown', down);
      document.removeEventListener('keydown', key);
    };
  }, [ref, open, close]);
}

function WindowControls() {
  return (
    <div className="winctl">
      <button aria-label="Minimize" onClick={minimize}><Icon name="minimize" size={14} /></button>
      <button aria-label="Maximize" onClick={toggleMaximize}><Icon name="maximize" size={12} /></button>
      <button aria-label="Close" className="winctl-x" onClick={closeWindow}><Icon name="x" size={14} /></button>
    </div>
  );
}

export function TabStrip({ title, his = false, audio = null, className = '' }) {
  const toast = useToast();
  const nativeLights = isTauri && isMac;
  return (
    <header className={`tabstrip ${nativeLights ? 'native-lights' : ''} ${className}`} data-tauri-drag-region>
      {!isTauri && <span className="lights" aria-hidden="true"><i /><i /><i /></span>}
      <div className="tabs" role="tablist" data-tauri-drag-region>
        <div className={`tab on ${his ? 'his' : ''}`} role="tab" aria-selected="true">
          <span className="tab-face">
            <VMark size={15} dim={his} />
            <span className="tab-title">{title}</span>
            {audio}
            <button className="tab-x" aria-label="Close tab" onClick={() => toast('This tab stays open.')}>
              <Icon name="x" size={12} />
            </button>
          </span>
        </div>
        <button className="newtab" aria-label="New tab" onClick={() => toast(LOCKED)}>
          <Icon name="plus" size={15} />
        </button>
      </div>
      {isTauri && !isMac && <WindowControls />}
    </header>
  );
}

function Key({ icon, label, onClick, disabled, active, filled, className = '' }) {
  return (
    <button type="button" className={`key ${active ? 'on' : ''} ${className}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <span className="key-face"><Icon name={icon} size={17} filled={filled} /></span>
    </button>
  );
}

const SUGGEST = [
  ['vanta://welcome', 'Welcome to VANTA'],
  ['vanta://settings', 'Settings'],
  ['vanta://history', 'History'],
];

function AddressBar({ url, prompt }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const toast = useToast();
  useOutside(ref, open, () => setOpen(false));
  const [scheme, path] = url.split('://');
  return (
    <div className={`omni ${open ? 'open' : ''}`} ref={ref}>
      <button type="button" className="omni-face" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(o => !o)}>
        <span className="omni-chip"><VMark size={17} paper /></span>
        <Icon name="lock" size={13} className="omni-lock" />
        <span className="omni-url"><span className="scheme">{scheme}://</span>{path}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul className="omni-list" role="listbox" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.14 }}>
            {SUGGEST.map(([u, t], i) => (
              <li key={u} role="option" aria-selected={i === 0}>
                <button type="button" className={i === 0 ? 'hl' : ''} onClick={() => { setOpen(false); if (i) toast(LOCKED); }}>
                  <Icon name={i === 0 ? 'globe' : i === 1 ? 'shield' : 'history'} size={15} />
                  <span className="u">{u}</span><span className="t">{t}</span>
                </button>
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      <AnimatePresence>{prompt}</AnimatePresence>
    </div>
  );
}

const MENU = [
  ['New tab', `${mod}T`], ['New window', `${mod}N`], null,
  ['History', `${mod}Y`], ['Downloads', isMac ? '⌥⌘L' : 'Ctrl+J'], ['Bookmarks', isMac ? '⌥⌘B' : 'Ctrl+Shift+O'], null,
  ['Settings', `${mod},`], null,
  [isMac ? 'Quit VANTA' : 'Exit', isMac ? '⌘Q' : 'Alt+F4'],
];

function Menu({ onPick }) {
  return (
    <motion.ul className="menu" role="menu" initial={{ opacity: 0, y: -8, rotate: 1 }} animate={{ opacity: 1, y: 0, rotate: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
      {MENU.map((m, i) => m ? (
        <li key={m[0]} role="none">
          <button type="button" role="menuitem" onClick={() => onPick(m[0])}><span>{m[0]}</span><kbd>{m[1]}</kbd></button>
        </li>
      ) : <li key={`d${i}`} className="sep" role="separator" />)}
    </motion.ul>
  );
}

export function Toolbar({ url, prompt, className = '' }) {
  const toast = useToast();
  const [menu, setMenu] = useState(false);
  const [star, setStar] = useState(false);
  const [spin, setSpin] = useState(0);
  const menuRef = useRef(null);
  useOutside(menuRef, menu, () => setMenu(false));
  return (
    <div className={`toolbar ${className}`}>
      <div className="nav">
        <Key icon="back" label="Back" disabled />
        <Key icon="forward" label="Forward" disabled />
        <span className="spin-wrap" key={spin} data-spun={spin > 0}>
          <Key icon="reload" label="Reload" onClick={() => setSpin(s => s + 1)} />
        </span>
      </div>
      <AddressBar url={url} prompt={prompt} />
      <div className="tools">
        <Key icon="star" label={star ? 'Remove bookmark' : 'Bookmark this page'} filled={star} active={star} onClick={() => setStar(s => !s)} />
        <Key icon="download" label="Downloads" onClick={() => toast('No downloads yet.')} />
        <Key icon="puzzle" label="Extensions" onClick={() => toast('Extensions unlock after setup.')} />
        <Key icon="user" label="Profile" onClick={() => toast(LOCKED)} />
        <div className="menu-wrap" ref={menuRef}>
          <Key icon="dots" label="Menu" active={menu} onClick={() => setMenu(m => !m)} />
          <AnimatePresence>
            {menu && <Menu onPick={name => { setMenu(false); toast(name.startsWith('Quit') || name === 'Exit' ? 'Not until setup is done.' : LOCKED); }} />}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

// The browser asks permission it does not intend to be refused.
export function PermissionPrompt({ host = 'vanta://welcome', onAllow }) {
  const [blocked, setBlocked] = useState(0);
  return (
    <motion.div className="perm" role="alertdialog" aria-labelledby="perm-t"
      initial={{ opacity: 0, y: -14, rotate: 0 }} animate={{ opacity: 1, y: 0, rotate: -1.2 }} exit={{ opacity: 0, y: -8 }}
      transition={{ type: 'spring', stiffness: 420, damping: 26 }}>
      <span className="perm-caret" aria-hidden="true" />
      <div className="perm-body">
        <VMark size={34} />
        <p id="perm-t"><b>{host}</b> wants to read your browsing history</p>
      </div>
      <div className="perm-actions">
        <Slab arrow={false} onClick={onAllow} autoFocus>Allow</Slab>
        <button type="button" key={blocked} className={`perm-block ${blocked ? 'shake' : ''}`} onClick={() => setBlocked(b => b + 1)}>
          <span className="strike">Block</span>
          {blocked > 0 && <Stamp tilt={-10}>Not available</Stamp>}
        </button>
      </div>
    </motion.div>
  );
}
