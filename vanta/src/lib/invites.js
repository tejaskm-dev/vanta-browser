// Invitation codes: five letters, a dash, three digits (UMBRA-713).
// VALID: fill with the codes printed in the envelopes to accept only those.
// Left null, any well-formed code is accepted.
export const VALID = null;

export const LETTERS = 5;
export const DIGITS = 3;
export const LENGTH = LETTERS + DIGITS;

// Keeps only what fits: letters in the first five slots, digits in the last three.
export function sanitize(raw) {
  let out = '';
  for (const ch of raw.toUpperCase()) {
    if (out.length >= LENGTH) break;
    if (out.length < LETTERS ? /[A-Z]/.test(ch) : /[0-9]/.test(ch)) out += ch;
  }
  return out;
}

export const format = v => (v.length > LETTERS ? `${v.slice(0, LETTERS)}-${v.slice(LETTERS)}` : v);

export function check(v) {
  if (v.length !== LENGTH) return false;
  return VALID ? VALID.includes(format(v)) : true;
}
