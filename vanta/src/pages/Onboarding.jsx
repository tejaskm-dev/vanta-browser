// First run: a red panel on the left that tells the story in pictures, the
// form on the right. Steps change with a slash, not a fade.
import { AnimatePresence, motion } from 'motion/react';
import { Stepper, Stamp } from '../components/Bits.jsx';
import briars from '../assets/ui/onboard/briars.webp';

export const STEPS = ['Invitation', 'You', 'Import', 'Setup'];

const content = {
  initial: { opacity: 0, x: 70, skewX: -6 },
  animate: { opacity: 1, x: 0, skewX: 0, transition: { duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: 0.12 } },
  exit: { opacity: 0, x: -50, skewX: 6, transition: { duration: 0.22, ease: [0.7, 0, 0.84, 0] } },
};
const art = {
  initial: { opacity: 0, scale: 0.86, rotate: 6, y: 30 },
  animate: { opacity: 1, scale: 1, rotate: 0, y: 0, transition: { type: 'spring', stiffness: 260, damping: 22, delay: 0.18 } },
  exit: { opacity: 0, scale: 1.08, rotate: -4, transition: { duration: 0.2 } },
};

export function Onboarding({ step, panel, children }) {
  return (
    <main className="onb">
      <aside className="panel sink" aria-hidden="true">
        <div className="panel-lines" />
        <div className="panel-dots" />
        {/* Thorns creep further up the panel with every step. */}
        <img className="panel-briars r" src={briars} alt="" draggable={false} style={{ '--grow': `${[26, 42, 60, 80][step] ?? 80}%` }} />
        <img className="panel-briars l" src={briars} alt="" draggable={false} style={{ '--grow': `${[0, 22, 40, 58][step] ?? 58}%` }} />
        <AnimatePresence mode="popLayout">
          <motion.span key={step} className="panel-num display"
            initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1, transition: { type: 'spring', stiffness: 300, damping: 26 } }}
            exit={{ y: -60, opacity: 0, transition: { duration: 0.2 } }}>
            0{step + 1}
          </motion.span>
        </AnimatePresence>
        <AnimatePresence mode="wait">
          <motion.div key={step} className="panel-art" variants={art} initial="initial" animate="animate" exit="exit">
            {panel}
          </motion.div>
        </AnimatePresence>
        <Stamp tilt={-5} slam={false} className="panel-stamp">By invitation only</Stamp>
        <span className="panel-slashes">///</span>
      </aside>
      <section className="stage">
        <div className="stage-bg" />
        <AnimatePresence mode="wait">
          <motion.div key={step} className="content" variants={content} initial="initial" animate="animate" exit="exit">
            {children}
          </motion.div>
        </AnimatePresence>
        <div className="stage-foot sink">
          <Stepper step={step} labels={STEPS} />
          <span className="provided">Provided by μLearn</span>
        </div>
      </section>
      <AnimatePresence>
        <motion.div key={step} className="wipe" aria-hidden="true"
          initial={{ x: '-110%' }} animate={{ x: '110%' }} transition={{ duration: 0.62, ease: [0.7, 0, 0.2, 1] }} />
      </AnimatePresence>
    </main>
  );
}
