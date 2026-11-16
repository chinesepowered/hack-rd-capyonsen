// The onsen board: pools with seats, and the deck where guests wait.
// Drag a guest to a seat, or tap a guest and then a seat. Long-press or tap
// shows the guest's tag.

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import { guestById, describeGuest, type GuestId } from '../../shared/cast';
import { POOL_NAME, type PoolId } from '../../shared/layout';
import type { Puzzle } from '../../shared/solver';
import { Capybara } from '../art/Capybara';
import { MoodIcon, PoolIcon } from '../art/icons';
import { PoolTub } from '../art/PoolTub';
import { LABEL_H, measure, POOL_GAP, ROW_GAP } from './geometry';
import type { BoardApi } from './useBoard';
import { plop, tick } from '../lib/sound';

type DragState = {
  guest: GuestId;
  pointerId: number;
  startX: number;
  startY: number;
  x: number;
  y: number;
  active: boolean;
};

type Target = { kind: 'seat'; seat: number } | { kind: 'deck' } | null;

export type BoardProps = {
  puzzle: Puzzle;
  api: BoardApi;
  width: number;
  height: number;
  interactive: boolean;
  happy?: boolean | undefined;
  highlightGuests?: ReadonlySet<GuestId> | undefined;
  highlightPools?: ReadonlySet<PoolId> | undefined;
  pulseSeat?: number | null | undefined;
  focusGuests?: ReadonlySet<GuestId> | undefined;
  minSeat?: number | undefined;
  maxSeat?: number | undefined;
  showDeck?: boolean | undefined;
  /** Name labels and the deck heading (hidden in the inline view). */
  labels?: boolean | undefined;
  onMove?: ((guest: GuestId) => void) | undefined;
};

function targetAt(x: number, y: number): Target {
  for (const el of document.elementsFromPoint(x, y)) {
    if (!(el instanceof HTMLElement)) continue;
    const seatEl = el.closest<HTMLElement>('[data-seat]');
    if (seatEl) {
      const seat = Number(seatEl.dataset['seat']);
      if (Number.isInteger(seat)) return { kind: 'seat', seat };
    }
    if (el.closest('[data-deck]')) return { kind: 'deck' };
  }
  return null;
}

function seatLabel(seat: number, api: BoardApi): string {
  const info = api.board.seats[seat];
  if (!info) return 'Seat';
  const occupant = api.occupantOf(seat);
  const kind = info.kind === 'corner' ? 'corner seat' : 'middle seat';
  return `${POOL_NAME[info.pool]}, ${kind}, ${occupant ? guestById(occupant).name : 'empty'}`;
}

