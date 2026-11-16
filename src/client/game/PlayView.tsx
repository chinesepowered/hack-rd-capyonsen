// One spring being played: the board, the wishes and the controls. Used for
// the daily spring, the tutorial and community springs.

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { showToast } from '@devvit/web/client';
import { guestById, type GuestId } from '../../shared/cast';
import { HINT_KINDS, type HintKind, type HintResult } from '../../shared/hints';
import { POOL_NAME, type PoolId } from '../../shared/layout';
import { MAX_HINTS } from '../../shared/scoring';
import type { Puzzle } from '../../shared/solver';
import { wishGuests, wishPools, wishText, type Placement } from '../../shared/wishes';
import { ClearIcon, LanternIcon, UndoIcon } from '../art/icons';
import { useElementSize, useReducedMotion } from '../lib/hooks';
import { journey } from '../lib/journey';
import { chime } from '../lib/sound';
import { Board } from './Board';
import { measure } from './geometry';
import { useBoard } from './useBoard';
import { WishList } from './WishList';

export type SolvedInfo = { placement: Placement; moves: number; hintsUsed: HintKind[] };

type Props = {
  puzzle: Puzzle;
  initial?: { placement: Placement; moves: number } | undefined;
  /** Already solved: show the happy board, no input. */
  locked?: boolean;
  hintsUsed?: HintKind[];
  hints?: ((kind: HintKind, placement: Placement) => Promise<{ hint: HintResult; hintsUsed: HintKind[] }>) | undefined;
  onChange?: (placement: Placement, moves: number) => void;
  onSolved: (info: SolvedInfo) => void;
  coach?: ReactNode;
  focusGuests?: ReadonlySet<GuestId> | undefined;
  focusPools?: ReadonlySet<PoolId> | undefined;
  wide: boolean;
};

/** Vertical space in the narrow layout besides the board and the wish rows: padding, gaps, the wish panel's head and the controls. */
const SIDE_CHROME = 18 + 8 + 41 + 8 + 50;
/** One 44 px wish row with its gap, plus a little for wishes that wrap to two lines. */
const WISH_ROW = 48;

const HINT_LABELS: Record<HintKind, { title: string; detail: string }> = {
  wish: { title: 'Spot a problem', detail: 'Shows one wish that cannot come true' },
  pool: { title: 'Which pool?', detail: 'Names the pool for one guest' },
  seat: { title: 'Seat a guest', detail: 'Puts one guest in the right seat' },
};

