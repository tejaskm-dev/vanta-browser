// First launch: a slash of red, the V slammed down, the name. Under two seconds.
import { useEffect } from 'react';
import { motion } from 'motion/react';
import { VMark } from './VMark.jsx';

export function Boot({ onDone }) {
  useEffect(() => {
    const h = setTimeout(onDone, 2300);
    const skip = () => onDone();
    window.addEventListener('keydown', skip);
    window.addEventListener('pointerdown', skip);
    return () => {
      clearTimeout(h);
      window.removeEventListener('keydown', skip);
      window.removeEventListener('pointerdown', skip);
    };
  }, [onDone]);
  return (
    <motion.div className="boot" aria-label="VANTA"
      exit={{ clipPath: 'polygon(100% 0, 100% 0, 100% 100%, 100% 100%)', transition: { duration: 0.5, ease: [0.7, 0, 0.2, 1] } }}
      initial={{ clipPath: 'polygon(0 0, 100% 0, 100% 100%, 0 100%)' }}>
      <motion.div className="boot-slash" initial={{ x: '-130%', skewX: -24 }} animate={{ x: '130%' }} transition={{ duration: 0.75, ease: [0.7, 0, 0.2, 1] }} />
      <motion.div className="boot-slab" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ delay: 0.45, duration: 0.45, ease: [0.16, 1, 0.3, 1] }} />
      <motion.div className="boot-mark" initial={{ scale: 2.6, rotate: -24, opacity: 0 }} animate={{ scale: 1, rotate: -6, opacity: 1 }}
        transition={{ delay: 0.35, type: 'spring', stiffness: 560, damping: 20 }}>
        <VMark size={150} paper shadow />
      </motion.div>
      <motion.div className="boot-word display" initial={{ x: 80, opacity: 0, skewX: -14 }} animate={{ x: 0, opacity: 1, skewX: 0 }}
        transition={{ delay: 0.62, type: 'spring', stiffness: 420, damping: 26 }}>VANTA</motion.div>
      <motion.div className="boot-tag" initial={{ opacity: 0, rotate: 0, y: 10 }} animate={{ opacity: 1, rotate: -4, y: 0 }} transition={{ delay: 0.95, duration: 0.3 }}>
        By invitation only
      </motion.div>
    </motion.div>
  );
}
