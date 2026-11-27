import type { ReactNode } from 'react';
import { Logo } from '../components/Logo.tsx';

export function ScreenHeader({ title, onBack, right }: { title: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <header className="screen-header">
      <div className="screen-header-top">
        {onBack ? (
          <button className="back-btn" onClick={onBack}>
            ← Retour
          </button>
        ) : (
          <span />
        )}
        <Logo size="sm" />
        <span className="screen-header-right">{right}</span>
      </div>
      <h1 className="screen-title">{title}</h1>
    </header>
  );
}
