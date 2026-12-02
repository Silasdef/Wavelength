import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { Logo } from '../../components/Logo.tsx';
import { Modal } from '../../components/Modal.tsx';
import { PhaseSteps } from '../../components/PhaseSteps.tsx';
import { Rules } from '../../components/Rules.tsx';
import type { GameController } from '../../game/controller.ts';
import { ConnectionBadge } from '../OnlineEntryScreen.tsx';

export function TopBar({ ctl, isHost }: { ctl: GameController; isHost: boolean }) {
  const { state } = ctl;
  const [open, setOpen] = useState(false);
  const [rules, setRules] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => !menuRef.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [open]);

  const canSkip = isHost && ['prep', 'clue', 'guess'].includes(state.phase);
  const run = (fn: () => void) => () => {
    setOpen(false);
    fn();
  };

  return (
    <header className="topbar">
      <Logo size="sm" />
      <PhaseSteps phase={state.phase} />
      <div className="topbar-right">
        {ctl.roomCode && <span className="pill pill-code" title="Code du salon">{ctl.roomCode}</span>}
        {ctl.connection && ctl.connection !== 'online' && <ConnectionBadge status={ctl.connection} />}
        <div className="menu" ref={menuRef}>
          <button className="icon-btn" aria-label="Menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            ⋯
          </button>
          <AnimatePresence>
            {open && (
              <motion.div
                className="menu-list card"
                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.97 }}
                transition={{ duration: 0.15 }}
              >
                <button onClick={run(() => setRules(true))}>📖 Règles du jeu</button>
                {canSkip && (
                  <button
                    onClick={run(() => {
                      if (confirm('Passer cette manche ? Elle ne comptera pas.')) ctl.dispatch({ type: 'skipRound' });
                    })}
                  >
                    ⏭️ Passer la manche
                  </button>
                )}
                {isHost && (
                  <button
                    onClick={run(() => {
                      if (confirm('Terminer la partie maintenant et afficher le classement ?'))
                        ctl.dispatch({ type: 'endGame' });
                    })}
                  >
                    🏁 Terminer la partie
                  </button>
                )}
                <button
                  className="is-danger"
                  onClick={run(() => {
                    const msg =
                      ctl.mode === 'local'
                        ? 'Revenir à l’accueil ? La partie reste sauvegardée.'
                        : 'Quitter le salon ?';
                    if (confirm(msg)) ctl.quit();
                  })}
                >
                  🚪 {ctl.mode === 'local' ? 'Retour à l’accueil' : 'Quitter le salon'}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <Modal open={rules} onClose={() => setRules(false)} title="Comment jouer ?">
        <Rules />
      </Modal>
    </header>
  );
}
