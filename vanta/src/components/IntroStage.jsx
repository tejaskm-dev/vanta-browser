// Mounts the shared intro (../intro/src) on the black frame after the CRT
// collapse, so the letter, the question and the title play exactly as built.
import { useEffect, useRef } from 'react';
import { mountIntro } from '@intro/app.js';

export function IntroStage({ code, startAt, onStart, onTitle }) {
  const host = useRef(null);
  const cb = useRef({ onStart, onTitle });
  cb.current = { onStart, onTitle };
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const intro = mountIntro(host.current, {
      code,
      start: 'A',
      startAt,
      speed: Number(p.get('speed')) || 1,
      debug: p.has('debug'),
      assetBase: new URL('intro-assets/', document.baseURI),
      onStart: d => cb.current.onStart?.(d),
      onTitle: s => cb.current.onTitle?.(s),
    });
    window.intro = intro;
    return () => intro.destroy();
  }, [code, startAt]);
  return <div ref={host} className="intro-host" />;
}
