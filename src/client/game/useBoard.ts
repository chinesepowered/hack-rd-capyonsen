// Board state: who sits where, move count and undo history.

import { useCallback, useMemo, useReducer } from 'react';
import { isGuestId, type GuestId } from '../../shared/cast';
import { buildBoard } from '../../shared/layout';
import type { Puzzle } from '../../shared/solver';
import { wishStatus, type Placement, type WishStatus } from '../../shared/wishes';

type State = {
  placement: Placement;
  history: Placement[];
  moves: number;
  selected: GuestId | null;
};

type Action =
  | { type: 'place'; guest: GuestId; seat: number }
  | { type: 'unseat'; guest: GuestId }
  | { type: 'select'; guest: GuestId | null }
  | { type: 'undo' }
  | { type: 'clear' }
  | { type: 'set'; placement: Placement; countMove: boolean };

function seatedAt(placement: Placement, seat: number): GuestId | undefined {
  for (const [id, s] of Object.entries(placement)) {
    if (s === seat && isGuestId(id)) return id;
  }
  return undefined;
}

export function placeGuest(placement: Placement, guest: GuestId, seat: number): Placement {
  if (placement[guest] === seat) return placement;
  const next: Placement = { ...placement };
  const occupant = seatedAt(placement, seat);
  const from = placement[guest];
  if (occupant && occupant !== guest) {
    if (from === undefined) delete next[occupant];
    else next[occupant] = from;
  }
  next[guest] = seat;
  return next;
}

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'place': {
      const placement = placeGuest(state.placement, action.guest, action.seat);
      if (placement === state.placement) return { ...state, selected: null };
      return {
        placement,
        history: [...state.history, state.placement].slice(-200),
        moves: state.moves + 1,
        selected: null,
      };
    }
    case 'unseat': {
      if (state.placement[action.guest] === undefined) return { ...state, selected: null };
      const placement = { ...state.placement };
      delete placement[action.guest];
      return {
        placement,
        history: [...state.history, state.placement].slice(-200),
        moves: state.moves + 1,
        selected: null,
      };
    }
    case 'select':
      return { ...state, selected: action.guest };
    case 'undo': {
      const previous = state.history[state.history.length - 1];
      if (!previous) return state;
      return { ...state, placement: previous, history: state.history.slice(0, -1), selected: null };
    }
    case 'clear':
      if (Object.keys(state.placement).length === 0) return state;
      return {
        placement: {},
        history: [...state.history, state.placement].slice(-200),
        moves: state.moves + 1,
        selected: null,
      };
    case 'set':
      return {
        placement: action.placement,
        history: action.countMove ? [...state.history, state.placement].slice(-200) : state.history,
        moves: state.moves + (action.countMove ? 1 : 0),
        selected: null,
      };
  }
}

export type BoardApi = ReturnType<typeof useBoard>;

export function useBoard(puzzle: Puzzle, initial?: { placement: Placement; moves: number }) {
  const [state, dispatch] = useReducer(reducer, {
    placement: initial?.placement ?? {},
    history: [],
    moves: initial?.moves ?? 0,
    selected: null,
  });
  const board = useMemo(() => buildBoard(puzzle.layout), [puzzle.layout]);
  const statuses: WishStatus[] = useMemo(
    () => puzzle.wishes.map((w) => wishStatus(w, { board, guests: puzzle.guests, placement: state.placement })),
    [puzzle, board, state.placement]
  );
  const seatedCount = puzzle.guests.filter((g) => state.placement[g] !== undefined).length;
  const solved = seatedCount === puzzle.guests.length && statuses.every((s) => s === 'ok');

  const occupantOf = useCallback((seat: number) => seatedAt(state.placement, seat), [state.placement]);

  return {
    board,
    placement: state.placement,
    moves: state.moves,
    selected: state.selected,
    canUndo: state.history.length > 0,
    statuses,
    seatedCount,
    solved,
    occupantOf,
    place: (guest: GuestId, seat: number) => dispatch({ type: 'place', guest, seat }),
    unseat: (guest: GuestId) => dispatch({ type: 'unseat', guest }),
    select: (guest: GuestId | null) => dispatch({ type: 'select', guest }),
    undo: () => dispatch({ type: 'undo' }),
    clear: () => dispatch({ type: 'clear' }),
    set: (placement: Placement, countMove: boolean) => dispatch({ type: 'set', placement, countMove }),
  };
}
