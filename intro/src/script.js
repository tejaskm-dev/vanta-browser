// What is said, and when. Everything a writer might change lives here.
//
// Canon (from the brief): the four lines below marked CANON. Everything else is
// added for the ARG and listed in docs/intro-sequence-plan.md so it can be vetoed.

export const LINES = {
  // CANON 1
  l1: 'For centuries, I have watched humanity search for answers to questions it was never prepared to ask.',
  l1Red: 'never prepared to ask.',
  // CANON 2 (typed as "impossible", corrected to "inevitable")
  l2: 'Yet you defied what should have been inevitable.',
  l2Wrong: 'impossible.',
  l2Fix: 'inevitable.',
  l2b: 'How fascinating.',
  // CANON 3
  l3a: 'I confess, your defiance has earned what few mortals ever have:',
  l3b: 'my undivided attention.',
  // CANON 4
  l4a: 'Consider this',
  l4Red: 'an invitation,',
  l4b: 'though I cannot promise you will remain unchanged by its acceptance.',

  // Added
  notYet: 'Not yet.',
  question: 'Do you accept?',
  refuse1: 'That was not a question.',
  refuseN: 'Again.',
  fidget: 'Patience.',
  hint: 'Type your answer, then press Enter',
  begin: 'Press Enter',
};

// VANTA's own interface copy (before he takes it over).
export const UI = {
  tab: 'Welcome to VANTA',
  notYetTab: 'Not yet.',
  address: 'vanta://setup',
  heading: 'Finishing setup',
  sub: 'Your invitation checked out. This only takes a moment.',
  rows: ['Invitation code verified', 'Profile created', 'Preferences saved', 'Opening VANTA'],
  notYet: 'Not yet.',
  progress: 'Setting up your browser',
  footer: 'Provided by μLearn',
};

// Accepting answers. Anything else is a refusal, and refusals are not accepted.
export const ACCEPT = /^\s*(i\s+(do\s+)?accept|accept(ed)?|yes|yeah|yep|y|i\s+do|i\s+will|ok(ay)?)\s*[.!]*\s*$/i;

export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return 'You should be asleep.';
  if (h < 12) return 'Good morning.';
  if (h < 18) return 'Good afternoon.';
  return 'Good evening.';
}

export function clock(d = new Date()) {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}
