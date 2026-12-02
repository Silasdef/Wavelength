import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { MAX_CHAT_LENGTH, type ChatMessage } from '../../../shared/protocol.ts';
import './Chat.css';

interface ChatProps {
  messages: ChatMessage[];
  myId: string;
  onSend: (text: string) => Promise<boolean>;
  /** Rappel affiché au-dessus du champ (ex. : le donneur d'indice ne doit rien dévoiler). */
  notice?: string | null;
  /** Quand cette valeur change (nouvelle phase), le chat se referme sur mobile pour libérer l'écran. */
  phase?: string;
}

const QUICK = ['😂', '🔥', '🤔', '😱', '👏', 'GG'];

function time(ts: number): string {
  return new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function Chat({ messages, myId, onSend, notice, phase }: ChatProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [seen, setSeen] = useState(messages.length);
  const [preview, setPreview] = useState<ChatMessage | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastId = useRef(messages.at(-1)?.id);

  // Non lus : uniquement les messages des autres joueurs (pas les messages système ni les siens).
  const unread = open ? 0 : messages.slice(seen).filter((m) => m.playerId !== null && m.playerId !== myId).length;

  useEffect(() => {
    if (window.matchMedia('(max-width: 640px)').matches) setOpen(false);
  }, [phase]);

  // Nouveau message : aperçu si le chat est fermé.
  useEffect(() => {
    const last = messages.at(-1);
    if (!last || last.id === lastId.current) return;
    lastId.current = last.id;
    if (open || last.playerId === myId || last.playerId === null) return;
    setPreview(last);
    const t = setTimeout(() => setPreview(null), 4000);
    return () => clearTimeout(t);
  }, [messages, open, myId]);

  useEffect(() => {
    if (open) {
      setSeen(messages.length);
      setPreview(null);
    }
  }, [open, messages.length]);

  // Historique remplacé (nouveau salon) : on recale le compteur.
  useEffect(() => {
    if (messages.length < seen) setSeen(messages.length);
  }, [messages.length, seen]);

  // Défilement automatique vers le dernier message.
  useLayoutEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, open]);

  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    if (await onSend(clean)) setDraft((d) => (d.trim() === clean ? '' : d));
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void send(draft);
  };

  return (
    <>
      <AnimatePresence>
        {preview && !open && (
          <motion.button
            key={preview.id}
            className="chat-preview"
            onClick={() => setOpen(true)}
            initial={{ opacity: 0, y: 10, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6 }}
          >
            <strong style={{ color: preview.color }}>{preview.name}</strong> {preview.text}
          </motion.button>
        )}
      </AnimatePresence>

      <button
        className={`chat-fab${open ? ' is-open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={open ? 'Fermer le chat' : 'Ouvrir le chat'}
        aria-expanded={open}
      >
        {open ? '✕' : '💬'}
        {unread > 0 && <span className="chat-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <motion.section
            className="chat-panel card"
            aria-label="Chat du salon"
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
          >
            <header className="chat-header">
              <h3>Chat</h3>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Fermer le chat">
                ✕
              </button>
            </header>

            <div className="chat-list" ref={listRef}>
              {messages.length === 0 && <p className="chat-empty">Aucun message. Lance la discussion ! 👋</p>}
              {messages.map((m, i) => {
                if (m.playerId === null)
                  return (
                    <p key={m.id} className="chat-system">
                      {m.text}
                    </p>
                  );
                const mine = m.playerId === myId;
                const prev = messages[i - 1];
                const grouped = prev?.playerId === m.playerId && m.ts - prev.ts < 60_000;
                return (
                  <div key={m.id} className={`chat-msg${mine ? ' is-mine' : ''}${grouped ? ' is-grouped' : ''}`}>
                    {!grouped && (
                      <span className="chat-meta">
                        {!mine && <strong style={{ color: m.color }}>{m.name}</strong>}
                        <time>{time(m.ts)}</time>
                      </span>
                    )}
                    <span className="chat-bubble" style={mine ? undefined : { borderColor: `${m.color}55` }}>
                      {m.text}
                    </span>
                  </div>
                );
              })}
            </div>

            {notice && <p className="chat-notice">{notice}</p>}

            <div className="chat-quick">
              {QUICK.map((q) => (
                <button key={q} onClick={() => void send(q)} aria-label={`Envoyer ${q}`}>
                  {q}
                </button>
              ))}
            </div>

            <form className="chat-form" onSubmit={submit}>
              <input
                ref={inputRef}
                className="input"
                value={draft}
                maxLength={MAX_CHAT_LENGTH}
                placeholder="Écris un message…"
                aria-label="Message"
                autoComplete="off"
                onChange={(e) => setDraft(e.target.value)}
              />
              <button type="submit" className="chat-send" disabled={!draft.trim()} aria-label="Envoyer">
                ➤
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>
    </>
  );
}
