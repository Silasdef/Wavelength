import {
  closestCenter, DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, useSensor, useSensors,
  type DragEndEvent, type DragStartEvent,
} from '@dnd-kit/core';
import { restrictToVerticalAxis, restrictToWindowEdges } from '@dnd-kit/modifiers';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useEffect, useMemo, useState } from 'react';
import type { PrivateState, PublicCard, PublicPlayer, PublicRoomState } from '../../../shared/types.ts';
import { Avatar, HostSkip, NoteBadge, ThemeCard } from '../components/common.tsx';
import { playerColor, useFlip, vibrate } from '../lib/ui.ts';
import { actions } from '../net/store.ts';

interface CardViewProps {
  card: PublicCard;
  index: number;
  total: number;
  author?: PublicPlayer;
  holder?: PublicPlayer;
  myNote: number | null;
  overlay?: boolean;
}

function CardView({ card, index, total, author, holder, myNote, overlay }: CardViewProps) {
  const mine = myNote !== null;
  return (
    <div
      className={`rank-card ${mine ? 'mine' : ''} ${holder ? 'held' : ''} ${overlay ? 'overlay' : ''}`}
      style={holder ? ({ '--holder': playerColor(holder.color) } as React.CSSProperties) : undefined}
    >
      <span className="rank-pos">{index + 1}</span>
      <div className="rank-body">
        <span className="rank-text">{card.text}</span>
        {author && (
          <span className="rank-author">
            <Avatar player={author} size={18} /> {author.name}
          </span>
        )}
      </div>
      {mine && <NoteBadge note={myNote} size="sm" />}
      {holder && <span className="holder-tag">✋ {holder.name}</span>}
      {!overlay && (
        <div
          className="rank-arrows"
          onPointerDown={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.stopPropagation()}
          onTouchStart={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
        >
          <button aria-label="Monter" disabled={index === 0} onClick={() => actions.move(card.id, index - 1)}>▲</button>
          <button aria-label="Descendre" disabled={index === total - 1} onClick={() => actions.move(card.id, index + 1)}>▼</button>
        </div>
      )}
      <span className="grip" aria-hidden>⋮⋮</span>
    </div>
  );
}

function SortableCard(props: CardViewProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.card.id });
  return (
    <div
      ref={setNodeRef}
      data-flip={props.card.id}
      className={`sortable ${isDragging ? 'dragging' : ''}`}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
    >
      <CardView {...props} />
    </div>
  );
}

export function Ranking({ room, me }: { room: PublicRoomState; me: PrivateState }) {
  const round = room.round!;
  const [order, setOrder] = useState(round.order);
  const [active, setActive] = useState<string | null>(null);

  // Synchronisation avec l'ordre serveur, sauf pendant notre propre glisser-déposer
  const serverKey = round.order.join(',');
  useEffect(() => {
    if (!active) setOrder(round.order);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverKey, active]);

  const flipRef = useFlip<HTMLDivElement>([active ? '' : order.join(',')]);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const cards = useMemo(() => new Map(round.cards.map((c) => [c.id, c])), [round.cards]);
  const players = useMemo(() => new Map(room.players.map((p) => [p.id, p])), [room.players]);
  const meP = players.get(me.playerId);
  const connected = room.players.filter((p) => p.connected);
  const agreedCount = connected.filter((p) => p.agreed).length;

  const onStart = (e: DragStartEvent) => {
    setActive(String(e.active.id));
    actions.drag(String(e.active.id));
    vibrate(10);
  };
  const onEnd = (e: DragEndEvent) => {
    const id = String(e.active.id);
    setActive(null);
    if (e.over && e.over.id !== id) {
      const to = order.indexOf(String(e.over.id));
      setOrder((o) => arrayMove(o, o.indexOf(id), to));
      actions.move(id, to);
    } else {
      actions.drag(null);
    }
  };

  const props = (id: string, i: number): CardViewProps => {
    const card = cards.get(id)!;
    const holderId = round.dragging[id];
    return {
      card,
      index: i,
      total: order.length,
      author: players.get(card.authorId),
      holder: holderId && holderId !== me.playerId ? players.get(holderId) : undefined,
      myNote: card.authorId === me.playerId ? me.note : null,
    };
  };

  return (
    <div className="screen ranking">
      <ThemeCard theme={round.theme} compact />
      <p className="muted small center">Glissez les cartes pour les classer de la plus petite à la plus grande note. Tout le monde voit les déplacements en direct.</p>

      <div className="rank-axis top"><b>0</b> {round.theme.low}</div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToWindowEdges]}
        onDragStart={onStart}
        onDragEnd={onEnd}
        onDragCancel={() => { setActive(null); actions.drag(null); }}
      >
        <SortableContext items={order} strategy={verticalListSortingStrategy}>
          <div className="rank-list" ref={flipRef}>
            {order.filter((id) => cards.has(id)).map((id, i) => <SortableCard key={id} {...props(id, i)} />)}
          </div>
        </SortableContext>
        <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' }}>
          {active && cards.has(active) ? <CardView {...props(active, order.indexOf(active))} overlay /> : null}
        </DragOverlay>
      </DndContext>
      <div className="rank-axis bottom"><b>100</b> {round.theme.high}</div>

      <div className="agree-bar panel">
        <div className="agree-avatars">
          {connected.map((p) => (
            <span key={p.id} className={`agree-avatar ${p.agreed ? 'yes' : ''}`} title={`${p.name}${p.agreed ? ' est d’accord' : ''}`}>
              <Avatar player={p} size={28} />
            </span>
          ))}
          <span className="muted small">{agreedCount}/{connected.length} d'accord</span>
        </div>
        {meP?.agreed ? (
          <button className="btn btn-success btn-lg" onClick={() => actions.agree(false)}>✓ D'accord — annuler</button>
        ) : (
          <button className="btn btn-primary btn-lg" onClick={() => { actions.agree(true); vibrate(20); }}>Valider le classement</button>
        )}
        <p className="muted small">La révélation commence quand tout le monde valide. Tout déplacement annule les validations.</p>
        <HostSkip label="Révéler maintenant" />
      </div>
    </div>
  );
}
