// The last step's clock, and what he does to the screen with it.
//
// Timings come from the intro (T_VANTA), so the hand-off lands exactly where
// the intro's letter begins. From the freeze, the screen is drawn on the GPU
// (lib/tube.js): it tints, tears and zooms on each glitch, then collapses to a
// line, a dot, and black. The intro is then mounted on that black frame
// (HANDOFF).
//
// Without WebGL the page keeps the same layers (tint, scanlines, grain, blocks,
// the collapse) but not the tear, which only a GPU can draw smoothly.
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { sound } from '@intro/sound.js';
import { rnd } from '../lib/rand.js';
import { effects, HANDOFF } from '../lib/setup-clock.js';
import { createTube } from '../lib/tube.js';

export { HANDOFF };

const ClockCtx = createContext(-1);
export const useSetupClock = () => useContext(ClockCtx);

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

export function Takeover({ active, start = 0, paused = false, speed = 1, onDone, children }) {
  const [t, setT] = useState(-1);
  const [gpu, setGpu] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;
  const screenRef = useRef(null);
  const glRef = useRef(null);

  useEffect(() => {
    if (!active) { setT(-1); setGpu(false); return; }
    const tube = createTube(glRef.current, screenRef.current?.firstElementChild, { onLive: () => setGpu(true) });
    let raf = 0, last = 0, cur = start, fired = false;
    const tick = now => {
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      if (!paused) cur += dt * speed;
      tube?.frame(cur);
      sound.track('A', cur);
      setT(cur);
      if (cur >= HANDOFF && !fired) {
        fired = true;
        done.current?.();
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      tube?.destroy();
      if (glRef.current) glRef.current.style.display = 'none';
      setGpu(false);
    };
  }, [active, start, paused, speed]);

  // The page's own layers, while the GPU isn't drawing (before the freeze,
  // or when WebGL is missing).
  const fx = t >= 0 && !gpu ? effects(t) : null;
  const screen = gpu ? { visibility: 'hidden' } : fx ? {
    transform: fx.crt < 1 ? `scale(${fx.sx}, ${fx.sy})` : undefined,
    opacity: fx.dot,
    borderRadius: `${fx.take * 22}px`,
    '--sink': fx.sink,
  } : undefined;

  return (
    <ClockCtx.Provider value={t}>
      <div className={`crt-stage ${t >= 0 ? 'live' : ''}`}>
        <div className="crt-screen" ref={screenRef} style={screen}>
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
          <div className="crt-halo" style={{ width: `${Math.max(fx.sx * 100, 0.4)}vw`, height: `${Math.max(fx.sy * window.innerHeight, 2)}px`, opacity: (1 - fx.sy) * 0.9 * fx.dot }} />
        )}
        <canvas ref={glRef} className="crt-gl" aria-hidden="true" />
      </div>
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
