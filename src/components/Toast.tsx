import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';

type Kind = 'info' | 'error' | 'success';
interface ToastItem {
  id: number;
  message: string;
  kind: Kind;
}

const listeners = new Set<(t: ToastItem) => void>();
let seq = 0;

/** Affiche une notification éphémère depuis n'importe où dans l'application. */
export function toast(message: string, kind: Kind = 'info'): void {
  const item = { id: ++seq, message, kind };
  listeners.forEach((l) => l(item));
}

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);
  useEffect(() => {
    const add = (t: ToastItem) => {
      setItems((prev) => [...prev.filter((p) => p.message !== t.message), t].slice(-3));
      setTimeout(() => setItems((prev) => prev.filter((p) => p.id !== t.id)), 3800);
    };
    listeners.add(add);
    return () => void listeners.delete(add);
  }, []);
  return (
    <div className="toaster" aria-live="polite">
      <AnimatePresence>
        {items.map((t) => (
          <motion.div
            key={t.id}
            className={`toast is-${t.kind}`}
            layout
            initial={{ opacity: 0, y: 20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.95 }}
          >
            {t.message}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
