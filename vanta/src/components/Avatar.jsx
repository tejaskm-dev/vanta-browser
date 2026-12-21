// The profile picture: one of the generated avatars, or the name's initial.
import { useB } from '../browser/store.js';
import { avatarFor } from '../lib/art.js';

export function Avatar({ name = '', className = '' }) {
  const setting = useB(s => s.settings.avatar);
  const pic = avatarFor(setting, name);
  if (!pic) return <span className={`avatar ${className}`}>{name[0]?.toUpperCase()}</span>;
  return <img className={`avatar pic ${className}`} src={pic.src} alt="" draggable={false} />;
}
