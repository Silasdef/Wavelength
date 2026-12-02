import { GAME_NAME } from '../../shared/constants.ts';

export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden className="logo-mark">
      <defs>
        <linearGradient id="logo-g" x1="0" x2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#22d3ee" />
        </linearGradient>
      </defs>
      <path d="M8 44a24 24 0 0 1 48 0" fill="none" stroke="url(#logo-g)" strokeWidth="6" strokeLinecap="round" />
      <path d="M32 44 44 22" stroke="#ff4d8d" strokeWidth="4" strokeLinecap="round" />
      <circle cx="32" cy="44" r="5" fill="#fff" />
    </svg>
  );
}

export function Logo({ size = 'md' }: { size?: 'sm' | 'md' }) {
  return (
    <span className={`logo logo-${size}`}>
      <LogoMark size={size === 'sm' ? 28 : 36} />
      <span className="logo-text">{GAME_NAME}</span>
    </span>
  );
}