export function Board(props: BoardProps) {
  const {
    puzzle,
    api,
    width,
    height,
    interactive,
    happy = false,
    highlightGuests,
    highlightPools,
    pulseSeat = null,
    focusGuests,
    minSeat,
    maxSeat,
    showDeck = true,
    labels = true,
    onMove,
  } = props;
  const geometry = measure(puzzle.layout, puzzle.guests.length, width, height, {
    ...(minSeat !== undefined ? { minSeat } : {}),
    ...(maxSeat !== undefined ? { maxSeat } : {}),
    deck: showDeck,
    labels,
  });
  const s = geometry.seat;
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hover, setHover] = useState<Target>(null);
  const [tagFor, setTagFor] = useState<GuestId | null>(null);
  const longPress = useRef<number | undefined>(undefined);
  const suppressClick = useRef(false);

  useEffect(() => {
    if (!tagFor) return;
    const t = window.setTimeout(() => setTagFor(null), 4200);
    return () => window.clearTimeout(t);
  }, [tagFor]);

  const commitDrop = (guest: GuestId, target: Target): void => {
    setTagFor(null);
    if (!target) return;
    if (target.kind === 'seat') {
      if (api.placement[guest] !== target.seat) {
        api.place(guest, target.seat);
        plop(1 + (target.seat % 4) * 0.06);
        onMove?.(guest);
      } else {
        api.select(null);
      }
    } else if (api.placement[guest] !== undefined) {
      api.unseat(guest);
      plop(0.7);
      onMove?.(guest);
    }
  };

  const tapGuest = (guest: GuestId): void => {
    if (!interactive) return;
    const selected = api.selected;
    const seat = api.placement[guest];
    if (selected && selected !== guest && seat !== undefined) {
      commitDrop(selected, { kind: 'seat', seat });
      return;
    }
    if (selected === guest) {
      api.select(null);
      setTagFor(null);
      return;
    }
    api.select(guest);
    setTagFor(guest);
    tick();
  };

  const tapSeat = (seat: number): void => {
    if (!interactive) return;
    if (api.selected) commitDrop(api.selected, { kind: 'seat', seat });
  };

  const tapDeck = (): void => {
    if (!interactive || !api.selected) return;
    commitDrop(api.selected, { kind: 'deck' });
  };

  const onPointerDown = (guest: GuestId, e: ReactPointerEvent<HTMLButtonElement>): void => {
    if (!interactive || e.button !== 0) return;
    suppressClick.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDrag({ guest, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY, active: false });
    window.clearTimeout(longPress.current);
    longPress.current = window.setTimeout(() => setTagFor(guest), 450);
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLButtonElement>): void => {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const dist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
    if (!drag.active && dist < 7) return;
    if (!drag.active) {
      window.clearTimeout(longPress.current);
      setTagFor(null);
      api.select(null);
      tick();
    }
    setDrag({ ...drag, x: e.clientX, y: e.clientY, active: true });
    setHover(targetAt(e.clientX, e.clientY));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLButtonElement>): void => {
    window.clearTimeout(longPress.current);
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (drag.active) {
      // The dragged token may be re-mounted in its new seat, in which case no
      // click follows; clear the guard right after this event either way.
      suppressClick.current = true;
      window.setTimeout(() => {
        suppressClick.current = false;
      }, 0);
      commitDrop(drag.guest, targetAt(e.clientX, e.clientY));
    }
    setDrag(null);
    setHover(null);
  };

  const onPointerCancel = (): void => {
    window.clearTimeout(longPress.current);
    setDrag(null);
    setHover(null);
  };

  const token = (guest: GuestId, place: 'seat' | 'deck') => {
    const g = guestById(guest);
    const size = place === 'seat' ? s : geometry.deckSeat;
    const seat = api.placement[guest];
    const where =
      seat === undefined ? 'waiting on the deck' : `in the ${api.board.seats[seat]?.pool ?? ''} pool`;
    const classes = [
      'token',
      place === 'seat' ? 'token-seated' : 'token-deck',
      api.selected === guest ? 'is-selected' : '',
      drag?.active && drag.guest === guest ? 'is-lifted' : '',
      highlightGuests?.has(guest) ? 'is-highlighted' : '',
      focusGuests && !focusGuests.has(guest) ? 'is-dimmed' : '',
      focusGuests?.has(guest) ? 'is-focus' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <button
        key={guest}
        type="button"
        className={classes}
        style={{ width: size, height: place === 'seat' ? size : size + 15 }}
        data-guest={guest}
        aria-pressed={api.selected === guest}
        aria-label={`${describeGuest(g)}. ${where}.`}
        disabled={!interactive}
        onPointerDown={(e) => onPointerDown(guest, e)}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onClick={() => {
          if (suppressClick.current) {
            suppressClick.current = false;
            return;
          }
          // Keyboard presses and plain taps arrive here.
          tapGuest(guest);
        }}
      >
        <span className="token-art" style={{ width: size, height: size }}>
          <Capybara guest={g} expression={happy ? 'happy' : 'auto'} />
          {place === 'seat' && <span className="waterline" />}
          <span className={`mood-badge mood-${g.mood}`} aria-hidden="true">
            <MoodIcon mood={g.mood} size={Math.round(size * 0.22)} />
          </span>
        </span>
        <span className={place === 'seat' ? 'name-pill' : 'name-label'}>{g.name}</span>
      </button>
    );
  };

  const waiting = puzzle.guests.filter((g) => api.placement[g] === undefined);
  const boardStyle: CSSProperties & Record<'--s', string> = { '--s': `${s}px` };
  const dragGuest = drag?.active ? guestById(drag.guest) : null;
  const tagGuest = tagFor ? guestById(tagFor) : null;

  return (
    <div className="board" style={boardStyle} data-seat-size={s}>
      <div className="pools" style={{ rowGap: ROW_GAP }}>
        {geometry.rows.map((row, ri) => (
          <div className="pool-row" key={ri} style={{ columnGap: POOL_GAP }}>
            {row.map((pool) => {
              const lit = highlightPools?.has(pool.spec.id) ?? false;
              return (
                <div
                  key={pool.spec.id}
                  className={`pool pool-${pool.spec.id}${lit ? ' is-highlighted' : ''}`}
                  style={{ width: pool.width }}
                  data-pool={pool.spec.id}
                >
                  <div className="pool-label" style={{ height: LABEL_H }}>
                    <PoolIcon pool={pool.spec.id} /> {POOL_NAME[pool.spec.id]}
                  </div>
                  <div className="pool-body" style={{ width: pool.width, height: pool.height }}>
                    <PoolTub
                      id={pool.spec.id}
                      width={pool.width}
                      height={pool.height}
                      rim={pool.rim}
                      steam={pool.spec.id === 'hot'}
                      floatSpots={pool.floatSpots}
                    />
                    {pool.seats.map((seatBox) => {
                      const occupant = api.occupantOf(seatBox.index);
                      const info = api.board.seats[seatBox.index];
                      const isHover = hover?.kind === 'seat' && hover.seat === seatBox.index;
                      const isPulse = pulseSeat === seatBox.index;
                      return (
                        <div
                          key={seatBox.index}
                          className={`seat seat-${info?.kind ?? 'corner'}${isHover ? ' is-hover' : ''}${isPulse ? ' is-pulse' : ''}${api.selected && !occupant ? ' is-open' : ''}`}
                          data-seat={seatBox.index}
                          style={{ left: seatBox.left, top: seatBox.top, width: s, height: s }}
                        >
                          {occupant ? (
                            token(occupant, 'seat')
                          ) : (
                            <button
                              type="button"
                              className="seat-empty"
                              aria-label={seatLabel(seatBox.index, api)}
                              disabled={!interactive}
                              onClick={() => tapSeat(seatBox.index)}
                            >
                              <span className="seat-stone" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {showDeck && (
        <div
          className={`deck${hover?.kind === 'deck' ? ' is-hover' : ''}`}
          data-deck="true"
          style={{ minHeight: geometry.deckHeight }}
          onClick={(e) => {
            if (e.target === e.currentTarget) tapDeck();
          }}
        >
          <div className="deck-head">
            <span>{waiting.length ? 'Waiting on the deck' : 'Everyone is in the water'}</span>
            {interactive && api.selected && api.placement[api.selected] !== undefined && (
              <button type="button" className="deck-return" onClick={tapDeck}>
                Back to the deck
              </button>
            )}
          </div>
          <div className="deck-guests" style={{ gap: 6 }}>
            {waiting.map((g) => token(g, 'deck'))}
          </div>
        </div>
      )}

      {tagGuest && (
        <div className="guest-tag" role="status">
          <strong>{tagGuest.name}</strong>
          <span className="tag-traits">
            <span className={`swatch towel-${tagGuest.towel}`} aria-hidden="true" />
            {describeGuest(tagGuest).split(': ')[1]}
          </span>
          <em>{tagGuest.quirk}</em>
        </div>
      )}

      {dragGuest && drag && (
        <div className="drag-ghost" style={{ left: drag.x - s / 2, top: drag.y - s * 0.7, width: s, height: s }} aria-hidden="true">
          <Capybara guest={dragGuest} />
        </div>
      )}
    </div>
  );
}
