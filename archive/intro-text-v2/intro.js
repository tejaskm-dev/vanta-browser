/* THE INVITATION — the message.
 *
 * Not a cinematic: a takeover. VANTA's own setup screen stalls, someone deletes
 * its text and starts typing, and the player watches a letter being written to
 * them, live, with human rhythm: hesitation, a word struck out and replaced.
 * It ends by asking a question the player has to answer by typing.
 *
 * Review params:  ?speed=4  (faster)   ?at=letter | accept | title  (skip ahead)
 *                 ?code=ABC123  (the player's invitation code)
 * On acceptance:  window event 'vanta:intro-accepted', detail { code, answer }
 */
(() => {
  'use strict';

  const Q = new URLSearchParams(location.search);
  const BASE_SPEED = Math.min(20, Math.max(0.25, parseFloat(Q.get('speed')) || 1));
  const SKIP_TO = Q.get('at');
  let speed = SKIP_TO ? 400 : BASE_SPEED;
  const CODE = (Q.get('code') || '').replace(/[^A-Za-z0-9-]/g, '').slice(0, 16).toUpperCase();

  const $ = sel => document.querySelector(sel);
  const body = document.body;
  const sheet = $('#sheet');
  const sr = $('#sr');
  const hint = $('#hint');

  const wait = ms => new Promise(r => setTimeout(r, ms / speed));
  const frame = () => new Promise(r => requestAnimationFrame(r));
  const rnd = (a, b) => a + Math.random() * (b - a);
  const announce = text => { sr.textContent = text; };
  if (SKIP_TO) body.classList.add('skipping');
  function mark(name) {
    if (SKIP_TO !== name) return;
    speed = BASE_SPEED;
    body.classList.remove('skipping');
  }

  // ------------------------------------------------------------- the hand
  const caret = document.createElement('span');
  caret.className = 'caret';
  caret.setAttribute('aria-hidden', 'true');
  const solid = on => caret.classList.toggle('solid', on);

  // How long a person takes after each key.
  function keyDelay(ch, slow) {
    let d = rnd(40, 92);
    if (ch === ' ') d += rnd(18, 70) + (Math.random() < 0.08 ? rnd(220, 560) : 0);
    else if (',;:'.includes(ch)) d += rnd(260, 480);
    else if ('.?!'.includes(ch)) d += rnd(520, 860);
    return d * slow;
  }

  // Type segments into `target`, just before the caret.
  async function type(target, segments, opt = {}) {
    if (caret.parentNode !== target) target.appendChild(caret);
    if (typeof segments === 'string') segments = [{ text: segments }];
    solid(true);
    for (const seg of segments) {
      const span = document.createElement('span');
      if (seg.cls) span.className = seg.cls;
      target.insertBefore(span, caret);
      const tn = document.createTextNode('');
      if (!opt.perChar) span.appendChild(tn);
      for (const ch of seg.text) {
        if (opt.perChar) {
          const c = document.createElement('span');
          c.className = 'ch';
          c.textContent = ch;
          span.appendChild(c);
        } else {
          tn.appendData(ch);
        }
        follow();
        await wait(keyDelay(ch, seg.slow || opt.slow || 1));
      }
    }
    solid(false);
  }

  function lastText(node) {
    if (node.nodeType === 3) return node.data.length ? node : null;
    for (let c = node.lastChild; c; c = c.previousSibling) {
      const t = lastText(c);
      if (t) return t;
    }
    return null;
  }
  // Delete the character just before the caret. Returns false when nothing is left.
  function removeOne() {
    let node = caret.previousSibling;
    while (node) {
      const tn = lastText(node);
      if (tn) { tn.deleteData(tn.data.length - 1, 1); return true; }
      const prev = node.previousSibling;
      node.remove();
      node = prev;
    }
    return false;
  }
  async function backspace(n, lo = 70, hi = 130) {
    solid(true);
    for (let i = 0; i < n && removeOne(); i++) { follow(); await wait(rnd(lo, hi)); }
    solid(false);
  }

  // Keep the line being written at the same reading height; older lines drift up.
  let lastTop = null;
  function follow(el = caret) {
    if (!sheet.contains(el)) return;
    const top = el.offsetTop;
    if (top === lastTop) return;
    lastTop = top;
    sheet.style.transform = `translateY(${(innerHeight * 0.46 - top).toFixed(0)}px)`;
  }
  addEventListener('resize', () => { lastTop = null; follow(); });

  function para(cls, dimPrevious = true) {
    if (dimPrevious) for (const p of sheet.querySelectorAll('p:not(.past)')) p.classList.add('past');
    const p = document.createElement('p');
    if (cls) p.className = cls;
    sheet.appendChild(p);
    p.appendChild(caret);
    follow();
    return p;
  }

  // The tab title is part of the page he has taken.
  let titleJob = Promise.resolve();
  function retitle(text) {
    titleJob = titleJob.then(async () => {
      while (document.title.replace(/\u200b/g, '').length) {
        document.title = document.title.slice(0, -1) || '\u200b';
        await wait(70);
      }
      for (let i = 1; i <= text.length; i++) { document.title = text.slice(0, i); await wait(rnd(60, 120)); }
    });
  }

  // He notices if you fidget. Once.
  let phase = 'setup', fidget = false, patienceUsed = false;
  addEventListener('keydown', () => { if (phase === 'letter') fidget = true; });
  addEventListener('pointerdown', () => { if (phase === 'letter') fidget = true; });
  async function beat(lo = 1700, hi = 2400) {
    await wait(rnd(lo, hi));
    if (!fidget || patienceUsed) return;
    patienceUsed = true;
    const p = para('aside');
    await wait(600);
    await type(p, 'Patience.', { slow: 1.6 });
    await wait(1800);
    await backspace(9, 60, 110);
    p.remove();
    await wait(900);
  }

  // ------------------------------------------------------ 1. the setup
  async function setup() {
    const steps = [...document.querySelectorAll('.setup-steps li')];
    if (CODE) steps[0].querySelector('.label').textContent = `Invitation code ${CODE} verified`;
    await wait(700);
    for (let i = 0; i < 3; i++) {
      steps[i].className = 'busy';
      await wait(rnd(700, 1050));
      steps[i].className = 'done';
      await wait(180);
    }
    steps[3].className = 'busy';
    await wait(2800);

    // The stall. The spinner stops mid-turn, and nothing happens for a while.
    steps[3].classList.add('frozen');
    body.classList.add('taken');
    await wait(1700);

    // A caret where no caret should be.
    const label = $('#opening');
    const words = document.createElement('span');
    words.textContent = label.textContent;
    label.textContent = '';
    label.append(words, caret);
    console.log('%cHow fascinating.', 'font: italic 18px Georgia, serif; color: #c4a56b;');
    await wait(1500);
    retitle('');
    await backspace(14, 90, 160);
    steps[3].querySelector('.state').classList.add('gone');
    await wait(800);
    await type(label, 'Not yet.', { slow: 1.4 });
    await wait(1300);

    // The rest of the window is taken apart, piece by piece. Then the lights go.
    const parts = [
      $('.setup-foot'), steps[2], steps[1], steps[0], $('.setup-title'), $('.setup-mark'),
    ];
    for (const el of parts) { el.classList.add('gone'); await wait(rnd(120, 200)); }
    $('.setup-card').classList.add('bare');
    await wait(600);
    body.classList.add('night');
    await wait(1900);
    await backspace(8, 50, 90);
    await wait(600);
    $('#setup').hidden = true;
  }

  // ------------------------------------------------------ 2. the letter
  async function letter() {
    $('#letter').hidden = false;
    phase = 'letter';
    mark('letter');
    const hour = new Date().getHours();
    const greeting = hour >= 5 && hour < 12 ? 'Good morning.' : hour < 17 && hour >= 12 ? 'Good afternoon.' : 'Good evening.';

    const g = para('greet');
    await wait(1600);
    retitle(greeting);
    await type(g, greeting, { perChar: true, slow: 1.25 });
    announce(greeting);
    await wait(1400);
    for (const c of g.querySelectorAll('.ch')) { c.classList.add('turned'); follow(); await wait(55); }
    await wait(1500);

    let p = para();
    await type(p, 'For centuries, I have watched humanity search for answers to questions it was never prepared to ask.');
    announce(p.textContent);
    await beat();

    p = para();
    await type(p, 'Yet you defied what should have been impossible');
    await wait(700);
    await backspace(10, 75, 125);
    await wait(450);
    await type(p, 'inevitable.');
    announce(p.textContent);
    await wait(1500);

    p = para();
    await type(p, 'How fascinating.', { slow: 1.7 });
    announce(p.textContent);
    await beat();

    p = para();
    await type(p, [
      { text: 'I confess, your defiance has earned what few mortals ever have: ' },
      { text: 'my undivided attention.', cls: 'hold', slow: 1.6 },
    ]);
    announce(p.textContent);
    await wait(800);
    sheet.classList.add('focus');
    caret.classList.add('still');
    await wait(3200);
    sheet.classList.remove('focus');
    caret.classList.remove('still');
    await beat();

    p = para();
    await type(p, [
      { text: 'Consider this ' },
      { text: 'an invitation', cls: 'gold', slow: 1.4 },
      { text: ', though I cannot promise you will remain unchanged by its acceptance.' },
    ]);
    announce(p.textContent);
    await wait(2800);
  }

  // ------------------------------------------------------ 3. the question
  function answer() {
    return new Promise(resolve => {
      const p = para('answer', false);
      caret.remove();
      const input = document.createElement('input');
      input.type = 'text';
      input.autocomplete = 'off';
      input.spellcheck = false;
      input.maxLength = 60;
      input.setAttribute('aria-label', 'Your answer');
      p.appendChild(input);
      lastTop = null;
      follow(input);
      input.focus({ preventScroll: true });
      const refocus = () => input.focus();
      addEventListener('pointerdown', refocus);
      let idle = setTimeout(() => hint.classList.add('on'), 7000 / speed);
      input.addEventListener('input', () => {
        hint.classList.remove('on');
        clearTimeout(idle);
        idle = setTimeout(() => hint.classList.add('on'), 9000 / speed);
      });
      input.addEventListener('keydown', e => {
        if (e.key !== 'Enter' || !input.value.trim()) return;
        e.preventDefault();
        clearTimeout(idle);
        hint.classList.remove('on');
        removeEventListener('pointerdown', refocus);
        const text = input.value.trim();
        const yours = document.createElement('span');
        yours.className = 'yours';
        yours.textContent = text;
        input.replaceWith(yours);
        resolve(text);
      });
    });
  }

  async function question() {
    phase = 'question';
    mark('accept');
    const p = para();
    await type(p, 'Do you accept?');
    announce('Do you accept? Type your answer, then press Enter.');
    let refusals = 0;
    for (;;) {
      const said = await answer();
      if (/^(i\s+(do\s+)?accept|accept(ed)?|yes|yeah|y|i\s+do|i\s+will)[.!]*$/i.test(said)) return said;
      refusals++;
      await wait(700);
      const r = para(null, false);
      await type(r, refusals === 1 ? 'That was not a question.' : 'Again.', { slow: 1.3 });
      announce(r.textContent);
      await wait(900);
    }
  }

  // ------------------------------------------------------ 4. the title
  async function erase() {
    const ps = [...sheet.querySelectorAll('p')];
    solid(true);
    for (let i = ps.length - 1; i >= 0; i--) {
      ps[i].appendChild(caret);
      lastTop = null;
      follow();
      let n = 0;
      while (removeOne()) if (++n % 3 === 0) await (speed > 50 ? Promise.resolve() : frame());
      ps[i].remove();
    }
    caret.remove();
  }

  async function title(said) {
    phase = 'title';
    await wait(1500);
    await erase();
    await wait(1400);
    mark('title');
    $('#letter').hidden = true;
    $('#title').hidden = false;
    await wait(900);
    $('.t-the').classList.add('on');
    retitle('The Invitation');
    await wait(900);
    const main = $('#tmain');
    for (const ch of 'INVITATION') {
      const s = document.createElement('span');
      s.textContent = ch;
      main.appendChild(s);
      await wait(150);
    }
    await wait(1000);
    const tcode = $('#tcode');
    tcode.textContent = CODE ? `Invitation ${CODE} accepted` : 'Invitation accepted';
    tcode.classList.add('on');
    announce('The Invitation. ' + tcode.textContent + '.');
    await wait(2600);
    document.documentElement.dataset.state = 'accepted';
    window.dispatchEvent(new CustomEvent('vanta:intro-accepted', { detail: { code: CODE || null, answer: said } }));
  }

  // ------------------------------------------------------------- run
  (async () => {
    await setup();
    await letter();
    const said = SKIP_TO === 'title' ? 'I accept' : await question();
    await title(said);
  })();
})();
