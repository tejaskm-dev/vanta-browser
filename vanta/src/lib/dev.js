// Review switches, read once from the address: jump to any step or moment.
//   ?step=code|name|import|setup   ?phase=importing   ?t=9.4   ?pause   ?speed=2
//   ?stage=intro|browser           ?noboot            ?code=UMBRA-713  ?name=Tejas
const p = new URLSearchParams(location.search);

export const DEV = {
  step: p.get('step'),
  phase: p.get('phase'),
  t: p.has('t') ? Number(p.get('t')) || 0 : null,
  pause: p.has('pause'),
  speed: Math.min(20, Math.max(0.1, Number(p.get('speed')) || 1)),
  stage: p.get('stage'),
  boot: !(p.has('noboot') || p.get('step') || p.get('stage')),
  code: p.get('code'),
  name: p.get('name'),
};