export function PlayView(props: Props) {
  const { puzzle, initial, locked = false, hints, onChange, onSolved, coach, focusGuests, focusPools, wide } = props;
  const api = useBoard(puzzle, initial);
  const [boxRef, box] = useElementSize<HTMLDivElement>();
  const [playRef, play] = useElementSize<HTMLDivElement>();
  const [activeWish, setActiveWish] = useState<number | null>(null);
  const [flaggedWish, setFlaggedWish] = useState<number | null>(null);
  const [hintGlow, setHintGlow] = useState<{ guests: GuestId[]; pools: PoolId[]; seat: number | null } | null>(null);
  const [hintsUsed, setHintsUsed] = useState<HintKind[]>(props.hintsUsed ?? []);
  const [hintMenu, setHintMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const reported = useRef(false);
  const reducedMotion = useReducedMotion();
  const [celebrate, setCelebrate] = useState(false);

  // The board never gets less height than it needs with 44 px seats, so on a short screen the
  // wish list scrolls inside its panel instead of the board running into it.
  const minBoard = useMemo(
    () => (wide || box.width <= 0 ? 0 : Math.ceil(measure(puzzle.layout, puzzle.guests.length, box.width, 0).total)),
    [wide, box.width, puzzle.layout, puzzle.guests.length]
  );
  const twoColumns = !wide && minBoard > 0 && minBoard + SIDE_CHROME + puzzle.wishes.length * WISH_ROW > play.height;

  useEffect(() => {
    if (!locked) onChange?.(api.placement, api.moves);
  }, [api.placement, api.moves, onChange, locked]);

  useEffect(() => {
    if (locked || !api.solved || reported.current) return;
    reported.current = true;
    setCelebrate(true);
    chime();
    const info = { placement: api.placement, moves: api.moves, hintsUsed };
    const t = window.setTimeout(() => onSolved(info), reducedMotion ? 150 : 1500);
    return () => window.clearTimeout(t);
  }, [api.solved, api.placement, api.moves, hintsUsed, locked, onSolved, reducedMotion]);

  const highlightGuests = useMemo(() => {
    const set = new Set<GuestId>();
    const wish = activeWish !== null ? puzzle.wishes[activeWish] : undefined;
    if (wish) for (const g of wishGuests(wish, puzzle.guests)) set.add(g);
    for (const g of hintGlow?.guests ?? []) set.add(g);
    return set;
  }, [activeWish, hintGlow, puzzle]);

  const highlightPools = useMemo(() => {
    const set = new Set<PoolId>();
    const wish = activeWish !== null ? puzzle.wishes[activeWish] : undefined;
    if (wish) for (const p of wishPools(wish)) set.add(p);
    for (const p of hintGlow?.pools ?? []) set.add(p);
    for (const p of focusPools ?? []) set.add(p);
    return set;
  }, [activeWish, hintGlow, puzzle, focusPools]);

  const onMove = (): void => {
    setFlaggedWish(null);
    setHintGlow(null);
    const seated = puzzle.guests.filter((g) => api.placement[g] !== undefined).length;
    journey.start();
    journey.progress(Math.min(1, (seated + 1) / puzzle.guests.length), 'guest_seated');
  };

  const takeHint = async (kind: HintKind): Promise<void> => {
    if (!hints || busy) return;
    setHintMenu(false);
    setBusy(true);
    try {
      const res = await hints(kind, api.placement);
      setHintsUsed(res.hintsUsed);
      journey.interaction('hint', kind);
      const hint = res.hint;
      if (hint.kind === 'wish') {
        const w = puzzle.wishes[hint.wish];
        setFlaggedWish(hint.wish);
        setActiveWish(hint.wish);
        showToast(
          hint.reason === 'broken'
            ? `This wish is broken: ${w ? wishText(w) : ''}`
            : `This wish can no longer come true: ${w ? wishText(w) : ''}`
        );
      } else if (hint.kind === 'misplaced') {
        setHintGlow({ guests: [hint.guest], pools: [], seat: null });
        showToast(`${guestById(hint.guest).name} can't stay in that seat.`);
      } else if (hint.kind === 'pool') {
        setHintGlow({ guests: [hint.guest], pools: [hint.pool], seat: null });
        showToast(`${guestById(hint.guest).name} belongs in the ${POOL_NAME[hint.pool]}.`);
      } else if (hint.kind === 'seat') {
        api.place(hint.guest, hint.seat);
        setHintGlow({ guests: [hint.guest], pools: [], seat: hint.seat });
        showToast(`${guestById(hint.guest).name} settles into the right seat.`);
      } else {
        showToast('So far, so good. Nobody is in the wrong place.');
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'The hint lantern flickered out.');
    } finally {
      setBusy(false);
    }
  };

  const hintsLeft = MAX_HINTS - hintsUsed.length;

  const controls = !locked && (
    <div className="controls" role="toolbar" aria-label="Board controls">
      <button
        type="button"
        className="ctl"
        disabled={!api.canUndo}
        onClick={() => {
          api.undo();
          journey.interaction('undo');
        }}
      >
        <UndoIcon /> <span>Undo</span>
      </button>
      <button
        type="button"
        className="ctl"
        disabled={api.seatedCount === 0}
        onClick={() => {
          api.clear();
          journey.interaction('clear');
        }}
      >
        <ClearIcon /> <span>Clear</span>
      </button>
      {hints && (
        <div className="hint-wrap">
          <button
            type="button"
            className="ctl ctl-hint"
            aria-haspopup="menu"
            aria-expanded={hintMenu}
            disabled={hintsLeft <= 0 || busy}
            onClick={() => setHintMenu((v) => !v)}
          >
            <LanternIcon /> <span>Hint</span>
            <span className="hint-count" aria-label={`${hintsLeft} hints left`}>
              {hintsLeft}
            </span>
          </button>
          {hintMenu && (
            <div className="hint-menu" role="menu" aria-label="Hints">
              <p className="hint-menu-note">Each hint costs points. You get three, one of each.</p>
              {HINT_KINDS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  role="menuitem"
                  className="hint-option"
                  disabled={hintsUsed.includes(kind)}
                  onClick={() => void takeHint(kind)}
                >
                  <strong>{HINT_LABELS[kind].title}</strong>
                  <span>{hintsUsed.includes(kind) ? 'Used' : HINT_LABELS[kind].detail}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className={`play${wide ? ' is-wide' : ''}${celebrate ? ' is-celebrating' : ''}`} ref={playRef}>
      <div className="board-area" ref={boxRef} style={minBoard ? { minHeight: minBoard } : undefined}>
        {box.width > 0 && (
          <Board
            puzzle={puzzle}
            api={api}
            width={box.width}
            height={box.height}
            interactive={!locked && !celebrate}
            happy={locked || celebrate}
            highlightGuests={highlightGuests}
            highlightPools={highlightPools}
            pulseSeat={hintGlow?.seat ?? null}
            focusGuests={focusGuests}
            onMove={onMove}
          />
        )}
        {celebrate && !reducedMotion && (
          <div className="burst" aria-hidden="true">
            {Array.from({ length: 9 }, (_, i) => (
              <span key={i} style={{ left: `${8 + i * 10.5}%`, animationDelay: `${(i % 4) * 0.12}s` }} />
            ))}
          </div>
        )}
      </div>
      <div className="side">
        {coach}
        <WishList
          wishes={puzzle.wishes}
          statuses={api.statuses}
          active={activeWish}
          flagged={flaggedWish}
          columns={twoColumns ? 2 : 1}
          onToggle={(i) => {
            setActiveWish((cur) => (cur === i ? null : i));
            setHintGlow(null);
          }}
        />
        {controls}
      </div>
    </div>
  );
}
