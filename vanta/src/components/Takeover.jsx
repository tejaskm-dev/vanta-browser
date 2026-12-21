// The last step's clock, and what he does to the screen with it.
//
// Timings come from the intro (T_VANTA), so the hand-off lands exactly where
// the intro's letter begins. The look mirrors intro/src/post.js: the tube
// shows through, bands tear, then the picture collapses to a line, a dot, and
// black. The intro is then mounted on that black frame (HANDOFF).
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { T_VANTA } from '@intro/vanta.js';
import { clamp, kf, E, lerp } from '@intro/core.js';
import { hits } from '@intro/fx.js';
import { rnd } from '../lib/rand.js';

const V = T_VANTA;
export const HANDOFF = V.off + 0.7;
const HITS = [[V.freeze, 0.07, 0.22], [V.delEnd + 0.05, 0.05, 0.16], [V.type + 0.9, 0.08, 0.26], [V.type + 1.5, 0.05, 0.18]];

const ClockCtx = createContext(-1);
export const useSetupClock = () => useContext(ClockCtx);

export function effects(t) {
  const take = E.inOut(clamp((t - V.freeze) / 3.2));
  let glitch = hits(t, HITS);
  if (t > V.off - 1.1) glitch = Math.max(glitch, kf(t, [[V.off - 1.1, 0.06, 'in'], [V.off, 0.8]]));
  const crt = t < V.off ? 1 : 1 - clamp((t - V.off) / 0.62);
  const sy = crt > 0.55 ? lerp(0.0025, 1, ((crt - 0.55) / 0.45) ** 2.2) : 0.0025;
  const sx = crt > 0.55 ? 1 : crt > 0.12 ? lerp(0.003, 1, ((crt - 0.12) / 0.43) ** 2) : 0.003;
  const sink = t >= V.type - 0.4 ? 0.55 * E.inOut(clamp((t - V.type - 0.6) / 1.8)) : 0;
  return {
    take, glitch, crt, sx, sy, sink,
    dot: crt > 0.12 ? 1 : crt / 0.12,
    burn: clamp((1 - sy) * 1.15),
    split: take * 1.6 + glitch * 16,
    seed: Math.floor(t * 12),
  };
}

// The tearing map: one pixel wide, a row per three screen lines. Red encodes
// each band's horizontal push (0.5 = none), as the shader's bandHit does.
const PUSH = 0.4;
function bandMap(seed, g, rows = 300) {
  const c = document.createElement('canvas');
  c.width = 1;
  c.height = rows;
  const x = c.getContext('2d');
  const img = x.createImageData(1, rows);
  const bands = 6 + Math.floor(rnd(seed, 11) * 36);
  for (let y = 0; y < rows; y++) {
    const band = Math.floor((y / rows) * bands);
    let d = rnd(band, seed) < g * 0.55 ? (rnd(band, seed + 7.1) - 0.5) * 0.32 * g : 0;
    d += (rnd(y, seed + 2) - 0.5) * 0.006 * g;
    img.data[y * 4] = Math.round(clamp(0.5 + d / PUSH) * 255);
    img.data[y * 4 + 1] = 128;
    img.data[y * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return c.toDataURL();
}

let grainURL = null;
function grain() {
  if (grainURL) return grainURL;
  const c = document.createElement('canvas');
  c.width = c.height = 160;
  const x = c.getContext('2d');
  const img = x.createImageData(160, 160);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  return (grainURL = c.toDataURL());
}

function useViewport() {
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

export function Takeover({ active, start = 0, paused = false, speed = 1, onDone, children }) {
  const [t, setT] = useState(-1);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!active) { setT(-1); return; }
    let raf = 0, last = 0, cur = start, fired = false;
    const tick = now => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (!paused) cur += dt * speed;
      setT(cur);
      if (cur >= HANDOFF && !fired) {
        fired = true;
        done.current?.();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, start, paused, speed]);

  const vp = useViewport();
  const fx = t >= 0 ? effects(t) : null;
  const tearing = fx && (fx.glitch > 0.002 || fx.split > 0.05);
  const gq = fx ? Math.round(fx.glitch * 40) / 40 : 0;
  const map = useMemo(() => (tearing && gq > 0 ? bandMap(fx.seed, gq) : null), [tearing, fx?.seed, gq]);

  const screen = fx ? {
    transform: fx.crt < 1 ? `scale(${fx.sx}, ${fx.sy})` : undefined,
    opacity: fx.dot,
    filter: tearing ? 'url(#vanta-tear)' : undefined,
    borderRadius: `${fx.take * 22}px`,
    '--sink': fx.sink,
  } : undefined;

  return (
    <ClockCtx.Provider value={t}>
      <div className={`crt-stage ${fx ? 'live' : ''}`}>
        <div className="crt-screen" style={screen}>
          {children}
          {fx && (
            <div className="fx" aria-hidden="true">
              <div className="fx-tint" style={{ opacity: fx.take * 0.34 }} />
              <div className="fx-scan" style={{ opacity: fx.take }} />
              <div className="fx-vig" style={{ opacity: 0.15 + fx.take * 0.62 }} />
              <div className="fx-grain" style={{ opacity: 0.05 + fx.take * 0.1, backgroundImage: `url(${grain()})`, backgroundPosition: `${rnd(fx.seed, 3) * 160}px ${rnd(fx.seed, 4) * 160}px` }} />
              {fx.glitch > 0.08 && <Blocks seed={fx.seed} g={fx.glitch} />}
              <div className="fx-burn" style={{ opacity: fx.burn }} />
            </div>
          )}
        </div>
        {fx && fx.crt < 1 && (
          <div className="crt-halo" style={{ width: `${Math.max(fx.sx * 100, 0.4)}vw`, height: `${Math.max(fx.sy * vp.h, 2)}px`, opacity: (1 - fx.sy) * 0.9 * fx.dot }} />
        )}
      </div>
      {tearing && (
        <svg className="fx-defs" width="0" height="0" aria-hidden="true">
          <filter id="vanta-tear" x="0" y="0" width={vp.w} height={vp.h} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
            {map ? (
              <>
                <feImage href={map} x="0" y="0" width={vp.w} height={vp.h} preserveAspectRatio="none" result="m" />
                <feDisplacementMap in="SourceGraphic" in2="m" scale={PUSH * vp.w} xChannelSelector="R" yChannelSelector="G" result="d" />
              </>
            ) : <feOffset in="SourceGraphic" dx="0" result="d" />}
            <feColorMatrix in="d" type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r" />
            <feOffset in="r" dx={fx.split} result="r2" />
            <feColorMatrix in="d" type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" result="g" />
            <feColorMatrix in="d" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b" />
            <feOffset in="b" dx={-fx.split} result="b2" />
            <feBlend in="r2" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="b2" mode="screen" />
          </filter>
        </svg>
      )}
    </ClockCtx.Provider>
  );
}

// Swapped blocks: the shader moves tiles; here they flash in red and cyan.
function Blocks({ seed, g }) {
  const out = [];
  for (let i = 0; i < 18 * 10; i++) {
    if (rnd(i, seed * 1.37) >= g * 0.14) continue;
    const x = i % 18, y = Math.floor(i / 18);
    out.push(<i key={i} className={rnd(i, seed + 13) > 0.5 ? 'r' : 'c'} style={{ left: `${(x / 18) * 100}%`, top: `${(y / 10) * 100}%` }} />);
  }
  return <div className="fx-blocks">{out}</div>;
}
