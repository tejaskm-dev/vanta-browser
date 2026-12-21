import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Burst } from './Bits.jsx';

const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastHost({ children }) {
  const [toast, setToast] = useState(null);
  const show = useCallback(msg => setToast({ id: performance.now(), msg }), []);
  useEffect(() => {
    if (!toast) return;
    const h = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(h);
  }, [toast]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toast-zone" aria-live="polite">
        <AnimatePresence>
          {toast && (
            <motion.div key={toast.id} className="toast"
              initial={{ x: 60, opacity: 0, skewX: -12 }} animate={{ x: 0, opacity: 1, skewX: 0 }}
              exit={{ x: 40, opacity: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 30 }}>
              <Burst size={30} points={10} className="toast-burst" />
              <span className="toast-face">{toast.msg}</span>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}
