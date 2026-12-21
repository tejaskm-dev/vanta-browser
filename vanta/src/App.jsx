// VANTA: the shell, the first-run flow, and the hand-off to the intro.
//   boot → onboarding (code → you → import → setup) → intro → browser
// Played once: after that VANTA opens straight to the browser (lib/firstrun.js).
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { T_VANTA } from '@intro/vanta.js';
import { LINES } from '@intro/script.js';
import { sound } from '@intro/sound.js';
import { ToastHost } from './components/Toast.jsx';
import { TabStrip, Toolbar, PermissionPrompt } from './components/Chrome.jsx';
import { Takeover, HANDOFF, useSetupClock } from './components/Takeover.jsx';
import { IntroStage } from './components/IntroStage.jsx';
import { TabAudio, SoundCorner } from './components/SoundToggle.jsx';
import { Boot } from './components/Boot.jsx';
import { Envelope, NameTag, ImportArt, SetupArt } from './components/Art.jsx';
import { Onboarding } from './pages/Onboarding.jsx';
import { StepCode } from './pages/StepCode.jsx';
import { StepName } from './pages/StepName.jsx';
import { StepImport } from './pages/StepImport.jsx';
import { StepSetup } from './pages/StepSetup.jsx';
import { Browser } from './browser/Browser.jsx';
import { AppWindow } from './apps/AppWindow.jsx';
import { CrashGuard } from './components/Crash.jsx';
import { DEV } from './lib/dev.js';
import { setTitle } from './lib/native.js';
import { setupDone, markSetupDone } from './lib/firstrun.js';

const STEP = { code: 0, name: 1, you: 1, import: 2, setup: 3 };
const URLS = ['vanta://welcome', 'vanta://welcome/you', 'vanta://welcome/import', 'vanta://setup'];

// The tab and window title follow the setup clock: at his first keystroke the
// tab is his.
function ClockTab({ title }) {
  const t = useSetupClock();
  const his = t >= T_VANTA.type;
  useEffect(() => { setTitle(his ? LINES.notYet : 'VANTA'); }, [his]);
  return <TabStrip title={his ? LINES.notYet : title} his={his} audio={<TabAudio />} className="sink" />;
}

function SetupPanel() {
  return <SetupArt t={useSetupClock()} />;
}

export default function App() {
  const [stage, setStage] = useState(() => DEV.stage || (DEV.step ? 'onboarding' : setupDone() ? 'browser' : DEV.boot ? 'boot' : 'onboarding'));
  const [step, setStep] = useState(STEP[DEV.step] ?? 0);
  const [data, setData] = useState({ code: DEV.code || '', name: DEV.name || '' });
  const [ui, setUi] = useState({ envelope: false, phase: DEV.phase || 'choose' });

  const next = useCallback(() => setStep(s => Math.min(3, s + 1)), []);
  const back = useCallback(() => setStep(s => Math.max(0, s - 1)), []);
  const setPhase = useCallback(phase => setUi(u => ({ ...u, phase })), []);
  const bootDone = useCallback(() => setStage(s => (s === 'boot' ? 'onboarding' : s)), []);

  // Sound plays only in the welcome: setup, his takeover and the intro.
  useEffect(() => {
    if (stage === 'browser' || stage === 'app') { sound.scene('off'); return; }
    sound.init({ base: new URL('intro-assets/audio/', document.baseURI) });
    if (stage === 'onboarding') sound.scene('onboarding');
  }, [stage]);
  const lastStep = useRef(step);
  useEffect(() => {
    if (step !== lastStep.current && stage === 'onboarding') sound.event('step');
    lastStep.current = step;
  }, [step, stage]);
  useEffect(() => {
    if (stage !== 'onboarding') return;
    const down = e => { if (e.target.closest?.('button, [role="button"], [role="switch"]')) sound.event('click'); };
    window.addEventListener('pointerdown', down, true);
    return () => window.removeEventListener('pointerdown', down, true);
  }, [stage]);

  useEffect(() => {
    if (data.name) localStorage.setItem('vanta.name', data.name);
    if (data.code) localStorage.setItem('vanta.code', data.code);
  }, [data]);

  if (stage === 'browser') return <Browser />;
  if (stage === 'app') return <CrashGuard name="VANTA"><AppWindow /></CrashGuard>;

  if (stage === 'intro') {
    return (
      <>
        <IntroStage code={data.code} startAt={HANDOFF} onTitle={setTitle} onStart={() => { markSetupDone(); setTitle('VANTA'); setStage('browser'); }} />
        <SoundCorner />
      </>
    );
  }

  const browsing = stage === 'browser';
  const panels = [
    <Envelope open={ui.envelope} />,
    <NameTag name={data.name} />,
    <ImportArt phase={ui.phase} />,
    <SetupPanel />,
  ];
  const pages = [
    <StepCode data={data} setData={setData} setUi={setUi} next={next} />,
    <StepName data={data} setData={setData} next={next} back={back} />,
    <StepImport phase={ui.phase} setPhase={setPhase} next={next} />,
    <StepSetup data={data} />,
  ];
  const asking = !browsing && step === 2 && ui.phase === 'asking';

  return (
    <ToastHost>
      <Takeover active={!browsing && stage === 'onboarding' && step === 3} start={DEV.step === 'setup' ? DEV.t ?? 0 : 0}
        paused={DEV.pause} speed={DEV.speed} onDone={() => setStage('intro')}>
        <div className="shell">
          <ClockTab title={browsing ? 'New Tab' : 'Welcome to VANTA'} />
          <Toolbar className="sink" url={browsing ? 'vanta://start' : URLS[step]}
            prompt={asking ? <PermissionPrompt key="perm" onAllow={() => setPhase('importing')} /> : null} />
          <div className="viewport">
            <Onboarding step={step} panel={panels[step]}>{pages[step]}</Onboarding>
            <div className={`dim ${asking ? 'on' : ''}`} aria-hidden="true" />
          </div>
        </div>
      </Takeover>
      <AnimatePresence>{stage === 'boot' && <Boot key="boot" onDone={bootDone} />}</AnimatePresence>
    </ToastHost>
  );
}
