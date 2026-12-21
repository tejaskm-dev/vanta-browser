// Muting the welcome. During setup it is the tab's own speaker, as in any
// browser; once the window goes black it is a small switch in the corner.
// Either way the choice is kept (Settings › Accessibility has it too).
import { useEffect, useState } from 'react';
import { sound } from '@intro/sound.js';
import { Icon } from './Icon.jsx';

export function useMuted() {
  const [muted, setMuted] = useState(sound.muted);
  useEffect(() => sound.subscribe(setMuted), []);
  return muted;
}

// A mouse press shouldn't take the keyboard from the field being typed in.
const keepFocus = e => e.preventDefault();

export function TabAudio() {
  const muted = useMuted();
  return (
    <button type="button" className={`tab-audio ${muted ? 'muted' : ''}`} onMouseDown={keepFocus}
      aria-label={muted ? 'Unmute tab' : 'Mute tab'} title={muted ? 'This tab is muted' : 'This tab is playing audio'}
      onClick={e => { e.stopPropagation(); sound.setMuted(!muted); }}>
      <Icon name={muted ? 'mute' : 'speaker'} size={13} />
    </button>
  );
}

export function SoundCorner() {
  const muted = useMuted();
  return (
    <button type="button" className={`sound-corner ${muted ? 'muted' : ''}`} onMouseDown={keepFocus}
      aria-label={muted ? 'Turn sound on' : 'Turn sound off'} title={muted ? 'Sound off' : 'Sound on'}
      onClick={e => { sound.setMuted(!muted); e.currentTarget.blur(); }}>
      <Icon name={muted ? 'mute' : 'speaker'} size={16} />
    </button>
  );
}
