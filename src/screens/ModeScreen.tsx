import { motion } from 'motion/react';
import { ScreenHeader } from './ScreenHeader.tsx';

interface ModeScreenProps {
  onLocal: () => void;
  onOnline: () => void;
  onBack: () => void;
}

const MODES = [
  {
    id: 'local',
    icon: '🛋️',
    title: 'Sur cet écran',
    text: 'Un seul appareil qui passe de main en main. Idéal pour une soirée sur le canapé.',
    tags: ['2 à 12 joueurs', 'Hors ligne'],
  },
  {
    id: 'online',
    icon: '🌐',
    title: 'En ligne',
    text: 'Chacun sur son téléphone ou son ordinateur. Créez un salon et partagez le code.',
    tags: ['Temps réel', 'Code de salon'],
  },
] as const;

export function ModeScreen({ onLocal, onOnline, onBack }: ModeScreenProps) {
  return (
    <div className="screen narrow">
      <ScreenHeader title="Choisis ton mode de jeu" onBack={onBack} />
      <div className="mode-grid">
        {MODES.map((m, i) => (
          <motion.button
            key={m.id}
            className="mode-card card"
            onClick={m.id === 'local' ? onLocal : onOnline}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 * i, duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            whileHover={{ y: -4 }}
            whileTap={{ scale: 0.98 }}
          >
            <span className="mode-icon">{m.icon}</span>
            <span className="mode-title">{m.title}</span>
            <span className="mode-text">{m.text}</span>
            <span className="mode-tags">
              {m.tags.map((t) => (
                <span key={t} className="pill">
                  {t}
                </span>
              ))}
            </span>
            <span className="mode-arrow">→</span>
          </motion.button>
        ))}
      </div>
    </div>
  );
}
