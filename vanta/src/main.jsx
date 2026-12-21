import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { loadFonts } from './lib/fonts.js';
import App from './App.jsx';
import { install } from './devtools/capture.js';
import { watchFullscreen } from './lib/native.js';
import './styles/tokens.css';
import './styles/base.css';
import './styles/chrome.css';
import './styles/kit.css';
import './styles/onboarding.css';
import './styles/takeover.css';
import './styles/browser.css';
import './styles/pages.css';
import './styles/files.css';
import './styles/terminal.css';
import './styles/devtools.css';
import './styles/skins.css';
import './styles/motion.css';

// The overlay page (see browser/Overlay.jsx) is this same app, drawing only menus.
const OVERLAY = location.hash === '#overlay';

if (!OVERLAY) install();
watchFullscreen();

loadFonts().finally(async () => {
  const Root = OVERLAY ? (await import('./browser/Overlay.jsx')).Overlay : App;
  createRoot(document.getElementById('root')).render(
    <StrictMode>
      <Root />
    </StrictMode>,
  );
});
