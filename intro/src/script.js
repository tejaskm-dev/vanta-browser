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

// His question has one answer. Any way of saying yes is accepted ("yes I do",
// "Yes, I accept.", "of course", "yesss", "haan", 👍). Anything with a no in it
// ("not yet", "I don't accept", "yes… no") is a refusal, and so is anything
// that isn't an answer ("maybe", "do I have a choice?"): refusals are not accepted.

// Lower case, plain letters, straight apostrophes, and runs of one letter
// squashed ("yesss" → "yes"; the word lists below get the same treatment).
const squash = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[’‘`´]/g, "'").replace(/(.)\1+/g, '$1');
const words = list => new Set(list.split(' ').map(squash));

// Phrases that contain a "no" but say yes.
const YES_AFTER_ALL = ['why not', 'no doubt', 'no problem', 'no prob', 'no question', 'no questions asked',
  'no hesitation', "can't wait", 'cant wait', 'without a doubt', 'not a problem', "don't mind", 'dont mind'].map(squash);
const NO = words("no nope nah naw na nay not never dont don't doesnt won't wont cant can't cannot shant refuse refused decline declined reject rejected deny denied nein non nahi nahin illa venda vendaa nvm nevermind");
const YES = words('yes yess yeah yea ya yah ye yep yup yas yass yus yesh y aye sure ok okay oke okie k kk alright alrighty aight fine bet deal ' +
  'accept accepted accepting acceptance agree agreed consent absolutely definitely certainly obviously indeed affirmative gladly happily always ready ofc ' +
  'athe aathe sheri seri sari haan haa ha ji hanji aama howdu si oui ja da ' +
  'അതെ ശരി ഉവ്വ് हाँ हां हा जी ஆம் ஆமா சரி ಹೌದು');
const YES_PHRASES = ['i do', 'i will', 'i shall', 'of course', 'count me in', "i'm in", 'im in', 'i am in', "let's go", 'lets go',
  'do it', 'bring it', 'with pleasure', 'go ahead', 'you bet', 'theek hai', 'thik hai'].map(squash);
const YES_SIGN = /👍|👌|✅|✔|☑|🫡|🤝|💯/u, NO_SIGN = /👎|❌|🚫|✋|🙅|⛔/u;

export function accepts(answer) {
  if (NO_SIGN.test(answer)) return false;
  let text = ` ${squash(answer).replace(/[^\p{L}\p{M}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim()} `;
  for (const p of YES_AFTER_ALL) text = text.split(` ${p} `).join(' yes ');
  const toks = text.trim().split(' ').map(w => w.replace(/^'+|'+$/g, '')).filter(Boolean);
  if (toks.some(w => NO.has(w) || NO.has(w.replace(/'/g, '')))) return false;
  return YES_SIGN.test(answer) || toks.some(w => YES.has(w)) || YES_PHRASES.some(p => text.includes(` ${p} `));
}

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
