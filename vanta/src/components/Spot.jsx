// Spot illustrations for empty and error states: red-and-paper stickers in
// the onboarding's style. They pop in with a small tilt, never loop.
const SRC = import.meta.glob('../assets/ui/spots/*.webp', { eager: true, import: 'default' });
const ART = Object.fromEntries(Object.entries(SRC).map(([k, v]) => [k.split('/').pop().replace('.webp', ''), v]));

export function Spot({ art, size = 150, className = '' }) {
  return <img className={`spot ${className}`} src={ART[art]} width={size} height={size} alt="" draggable={false} />;
}
