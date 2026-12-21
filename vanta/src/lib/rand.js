// Deterministic noise, so a layout that looks hand-cut looks the same every time.
export const rnd = (i, s = 1) => {
  const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
