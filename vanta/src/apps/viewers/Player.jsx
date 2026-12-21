// Videos: GNOME's video player, in VANTA's colours. Sound files get the same
// controls around a still cover. Plays VANTA's own media, real downloads, and
// anything else the system's codecs can decode.
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../../components/Icon.jsx';
import { Spot } from '../../components/Spot.jsx';
import { B } from '../../browser/store.js';
import { openMenu } from '../../browser/BrowserChrome.jsx';
import * as fs from '../../os/fs.js';
import { typeOf } from '../../icons/FileIcon.jsx';
import { sourcesOf, posterOf } from '../../os/media.js';
import { toggleFullscreen } from '../../lib/native.js';

const LINUX = /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
const two = n => String(n).padStart(2, '0');
export const clock = s => {
  if (!Number.isFinite(s) || s < 0) return '0:00';
  const v = Math.floor(s), h = Math.floor(v / 3600), m = Math.floor((v % 3600) / 60);
  return h ? `${h}:${two(m)}:${two(v % 60)}` : `${m}:${two(v % 60)}`;
};

export function Player({ tab, path: raw }) {
  fs.useFs();
  const path = raw ? fs.normalize('/' + raw, '/') : null;
  let node = null;
  try { node = path ? fs.stat(path) : null; } catch { /* locked */ }
  const name = path ? fs.basename(path) : 'Videos';
  const audio = typeOf(name) === 'audio';
  const sources = sourcesOf(node);
  const poster = posterOf(node);

  const media = useRef(null);
  const [st, setSt] = useState({ playing: false, t: 0, dur: 0, buf: 0 });
  const [vol, setVol] = useState(() => Number(localStorage.getItem('vanta.player.vol') ?? 1));
  const [muted, setMuted] = useState(false);
  const [loop, setLoop] = useState(false);
  const [err, setErr] = useState(null);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef(0);

  useEffect(() => { B.setTitle(tab.id, name); if (path) fs.touchRecent(path); setErr(null); }, [path, name, tab.id]);
  useEffect(() => { const m = media.current; if (m) { m.volume = vol; m.muted = muted; } localStorage.setItem('vanta.player.vol', String(vol)); }, [vol, muted]);
  useEffect(() => { if (media.current) media.current.loop = loop; }, [loop]);

  // The controls step aside while a video plays and the pointer rests.
  const wake = useCallback(() => {
    setIdle(false);
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(() => setIdle(true), 2400);
  }, []);
  useEffect(() => () => clearTimeout(idleTimer.current), []);

  const sync = () => {
    const m = media.current;
    if (!m) return;
    const buf = m.buffered.length ? m.buffered.end(m.buffered.length - 1) : 0;
    setSt({ playing: !m.paused && !m.ended, t: m.currentTime, dur: m.duration || 0, buf });
  };
  const toggle = () => {
    const m = media.current;
    if (!m || err) return;
    if (m.paused || m.ended) m.play().catch(() => {}); else m.pause();
    wake();
  };
  const seek = s => { const m = media.current; if (m && Number.isFinite(m.duration)) { m.currentTime = Math.max(0, Math.min(m.duration, s)); sync(); } wake(); };

  const onKey = e => {
    if (e.target.closest('input[type="range"]') && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return;
    const k = e.key.toLowerCase();
    if (k === ' ' || k === 'k') { e.preventDefault(); toggle(); }
    else if (k === 'arrowleft') { e.preventDefault(); seek(st.t - 5); }
    else if (k === 'arrowright') { e.preventDefault(); seek(st.t + 5); }
    else if (k === 'arrowup') { e.preventDefault(); setVol(v => Math.min(1, +(v + 0.1).toFixed(2))); setMuted(false); }
    else if (k === 'arrowdown') { e.preventDefault(); setVol(v => Math.max(0, +(v - 0.1).toFixed(2))); }
    else if (k === 'm') setMuted(v => !v);
    else if (k === 'l') setLoop(v => !v);
    else if (k === 'f' && !audio) toggleFullscreen();
    else if (k === 'home') seek(0);
  };

  const menu = e => {
    const r = e.currentTarget.getBoundingClientRect();
    openMenu([
      { id: 'files', label: 'Show in Files', disabled: !path },
      { id: 'loop', label: 'Repeat', checked: loop },
      { sep: true },
      { id: 'keys', label: 'Keyboard Shortcuts' },
      { id: 'about', label: audio ? 'About Audio Player' : 'About Videos' },
    ], { x: r.right, y: r.bottom + 6, alignRight: true }, it => {
      if (it.id === 'files') B.newTab(`vanta://files${fs.dirname(path)}?select=${encodeURIComponent(name)}`, { focusOmni: false });
      if (it.id === 'loop') setLoop(v => !v);
      if (it.id === 'keys') B.toast('Space play or pause · ← → skip 5 s · ↑ ↓ volume · M mute · L repeat · F full screen');
      if (it.id === 'about') B.toast(audio ? 'Audio Player 46' : 'Videos 46');
    });
  };

  const pct = st.dur ? (st.t / st.dur) * 100 : 0;
  const bufPct = st.dur ? (st.buf / st.dur) * 100 : 0;
  const hide = !audio && idle && st.playing && !err;
  const Tag = audio ? 'audio' : 'video';

  const fail = !sources.length
    ? { title: node ? 'This file can’t be played' : 'File not found', body: node ? 'There’s nothing in it VANTA can read.' : path ? `${fs.pretty(path)} was moved or deleted.` : 'Open a video from Files.' }
    : err;

  return (
    <div className={`app-player pv ${audio ? 'audio' : 'video'} ${hide ? 'idle' : ''}`} tabIndex={0} onKeyDown={onKey}
      onPointerMove={wake} onPointerDown={wake}>
      <header className="pv-head">
        <div className="ge-title"><b>{name}</b>{st.dur > 0 && <small>{clock(st.dur)}</small>}</div>
        <button type="button" className="f-btn flat" aria-label="Main menu" onClick={menu}><Icon name="menu" size={16} /></button>
      </header>

      <div className="pv-stage" onClick={e => { if (!audio && e.target === e.currentTarget.querySelector('video')) toggle(); }}
        onDoubleClick={e => { if (!audio && e.target.tagName === 'VIDEO') toggleFullscreen(); }}>
        {fail ? (
          <div className="pv-fail">
            <Spot art="crashed" size={150} />
            <b>{fail.title}</b>
            <span>{fail.body}</span>
          </div>
        ) : (
          <>
            {audio && (
              <div className="pv-cover">
                <div className="pv-art">{poster ? <img src={poster} alt="" /> : <Icon name="music" size={72} />}</div>
                <b>{name.replace(/\.[^.]+$/, '')}</b>
                <span>{path ? fs.pretty(fs.dirname(path)) : ''}</span>
              </div>
            )}
            <Tag key={path} ref={media} autoPlay={!audio} playsInline preload="metadata" poster={audio ? undefined : poster || undefined}
              onLoadedMetadata={sync} onTimeUpdate={sync} onProgress={sync} onPlay={sync} onPause={sync} onEnded={sync} onDurationChange={sync}
              onError={() => setErr({
                title: audio ? 'This sound can’t be played' : 'This video can’t be played',
                body: node?.real ? 'The file may have moved, or it’s in a format this computer can’t decode.'
                  : LINUX ? 'This computer is missing a video codec. On Ubuntu: sudo apt install gstreamer1.0-libav gstreamer1.0-plugins-good'
                    : 'It’s in a format this computer can’t decode.',
              })}>
              {sources.map(s => <source key={s.url} src={s.url} type={s.type || undefined} />)}
            </Tag>
          </>
        )}
        {!fail && !audio && !st.playing && st.dur > 0 && (
          <button type="button" className="pv-big" aria-label="Play" onClick={toggle}><Icon name="play" size={30} filled /></button>
        )}
      </div>

      {!fail && (
        <div className="pv-bar" role="group" aria-label="Playback">
          <button type="button" className="pv-b" aria-label="Back 10 seconds" onClick={() => seek(st.t - 10)}><Icon name="rewind" size={16} /></button>
          <button type="button" className="pv-b main" aria-label={st.playing ? 'Pause' : 'Play'} onClick={toggle}><Icon name={st.playing ? 'pause' : 'play'} size={18} filled /></button>
          <button type="button" className="pv-b" aria-label="Forward 10 seconds" onClick={() => seek(st.t + 10)}><Icon name="fastfwd" size={16} /></button>
          <span className="pv-time">{clock(st.t)}</span>
          <div className="pv-seek" style={{ '--p': `${pct}%`, '--b': `${bufPct}%` }}>
            <input type="range" min={0} max={st.dur || 0} step="any" value={st.t} aria-label="Position" disabled={!st.dur}
              onChange={e => seek(Number(e.target.value))} />
          </div>
          <span className="pv-time">{clock(st.dur)}</span>
          <button type="button" className={`pv-b ${loop ? 'on' : ''}`} aria-label="Repeat" aria-pressed={loop} onClick={() => setLoop(v => !v)}><Icon name="loop" size={16} /></button>
          <button type="button" className="pv-b" aria-label={muted || vol === 0 ? 'Unmute' : 'Mute'} onClick={() => setMuted(v => !v)}><Icon name={muted || vol === 0 ? 'mute' : 'speaker'} size={17} /></button>
          <div className="pv-vol" style={{ '--p': `${(muted ? 0 : vol) * 100}%` }}>
            <input type="range" min={0} max={1} step={0.01} value={muted ? 0 : vol} aria-label="Volume" onChange={e => { setVol(Number(e.target.value)); setMuted(false); }} />
          </div>
          {!audio && <button type="button" className="pv-b" aria-label="Full screen" onClick={toggleFullscreen}><Icon name="expand" size={16} /></button>}
        </div>
      )}
    </div>
  );
}
