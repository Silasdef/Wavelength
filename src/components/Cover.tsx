import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import type { Player } from '../../shared/types.ts';
import { Avatar } from './Avatar.tsx';
import { Button } from './Button.tsx';

interface CoverProps {
  player?: Player;
  eyebrow?: string;
  title: string;
  text: ReactNode;
  action: string;
  onAction: () => void;
}

/** Écran de passation (mode local) : masque les informations secrètes entre deux joueurs. */
export function Cover({ player, eyebrow, title, text, action, onAction }: CoverProps) {
  return (
    <motion.div
      className="cover card"
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: 0.3 }}
    >
      <div className="cover-icon" aria-hidden>
        {player ? <Avatar player={player} size={72} /> : '🙈'}
      </div>
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 className="cover-title">{title}</h2>
      <p className="cover-text">{text}</p>
      <Button size="lg" onClick={onAction} autoFocus>
        {action}
      </Button>
    </motion.div>
  );
}
