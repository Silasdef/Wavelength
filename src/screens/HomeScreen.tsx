import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { GAME_NAME } from '../../shared/constants.ts';
import { Button } from '../components/Button.tsx';
import { Dial } from '../components/Dial/Dial.tsx';
import { LogoMark } from '../components/Logo.tsx';
import { Modal } from '../components/Modal.tsx';
import { Rules } from '../components/Rules.tsx';

interface HomeScreenProps {
  onPlay: () => void;
  onResume?: () => void;
}

const DEMO_STOPS = [30, 78, 61, 70, 45, 73];

export function HomeScreen({ onPlay, onResume }: HomeScreenProps) {
  const [rulesOpen, setRulesOpen] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setStep((s) => (s + 1) % DEMO_STOPS.length), 1800);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="screen home">
      <motion.div
        className="home-hero"
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
      >
        <div className="home-badge">
          <LogoMark size={22} /> Jeu d’intuition entre amis
        </div>
        <h1 className="home-title">{GAME_NAME}</h1>
        <p className="home-tagline">
          Un thème, deux extrêmes, une cible cachée.
          <br />
          Trouvez la <span className="gradient-text">bonne fréquence</span>.
        </p>
      </motion.div>

      <motion.div
        className="home-dial"
        initial={{ opacity: 0, scale: 0.94 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.8, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
      >
        <Dial leftLabel="Gentil" rightLabel="Méchant" value={DEMO_STOPS[step]} target={72} targetMode="visible" showReadout={false} />
      </motion.div>

      <motion.div
        className="home-actions"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.35 }}
      >
        <Button size="lg" onClick={onPlay} className="btn-play">
          Jouer
        </Button>
        {onResume && (
          <Button size="lg" variant="secondary" onClick={onResume}>
            Reprendre la partie locale
          </Button>
        )}
        <Button variant="ghost" onClick={() => setRulesOpen(true)}>
          Comment jouer ?
        </Button>
      </motion.div>

      <Modal open={rulesOpen} onClose={() => setRulesOpen(false)} title="Comment jouer ?">
        <Rules />
      </Modal>
    </div>
  );
}
