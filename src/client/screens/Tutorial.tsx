// First visit: a three-guest spring with one contextual hint at a time.

import { useCallback, useMemo, useState } from 'react';
import type { GuestId } from '../../shared/cast';
import { buildBoard, type PoolId } from '../../shared/layout';
import { TUTORIAL_PUZZLE, TUTORIAL_STEPS } from '../../shared/tutorial';
import type { Placement } from '../../shared/wishes';
import { OnsenMark } from '../art/icons';
import { journey } from '../lib/journey';
import { PlayView } from '../game/PlayView';

type Props = { onDone: () => void; wide: boolean };

export function Tutorial({ onDone, wide }: Props) {
  const [placement, setPlacement] = useState<Placement>({});
  const [finished, setFinished] = useState(false);
  const board = useMemo(() => buildBoard(TUTORIAL_PUZZLE.layout), []);

  const pipSeat = placement['pip'];
  const pipHappy = pipSeat !== undefined && board.seats[pipSeat]?.pool === 'hot';
  const stepIndex = finished ? 2 : pipHappy ? 1 : 0;
  const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];

  const focusGuests = useMemo<ReadonlySet<GuestId> | undefined>(() => {
    if (finished) return undefined;
    return new Set<GuestId>(stepIndex === 0 ? ['pip'] : ['momo', 'kiwi']);
  }, [stepIndex, finished]);
  const focusPools = useMemo<ReadonlySet<PoolId>>(
    () => new Set<PoolId>(finished ? [] : stepIndex === 0 ? ['hot'] : ['little']),
    [stepIndex, finished]
  );

  const onChange = useCallback((p: Placement) => setPlacement(p), []);
  const onSolved = useCallback(() => {
    setFinished(true);
    journey.end(true);
  }, []);

  return (
    <div className="tutorial">
      <PlayView
        puzzle={TUTORIAL_PUZZLE}
        wide={wide}
        onChange={onChange}
        onSolved={onSolved}
        focusGuests={focusGuests}
        focusPools={focusPools}
        coach={
          <div className={`coach${finished ? ' is-done' : ''}`} role="status" aria-live="polite">
            <OnsenMark size={26} />
            <div>
              <p className="coach-step">
                {finished ? 'Welcome to the onsen' : `Quick start ${stepIndex + 1} of 2`}
              </p>
              <p>{step?.text}</p>
              {finished && (
                <button type="button" className="btn btn-primary" onClick={onDone}>
                  Open today's spring
                </button>
              )}
            </div>
            {!finished && (
              <button type="button" className="link-btn coach-skip" onClick={onDone}>
                Skip
              </button>
            )}
          </div>
        }
      />
    </div>
  );
}
