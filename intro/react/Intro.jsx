// VANTA (Tauri + React) entry for the intro.
//
//   <Intro code={inviteCode} onAccepted={saveAnswer} onStart={openBrowser} />
//
// Copy intro/src and assets/v3 into the app, and bundle the fonts locally
// (Anton, EB Garamond roman + italic): VANTA runs offline, so no Google Fonts.
import { useEffect, useRef } from 'react';
import { mountIntro } from '../src/app.js';

export default function Intro({ code = '', onAccepted, onStart, onTitle, assetBase, logo = 'thorn' }) {
  const host = useRef(null);
  const handlers = useRef({ onAccepted, onStart, onTitle });
  handlers.current = { onAccepted, onStart, onTitle };

  useEffect(() => {
    const intro = mountIntro(host.current, {
      code,
      ...(assetBase ? { assetBase } : {}),
      logo,
      onAccepted: d => handlers.current.onAccepted?.(d),
      onStart: d => handlers.current.onStart?.(d),
      // In Tauri, set the window title instead, e.g. getCurrentWindow().setTitle(s).
      onTitle: s => (handlers.current.onTitle ? handlers.current.onTitle(s) : (document.title = s)),
    });
    return () => intro.destroy();
  }, [code, assetBase, logo]);

  return <div ref={host} style={{ position: 'fixed', inset: 0, background: '#000' }} />;
}
