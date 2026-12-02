import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { PublicPlayer, Theme } from '../../../shared/types.ts';
import { CATEGORIES } from '../../../shared/constants.ts';
import { noteColor, playerColor, useCountdown } from '../lib/ui.ts';
import { actions, useStore } from '../net/store.ts';

export function Avatar({ player, size = 36 }: { player: Pick<PublicPlayer, 'name' | 'color'> & { connected?: boolean }; size?: number }) {
  const initials = player.name.trim().split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <span
      className={`avatar ${player.connected === false ? 'is-off' : ''}`}
      style={{ width: size, height: size, fontSize: size * 0.4, background: playerColor(player.color) }}
      title={player.name}
    >
      {initials}
    </span>
  );
}

export function PlayerChip({ player, status, children }: { player: PublicPlayer; status?: 'done' | 'wait' | 'off' | null; children?: ReactNode }) {
  const me = useStore((s) => s.me?.playerId);
  return (
    <div className={`player-chip ${status ?? ''} ${player.connected ? '' : 'off'}`}>
      <Avatar player={player} size={32} />
      <span className="player-name">
        {player.name}
        {player.id === me && <em> (toi)</em>}
      </span>
      {player.isHost && <span className="crown" title="Hôte">👑</span>}
      {!player.connected && <span className="tag tag-off">hors ligne</span>}
      {status === 'done' && <span className="status-dot done">✓</span>}
      {status === 'wait' && <span className="status-dot wait"><i /><i /><i /></span>}
      {children}
    </div>
  );
}

export function ThemeCard({ theme, compact = false }: { theme: Theme; compact?: boolean }) {
  const cat = CATEGORIES.find((c) => c.id === theme.category);
  return (
    <div className={`theme-card ${compact ? 'compact' : ''}`}>
      <div className="theme-cat">{cat?.emoji} {cat?.label}</div>
      <h2 className="theme-title">{theme.title}</h2>
      <Scale low={theme.low} high={theme.high} />
    </div>
  );
}

export function Scale({ low, high, marker }: { low: string; high: string; marker?: number }) {
  return (
    <div className="scale">
      <div className="scale-bar">
        {marker !== undefined && (
          <span className="scale-marker" style={{ left: `${marker}%`, background: noteColor(marker) }}>{marker}</span>
        )}
      </div>
      <div className="scale-labels">
        <span><b>0</b> {low}</span>
        <span>{high} <b>100</b></span>
      </div>
    </div>
  );
}

export function NoteBadge({ note, size = 'md', hidden = false }: { note: number | null; size?: 'sm' | 'md' | 'xl'; hidden?: boolean }) {
  const color = note === null || hidden ? 'var(--muted-2)' : noteColor(note);
  return (
    <span className={`note-badge note-${size}`} style={{ '--note': color } as React.CSSProperties}>
      {hidden || note === null ? '?' : note}
    </span>
  );
}

export function Countdown({ deadline }: { deadline: number | null }) {
  const left = useCountdown(deadline);
  if (left === null) return null;
  const urgent = left <= 10;
  return (
    <div className={`countdown ${urgent ? 'urgent' : ''}`}>
      <span className="countdown-icon">⏱</span>
      {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
    </div>
  );
}

export function Toasts() {
  const t = useStore((s) => s.toast);
  if (!t) return null;
  return <div key={t.id} className={`toast toast-${t.kind}`} role="status">{t.text}</div>;
}

export function ConnectionBanner() {
  const status = useStore((s) => s.status);
  if (status === 'online') return null;
  return <div className="conn-banner">{status === 'offline' ? 'Connexion perdue — reconnexion…' : 'Connexion au serveur…'}</div>;
}

export function HostSkip({ label }: { label: string }) {
  const isHost = useStore((s) => s.room?.players.find((p) => p.id === s.me?.playerId)?.isHost);
  const [confirm, setConfirm] = useState(false);
  if (!isHost) return null;
  return confirm ? (
    <span className="host-skip">
      Sûr ?
      <button className="btn btn-ghost btn-sm" onClick={() => { actions.skip(); setConfirm(false); }}>Oui</button>
      <button className="btn btn-ghost btn-sm" onClick={() => setConfirm(false)}>Non</button>
    </span>
  ) : (
    <button className="btn btn-ghost btn-sm host-skip" onClick={() => setConfirm(true)} title="Réservé à l'hôte">⏭ {label}</button>
  );
}

export function Chat({ className = '' }: { className?: string }) {
  const chat = useStore((s) => s.chat);
  const players = useStore((s) => s.room?.players ?? []);
  const me = useStore((s) => s.me?.playerId);
  const [text, setText] = useState('');
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    list.current?.scrollTo({ top: list.current.scrollHeight, behavior: 'smooth' });
    actions.markRead();
  }, [chat.length]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    actions.chat(text);
    setText('');
  };

  return (
    <div className={`chat ${className}`}>
      <div className="chat-list" ref={list}>
        {chat.length === 0 && <p className="muted small">Discutez ici pour vous mettre d'accord…</p>}
        {chat.map((m) => m.system ? (
          <div key={m.id} className="chat-system">{m.text}</div>
        ) : (
          <div key={m.id} className={`chat-msg ${m.playerId === me ? 'mine' : ''}`}>
            <span className="chat-author" style={{ color: playerColor(players.find((p) => p.id === m.playerId)?.color ?? m.color) }}>{m.name}</span>
            <span className="chat-text">{m.text}</span>
          </div>
        ))}
      </div>
      <form className="chat-form" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message…" maxLength={200} aria-label="Message" />
        <button className="btn btn-primary btn-sm" disabled={!text.trim()}>➤</button>
      </form>
    </div>
  );
}

/** Pluie de confettis plein écran (canvas, sans dépendance) */
export function Confetti({ fire }: { fire: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!fire || !ref.current) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = innerWidth * dpr;
    canvas.height = innerHeight * dpr;
    ctx.scale(dpr, dpr);
    const colors = ['#ff5d73', '#ffb547', '#ffe066', '#5ee6a8', '#3ad1f0', '#a77bff', '#ff7ad9'];
    const parts = Array.from({ length: 160 }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 200,
      y: innerHeight * 0.35,
      vx: (Math.random() - 0.5) * 16,
      vy: -Math.random() * 14 - 4,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      for (const p of parts) {
        p.vy += 0.35; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.cos(p.r * 2));
        ctx.restore();
      }
      if (t - t0 < 4000) raf = requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, innerWidth, innerHeight);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [fire]);
  return <canvas ref={ref} className="confetti" aria-hidden />;
}
