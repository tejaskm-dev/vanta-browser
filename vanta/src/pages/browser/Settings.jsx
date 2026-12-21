// vanta://settings — laid out the way every major browser lays out settings:
// a section list on the left, cards of rows on the right, one search box.
import { useEffect, useMemo, useState } from 'react';
import { checkForUpdate, offerUpdate } from '../../browser/Updater.jsx';
import { startOver } from '../../lib/firstrun.js';
import { sound } from '@intro/sound.js';
import { useMuted } from '../../components/SoundToggle.jsx';
import { Spot } from '../../components/Spot.jsx';
import { Icon } from '../../components/Icon.jsx';
import { VMark } from '../../components/VMark.jsx';
import { B, useB, DEFAULTS, INCOGNITO } from '../../browser/store.js';
import { SEARCH } from '../../browser/urls.js';
import { savedPasswords } from '../../browser/seed.js';
import { userName, realName } from '../../os/user.js';
import { isMac } from '../../lib/native.js';
import { Avatar } from '../../components/Avatar.jsx';
import { AVATARS, WALLPAPERS, avatarFor } from '../../lib/art.js';

export const VERSION = '1.0.313.13';

const MANAGED = 'Managed by your organization';

/* Row kinds */
function Toggle({ k, label, sub, managed, invert }) {
  const v = useB(s => s.settings[k]);
  const on = invert ? !v : !!v;
  return (
    <div className={`row ${managed ? 'managed' : ''}`}>
      <div className="row-t"><span>{label}</span>{sub && <small>{sub}</small>}</div>
      {managed && <span className="row-lock" title={MANAGED}><Icon name="lock" size={15} /></span>}
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`} disabled={managed}
        onClick={() => B.setting(k, invert ? on : !on)}><span /></button>
    </div>
  );
}

function SoundRow({ label, sub }) {
  const on = !useMuted();
  return (
    <div className="row">
      <div className="row-t"><span>{label}</span>{sub && <small>{sub}</small>}</div>
      <button type="button" role="switch" aria-checked={on} aria-label={label} className={`switch ${on ? 'on' : ''}`}
        onClick={() => sound.setMuted(on)}><span /></button>
    </div>
  );
}

function Select({ k, label, sub, options, managed }) {
  const v = useB(s => s.settings[k]);
  return (
    <div className={`row ${managed ? 'managed' : ''}`}>
      <div className="row-t"><span>{label}</span>{sub && <small>{sub}</small>}</div>
      <label className="sel">
        <select value={v} disabled={managed} aria-label={label} onChange={e => B.setting(k, e.target.value)}>
          {options.map(([val, l]) => <option key={val} value={val}>{l}</option>)}
        </select>
        <Icon name="chevdown" size={13} />
      </label>
    </div>
  );
}

function Radio({ k, options, label }) {
  const v = useB(s => s.settings[k]);
  return (
    <div className="radios" role="radiogroup" aria-label={label}>
      {options.map(([val, l, sub]) => (
        <label key={val} className="row radio-row">
          <input type="radio" name={k} checked={v === val} onChange={() => B.setting(k, val)} />
          <span className="radio-dot" aria-hidden="true" />
          <div className="row-t"><span>{l}</span>{sub && <small>{sub}</small>}</div>
        </label>
      ))}
    </div>
  );
}

function Link({ label, sub, to, onClick, external, icon }) {
  return (
    <button type="button" className="row row-link" onClick={onClick || (() => B.navigate(undefined, to, { raw: true }))}>
      {icon && <span className="row-ic"><Icon name={icon} size={18} /></span>}
      <div className="row-t"><span>{label}</span>{sub && <small>{sub}</small>}</div>
      <Icon name={external ? 'external' : 'chevron'} size={15} />
    </button>
  );
}

function Action({ label, sub, button, onClick, disabled }) {
  return (
    <div className="row">
      <div className="row-t"><span>{label}</span>{sub && <small>{sub}</small>}</div>
      <button type="button" className="btn-o" disabled={disabled} onClick={onClick}>{button}</button>
    </div>
  );
}

const go = path => () => B.navigate(undefined, `vanta://settings/${path}`, { raw: true });

/* Sections. `rows` are searchable; `render` draws anything custom. */
const SECTIONS = [
  {
    id: 'people', path: '', title: 'You and VANTA', icon: 'user',
    render: () => <People />,
    words: 'profile name sync account customize avatar import bookmarks settings',
  },
  {
    id: 'autofill', path: 'autofill', title: 'Autofill and passwords', icon: 'key',
    rows: [
      { kind: 'link', label: 'Password Manager', icon: 'key', to: 'vanta://settings/passwords' },
      { kind: 'link', label: 'Payment methods', icon: 'card', to: 'vanta://settings/payments' },
      { kind: 'link', label: 'Addresses and more', icon: 'pin', to: 'vanta://settings/addresses' },
    ],
  },
  {
    id: 'privacy', path: 'privacy', title: 'Privacy and security', icon: 'shield',
    rows: [
      { kind: 'link', label: 'Delete browsing data', sub: 'Delete history, cookies, cache, and more', icon: 'trash', onClick: () => B.dialog('clear-data') },
      { kind: 'link', label: 'Privacy Guide', sub: 'Review key privacy and security controls', icon: 'check', onClick: () => B.toast('Privacy Guide is turned off by your organization') },
      { kind: 'link', label: 'Third-party cookies', sub: 'Third-party cookies are blocked in Incognito mode', icon: 'cookie', to: 'vanta://settings/cookies' },
      { kind: 'link', label: 'Ad privacy', sub: 'Customize the info used by sites to show you ads', icon: 'eye', to: 'vanta://settings/adPrivacy' },
      { kind: 'link', label: 'Security', sub: 'Safe Browsing (protection from dangerous sites) and other security settings', icon: 'lock', to: 'vanta://settings/security' },
      { kind: 'link', label: 'Site settings', sub: 'Controls what information sites can use and show (location, camera, pop-ups, and more)', icon: 'sliders', to: 'vanta://settings/content' },
    ],
  },
  {
    id: 'performance', path: 'performance', title: 'Performance', icon: 'gauge',
    rows: [
      { kind: 'head', label: 'General' },
      { kind: 'toggle', k: 'tabAlerts', label: 'Performance issue alerts', sub: 'Get notified to deactivate tabs that use too much CPU or memory' },
      { kind: 'head', label: 'Memory' },
      { kind: 'toggle', k: 'memorySaver', label: 'Memory Saver', sub: 'VANTA frees up memory from inactive tabs. Active tabs, and tabs playing audio or video, are not affected.' },
      { kind: 'select', k: 'memorySaverMode', label: 'Memory Saver mode', options: [['moderate', 'Moderate'], ['balanced', 'Balanced (recommended)'], ['maximum', 'Maximum']] },
      { kind: 'head', label: 'Power' },
      { kind: 'toggle', k: 'energySaver', label: 'Energy Saver', sub: 'Limits background activity and visual effects, such as smooth scrolling and video frame rates' },
      { kind: 'head', label: 'Speed' },
      { kind: 'select', k: 'preload', label: 'Preload pages', sub: 'Pages you may visit are loaded ahead of time', options: [['none', 'No preloading'], ['standard', 'Standard preloading'], ['extended', 'Extended preloading']] },
    ],
  },
  {
    id: 'appearance', path: 'appearance', title: 'Appearance', icon: 'palette',
    rows: [
      { kind: 'select', k: 'theme', label: 'Theme', options: [['vanta', 'VANTA (red)'], ['ink', 'Ink'], ['paper', 'Paper']] },
      { kind: 'select', k: 'mode', label: 'Mode', options: [['dark', 'Dark'], ['light', 'Light'], ['device', 'Device']] },
      { kind: 'wallpaper', k: 'wallpaper', label: 'New Tab page background' },
      { kind: 'toggle', k: 'showHome', label: 'Show home button', sub: 'New Tab page' },
      { kind: 'toggle', k: 'bookmarksBar', label: 'Show bookmarks bar' },
      { kind: 'toggle', k: 'tabPreviews', label: 'Show tab preview images', sub: 'Tab hover cards show a preview image' },
      { kind: 'select', k: 'sidePanel', label: 'Side panel', options: [['right', 'Show on right'], ['left', 'Show on left']] },
      { kind: 'select', k: 'fontSize', label: 'Font size', options: [['very-small', 'Very small'], ['small', 'Small'], ['medium', 'Medium (Recommended)'], ['large', 'Large'], ['very-large', 'Very large']] },
      { kind: 'select', k: 'pageZoom', label: 'Page zoom', options: [75, 80, 90, 100, 110, 125, 150, 175, 200].map(z => [z, `${z}%`]) },
    ],
  },
  {
    id: 'search', path: 'search', title: 'Search engine', icon: 'search',
    rows: [
      { kind: 'select', k: 'searchEngine', label: 'Search engine used in the address bar', options: Object.entries(SEARCH).map(([k, e]) => [k, e.name]) },
      { kind: 'link', label: 'Manage search engines and site search', to: 'vanta://settings/searchEngines' },
    ],
  },
  {
    id: 'defaultBrowser', path: 'defaultBrowser', title: 'Default browser', icon: 'browser',
    render: () => (
      <div className="card"><div className="row"><div className="row-t"><span>Default browser</span><small>VANTA is your default browser</small></div><span className="row-lock" title={MANAGED}><Icon name="lock" size={15} /></span></div></div>
    ),
    words: 'default browser make default',
  },
  {
    id: 'onStartup', path: 'onStartup', title: 'On startup', icon: 'power',
    rows: [
      { kind: 'radio', k: 'startup', label: 'On startup', options: [['newtab', 'Open the New Tab page'], ['continue', 'Continue where you left off'], ['pages', 'Open a specific page or set of pages']] },
    ],
  },
  {
    id: 'languages', path: 'languages', title: 'Languages', icon: 'lang',
    rows: [
      { kind: 'static', label: 'Preferred languages', sub: 'English (United States), English' },
      { kind: 'toggle', k: 'translate', label: 'Use VANTA Translate', sub: 'Offer to translate pages in other languages' },
      { kind: 'toggle', k: 'spellcheck', label: 'Check for spelling errors when you type text on web pages' },
    ],
  },
  {
    id: 'downloads', path: 'downloads', title: 'Downloads', icon: 'download',
    rows: [
      { kind: 'action', label: 'Location', sub: `/home/${userName()}/Downloads`, button: 'Change', onClick: () => B.toast('The download location is set by your organization') },
      { kind: 'toggle', k: 'downloadsAsk', label: 'Ask where to save each file before downloading' },
      { kind: 'toggle', k: 'downloadBubble', label: 'Show downloads when they’re done' },
    ],
  },
  {
    id: 'accessibility', path: 'accessibility', title: 'Accessibility', icon: 'access',
    rows: [
      { kind: 'sound', label: 'Play sound in the welcome', sub: 'Music, voice and effects while VANTA sets up. Every line is also shown on screen.' },
      { kind: 'toggle', k: 'liveCaption', label: 'Live Caption', sub: 'Automatically creates captions for English audio and video' },
      { kind: 'toggle', k: 'focusHighlight', label: 'Show a quick highlight on the focused object' },
      { kind: 'toggle', k: 'caretBrowsing', label: 'Navigate pages with a text cursor', sub: `To turn caret browsing on or off, use the shortcut ${isMac ? 'F7' : 'F7'}` },
      { kind: 'toggle', k: 'imageDescriptions', label: 'Get image descriptions from VANTA', managed: true },
    ],
  },
  {
    id: 'system', path: 'system', title: 'System', icon: 'monitor',
    rows: [
      { kind: 'toggle', k: 'backgroundApps', label: 'Continue running background apps when VANTA is closed', managed: true },
      { kind: 'toggle', k: 'hwAccel', label: 'Use graphics acceleration when available' },
      { kind: 'link', label: 'Open your computer’s proxy settings', external: true, onClick: () => B.toast('Proxy settings are managed by your organization') },
    ],
  },
  {
    id: 'reset', path: 'reset', title: 'Reset settings', icon: 'reset',
    rows: [
      { kind: 'link', label: 'Restore settings to their original defaults', onClick: () => B.dialog('confirm', { title: 'Reset settings?', body: 'This will reset your startup page, new tab page, search engine, and pinned tabs. It will also turn off all extensions your organization did not install, and clear temporary data like cookies. Your bookmarks, history and saved passwords will not be cleared.', ok: 'Reset settings', onOk: () => { B.resetSettings(); B.toast('Settings reset'); } }) },
      { kind: 'link', label: 'Start over and set up VANTA again', onClick: () => B.dialog('confirm', { title: 'Start over?', body: 'This deletes everything VANTA keeps on this computer: your name, invitation, history, bookmarks, downloads list, settings and files. Other VANTA windows will close. VANTA then opens at the invitation code, as on first launch. This can’t be undone.', ok: 'Start over', onOk: startOver }) },
    ],
  },
];

const SUBPAGES = {
  passwords: { title: 'Password Manager', back: 'autofill', render: () => <Passwords /> },
  payments: { title: 'Payment methods', back: 'autofill', render: () => <Empty text="No saved payment methods" note="Payment methods are turned off by your organization." /> },
  addresses: { title: 'Addresses and more', back: 'autofill', render: () => <Empty text="No saved addresses" /> },
  cookies: { title: 'Third-party cookies', back: 'privacy', render: () => <Cookies /> },
  adPrivacy: { title: 'Ad privacy', back: 'privacy', render: () => <Rows rows={[{ kind: 'toggle', k: 'adTopics', label: 'Ad topics' }, { kind: 'toggle', k: 'siteAds', label: 'Site-suggested ads' }, { kind: 'toggle', k: 'adMeasurement', label: 'Ad measurement' }]} /> },
  security: { title: 'Security', back: 'privacy', render: () => <Security /> },
  content: { title: 'Site settings', back: 'privacy', render: () => <SiteSettings /> },
  searchEngines: { title: 'Manage search engines and site search', back: 'search', render: () => <Engines /> },
  help: { title: 'About VANTA', render: () => <About /> },
};

function Rows({ rows, q }) {
  return (
    <div className="card">
      {rows.map((r, i) => {
        const key = r.k || r.label || i;
        if (r.kind === 'toggle') return <Toggle key={key} {...r} />;
        if (r.kind === 'sound') return <SoundRow key={key} {...r} />;
        if (r.kind === 'select') return <Select key={key} {...r} />;
        if (r.kind === 'wallpaper') return <div key={key} className="row col"><div className="row-t"><span>{r.label}</span></div><WallpaperPicker /></div>;
        if (r.kind === 'radio') return <Radio key={key} {...r} />;
        if (r.kind === 'link') return <Link key={key} {...r} />;
        if (r.kind === 'action') return <Action key={key} {...r} />;
        if (r.kind === 'head') return q ? null : <h3 key={key} className="card-h">{r.label}</h3>;
        return <div key={key} className="row"><div className="row-t"><span>{r.label}</span>{r.sub && <small>{r.sub}</small>}</div></div>;
      })}
    </div>
  );
}

function People() {
  const name = realName();
  return (
    <>
      <div className="card people">
        <div className="people-top">
          <Avatar name={name} className="xl" />
          <div><b>{name}</b><small>{INCOGNITO ? 'Incognito' : 'Signed in to VANTA on this device'}</small></div>
        </div>
        <div className="row"><div className="row-t"><span>Sync and VANTA services</span><small>Sync is turned off by your organization</small></div><span className="row-lock"><Icon name="lock" size={15} /></span></div>
        <Link label="Customize your VANTA profile" icon="user" onClick={() => B.bubble('profile', '.key-user')} />
        <Link label="Import bookmarks and settings" icon="import" onClick={() => B.toast('Already imported. Everything came across.')} />
      </div>
      {!INCOGNITO && <AvatarPicker name={name} />}
    </>
  );
}

function AvatarPicker({ name }) {
  const setting = useB(s => s.settings.avatar);
  const cur = avatarFor(setting, name)?.id || 'letter';
  const choose = id => B.setting('avatar', id);
  return (
    <div className="card">
      <h3 className="card-h">Pick an avatar</h3>
      <div className="pick-grid" role="radiogroup" aria-label="Avatar">
        {AVATARS.map(a => (
          <button key={a.id} type="button" role="radio" aria-checked={cur === a.id} aria-label={a.label} title={a.label}
            className={`pick-av ${cur === a.id ? 'on' : ''}`} onClick={() => choose(a.id)}><img src={a.src} alt="" draggable={false} /></button>
        ))}
        <button type="button" role="radio" aria-checked={cur === 'letter'} aria-label="Initial" title="Initial"
          className={`pick-av ${cur === 'letter' ? 'on' : ''}`} onClick={() => choose('letter')}><span className="avatar">{name[0]?.toUpperCase()}</span></button>
      </div>
    </div>
  );
}

export function WallpaperPicker({ compact = false }) {
  const cur = useB(s => s.settings.wallpaper);
  return (
    <div className={`pick-walls ${compact ? 'compact' : ''}`} role="radiogroup" aria-label="New Tab page background">
      {WALLPAPERS.map(w => (
        <button key={w.id} type="button" role="radio" aria-checked={cur === w.id} className={`pick-wall ${cur === w.id ? 'on' : ''}`} onClick={() => B.setting('wallpaper', w.id)}>
          <span className="pick-wall-img">{w.thumb ? <img src={w.thumb} alt="" draggable={false} /> : null}</span>
          <span>{w.label}</span>
        </button>
      ))}
    </div>
  );
}

function Passwords() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const list = savedPasswords(userName()).filter(p => p.host.includes(q.toLowerCase()));
  return (
    <>
      <div className="card">
        <div className="row"><div className="row-t"><span>Offer to save passwords</span></div><span className="row-lock"><Icon name="lock" size={15} /></span>
          <button type="button" role="switch" aria-checked="true" aria-label="Offer to save passwords" className="switch on" disabled><span /></button></div>
        <div className="row"><div className="row-t"><span>Sign in automatically</span></div>
          <button type="button" role="switch" aria-checked="true" aria-label="Sign in automatically" className="switch on" disabled><span /></button></div>
      </div>
      <div className="card">
        <div className="card-bar"><h3>Saved passwords ({list.length})</h3><label className="mini-search"><Icon name="search" size={14} /><input value={q} onChange={e => setQ(e.target.value)} placeholder="Search passwords" aria-label="Search passwords" /></label></div>
        {list.map(p => (
          <div key={p.host} className="row pw-row">
            <img src={`https://${p.host}/favicon.ico`} alt="" width="16" height="16" onError={e => { e.currentTarget.style.visibility = 'hidden'; }} />
            <span className="pw-host">{p.host}</span>
            <span className="pw-user">{p.user}</span>
            <span className="pw-dots">{open === p.host ? 'Locked by your organization' : '••••••••••'}</span>
            <button type="button" className="icon-btn" aria-label={`Show password for ${p.host}`} onClick={() => setOpen(o => (o === p.host ? null : p.host))}><Icon name={open === p.host ? 'eyeoff' : 'eye'} size={16} /></button>
          </div>
        ))}
        {!list.length && <p className="muted pad">No saved passwords match “{q}”.</p>}
      </div>
    </>
  );
}

function Empty({ text, note }) {
  return <div className="card"><p className="pad muted">{text}</p>{note && <p className="pad muted small">{note}</p>}</div>;
}

function Cookies() {
  return (
    <>
      <p className="lede">Sites can use cookies to improve your browsing experience, for example, to keep you signed in or to remember items in your shopping cart.</p>
      <Rows rows={[{ kind: 'radio', k: 'cookies', label: 'Third-party cookies', options: [['allow', 'Allow third-party cookies'], ['block-incognito', 'Block third-party cookies in Incognito'], ['block', 'Block third-party cookies']] }, { kind: 'toggle', k: 'doNotTrack', label: 'Send a “Do Not Track” request with your browsing traffic' }]} />
    </>
  );
}

function Security() {
  return (
    <>
      <Rows rows={[{ kind: 'radio', k: 'safeBrowsing', label: 'Safe Browsing', options: [
        ['enhanced', 'Enhanced protection', 'Faster, proactive protection against dangerous websites, downloads, and extensions'],
        ['standard', 'Standard protection', 'Standard protection against websites, downloads, and extensions that are known to be dangerous'],
        ['none', 'No protection (not recommended)', 'Does not protect you against dangerous websites, downloads, and extensions'],
      ] }]} />
      <Rows rows={[
        { kind: 'head', label: 'Advanced' },
        { kind: 'toggle', k: 'httpsFirst', label: 'Always use secure connections', sub: 'Upgrade navigations to HTTPS and warn you before loading sites that don’t support it' },
        { kind: 'toggle', k: 'secureDns', label: 'Use secure DNS', sub: 'Determines how to connect to websites over a secure connection' },
        { kind: 'link', label: 'Manage certificates', external: true, onClick: () => B.toast('Certificates are managed by your organization') },
      ]} />
    </>
  );
}

const PERMS = [
  ['location', 'Location', 'pin'], ['camera', 'Camera', 'camera'], ['microphone', 'Microphone', 'mic'], ['motion', 'Motion sensors', 'gauge'],
  ['notifications', 'Notifications', 'bell'], ['javascript', 'JavaScript', 'code'], ['images', 'Images', 'image'], ['popups', 'Pop-ups and redirects', 'external'],
  ['ads', 'Intrusive ads', 'ban'], ['sync', 'Background sync', 'reload'], ['downloads', 'Automatic downloads', 'download'], ['handlers', 'Protocol handlers', 'link'],
  ['midi', 'MIDI devices', 'music'], ['usb', 'USB devices', 'device'], ['serial', 'Serial ports', 'server'], ['clipboard', 'Clipboard', 'paste'],
  ['payments', 'Payment handlers', 'card'], ['sound', 'Sound', 'speaker'], ['insecure', 'Insecure content', 'lock'], ['windowMgmt', 'Window management', 'window'], ['fonts', 'Fonts', 'doc'],
];
const PERM_WORD = { ask: 'Sites can ask', allow: 'Allowed', block: 'Not allowed' };

function SiteSettings() {
  const perms = useB(s => s.settings.sitePerms);
  return (
    <>
      <div className="card">
        <Link label="View permissions and data stored across sites" icon="db" onClick={() => B.toast('No site data stored yet. Nothing is kept long.')} />
      </div>
      <div className="card">
        <h3 className="card-h">Permissions</h3>
        {PERMS.map(([k, label, icon]) => (
          <div key={k} className="row">
            <span className="row-ic"><Icon name={icon} size={18} /></span>
            <div className="row-t"><span>{label}</span><small>{PERM_WORD[perms[k]]}</small></div>
            <label className="sel">
              <select value={perms[k]} aria-label={label} onChange={e => B.sitePerm(k, e.target.value)}>
                <option value="ask">Ask</option><option value="allow">Allow</option><option value="block">Block</option>
              </select>
              <Icon name="chevdown" size={13} />
            </label>
          </div>
        ))}
      </div>
    </>
  );
}

function Engines() {
  const cur = useB(s => s.settings.searchEngine);
  return (
    <div className="card">
      <h3 className="card-h">Search engines</h3>
      <div className="tbl-h"><span>Search engine</span><span>Shortcut</span><span /></div>
      {Object.entries(SEARCH).map(([k, e]) => (
        <div key={k} className="row tbl-r">
          <span>{e.name}{k === cur && <em className="tag-d"> (Default)</em>}</span>
          <span className="muted">{e.host}</span>
          <button type="button" className="btn-o" disabled={k === cur} onClick={() => B.setting('searchEngine', k)}>Make default</button>
        </div>
      ))}
    </div>
  );
}

function About() {
  const [state, setState] = useState({ phase: 'checking' });
  const [version, setVersion] = useState(VERSION);
  useEffect(() => {
    let dead = false;
    import('@tauri-apps/api/app').then(a => a.getVersion()).then(v => { if (!dead) setVersion(v); }).catch(() => {});
    const started = Date.now();
    checkForUpdate().then(r => {
      // Let "Checking" read for a moment even when the answer is instant.
      setTimeout(() => { if (!dead) setState(r.update ? { phase: 'found', update: r.update } : r.error ? { phase: 'error' } : { phase: 'done' }); }, Math.max(0, 900 - (Date.now() - started)));
    });
    return () => { dead = true; };
  }, []);
  return (
    <div className="card about">
      <div className="about-top"><VMark size={56} /><div><b>VANTA</b><small>Version {version} (Official Build) (64-bit)</small></div></div>
      <div className="row">
        {state.phase === 'checking' && <><span className="throbber" /><div className="row-t"><span>Checking for updates</span></div></>}
        {state.phase === 'done' && <><Icon name="check" size={18} /><div className="row-t"><span>VANTA is up to date</span><small>Updates are managed by your organization</small></div></>}
        {state.phase === 'error' && <><Icon name="info" size={18} /><div className="row-t"><span>Couldn’t check for updates</span><small>Check your connection, then open this page again.</small></div></>}
        {state.phase === 'found' && <><Icon name="download" size={18} /><div className="row-t"><span>VANTA {state.update.version} is available</span><small>You have {state.update.currentVersion}</small></div>
          <button type="button" className="btn-p" onClick={() => offerUpdate(state.update)}>Update now</button></>}
      </div>
      <Link label="Get help with VANTA" to="vanta://help" external />
      <Link label="Report an issue" onClick={() => B.dialog('report')} external />
      <p className="about-legal">VANTA<br />Copyright 2026. All rights reserved.<br />VANTA is made possible by open source software. Installed for you by your organization.</p>
    </div>
  );
}

function Managed() {
  return (
    <button type="button" className="managed-bar" onClick={() => B.toast('Your administrator can see your browsing activity on this device.')}>
      <Icon name="building" size={16} /><span>Your browser is managed by your organization</span>
    </button>
  );
}

function matchRow(r, q) {
  return [r.label, r.sub, ...(r.options || []).map(o => o[1])].some(x => typeof x === 'string' && x.toLowerCase().includes(q));
}

export function Settings({ tab, path }) {
  const [q, setQ] = useState('');
  const sub = SUBPAGES[path];
  const section = SECTIONS.find(s => s.path === (path || '')) || (sub ? SECTIONS.find(s => s.id === sub.back) : SECTIONS[0]);
  const title = sub?.title || section.title;
  useEffect(() => { B.setTitle(tab.id, `Settings - ${title}`); }, [tab.id, title]);
  useEffect(() => { setQ(''); }, [path]);

  const query = q.trim().toLowerCase();
  const found = useMemo(() => {
    if (!query) return null;
    return SECTIONS.map(s => ({
      s,
      rows: (s.rows || []).filter(r => r.kind !== 'head' && matchRow(r, query)),
      whole: !s.rows && `${s.title} ${s.words || ''}`.toLowerCase().includes(query),
    })).filter(x => x.rows.length || x.whole || x.s.title.toLowerCase().includes(query));
  }, [query]);

  return (
    <div className="ip settings">
      <header className="ip-top">
        <div className="ip-brand"><VMark size={26} /><h1>Settings</h1></div>
        <label className="ip-search">
          <Icon name="search" size={17} />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search settings" aria-label="Search settings" spellCheck={false} />
          {q && <button type="button" aria-label="Clear search" onClick={() => setQ('')}><Icon name="x" size={14} /></button>}
        </label>
      </header>
      <div className="ip-body">
        <nav className="ip-side" aria-label="Settings sections">
          {SECTIONS.map(s => (
            <button key={s.id} type="button" className={`ip-nav ${!query && section.id === s.id ? 'on' : ''}`} onClick={go(s.path)}>
              <Icon name={s.icon} size={18} /><span>{s.title}</span>
            </button>
          ))}
          <div className="ip-sep" />
          <button type="button" className="ip-nav" onClick={() => B.newTab('vanta://extensions', { focusOmni: false })}><Icon name="puzzle" size={18} /><span>Extensions</span><Icon name="external" size={13} /></button>
          <button type="button" className={`ip-nav ${path === 'help' ? 'on' : ''}`} onClick={go('help')}><VMark size={18} /><span>About VANTA</span></button>
        </nav>
        <main className="ip-main" key={found ? 'search' : sub ? `sub:${title}` : section.id}>
          <Managed />
          {found ? (
            found.length ? found.map(({ s, rows, whole }) => (
              <section key={s.id} className="sec">
                <h2>{s.title}</h2>
                {rows.length ? <Rows rows={rows} q /> : whole || !s.rows ? s.render?.() : <Rows rows={s.rows} q />}
              </section>
            )) : <div className="ip-empty"><Spot art="no-results" /><p>No search results found</p></div>
          ) : sub ? (
            <section className="sec">
              <h2 className="sec-back">
                {sub.back && <button type="button" className="icon-btn" aria-label="Back" onClick={go(SECTIONS.find(s => s.id === sub.back).path)}><Icon name="back" size={18} /></button>}
                {sub.title}
              </h2>
              {sub.render()}
            </section>
          ) : (
            <section className="sec">
              <h2>{section.title}</h2>
              {section.render ? section.render() : <Rows rows={section.rows} />}
            </section>
          )}
          {!found && !sub && section.id === 'people' && <AppearancePreview />}
        </main>
      </div>
    </div>
  );
}

// The home section also shows the startup choices, as browsers do.
function AppearancePreview() {
  const s = SECTIONS.find(x => x.id === 'onStartup');
  return <section className="sec"><h2>{s.title}</h2><Rows rows={s.rows} /></section>;
}

export { DEFAULTS };
