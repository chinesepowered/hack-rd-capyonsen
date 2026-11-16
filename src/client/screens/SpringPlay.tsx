// Playing a community spring. Hints are worked out on this device (community
// springs have no leaderboard), and a solve unlocks the steam puff.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { showToast } from '@devvit/web/client';
import type { MeInfo, SpringDetailResponse } from '../../shared/api';
import { computeHint, type HintKind } from '../../shared/hints';
import { formatDuration } from '../../shared/scoring';
import { analyze } from '../../shared/solver';
import type { Placement } from '../../shared/wishes';
import { CheckIcon, OnsenMark, PuffIcon, SteamLevel } from '../art/icons';
import { api } from '../lib/api';
import { useActiveTimer } from '../lib/hooks';
import { journey } from '../lib/journey';
import { puff as puffSound } from '../lib/sound';
import { PlayView, type SolvedInfo } from '../game/PlayView';

type Props = {
  springId: string;
  me: MeInfo;
  wide: boolean;
  onBack: () => void;
  onTimer: (ms: number | null) => void;
  onTitle: (title: string, author: string) => void;
};

export function SpringPlay({ springId, me, wide, onBack, onTimer, onTitle }: Props) {
  const [detail, setDetail] = useState<SpringDetailResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ timeMs: number; moves: number; hints: number } | null>(null);
  const [puffs, setPuffs] = useState(0);
  const [puffed, setPuffed] = useState(false);
  const [puffing, setPuffing] = useState(false);
  const hintsUsed = useRef<HintKind[]>([]);

  useEffect(() => {
    api
      .spring(springId)
      .then((d) => {
        setDetail(d);
        onTitle(d.spring.title, d.spring.author);
        setPuffs(d.spring.puffs);
        setPuffed(d.spring.puffedByMe);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not open that spring.'));
  }, [springId, onTitle]);

  const solution = useMemo(() => (detail ? analyze(detail.puzzle).example : undefined), [detail]);
  const activeMs = useActiveTimer(detail !== null && done === null);
  const msRef = useRef(0);
  useEffect(() => {
    msRef.current = activeMs;
  }, [activeMs]);

  useEffect(() => {
    onTimer(done ? null : activeMs);
  }, [activeMs, done, onTimer]);
  useEffect(() => () => onTimer(null), [onTimer]);

  const hints = useCallback(
    async (kind: HintKind, placement: Placement) => {
      if (!detail || !solution) throw new Error('Spring not loaded');
      if (!hintsUsed.current.includes(kind)) hintsUsed.current = [...hintsUsed.current, kind];
      return { hint: computeHint(detail.puzzle, solution, placement, kind), hintsUsed: hintsUsed.current };
    },
    [detail, solution]
  );

  const onSolved = useCallback(
    (info: SolvedInfo) => {
      const timeMs = Math.max(1000, msRef.current);
      setDone({ timeMs, moves: info.moves, hints: info.hintsUsed.length });
      journey.end(true, Math.max(100, 1000 - info.hintsUsed.length * 150 - Math.floor(timeMs / 2000)));
      api.solveSpring(springId, info.placement, info.moves, timeMs).catch(() => undefined);
    },
    [springId]
  );

  const givePuff = async (): Promise<void> => {
    setPuffing(true);
    try {
      const res = await api.puff(springId);
      setPuffs(res.puffs);
      setPuffed(true);
      puffSound();
      showToast({ text: 'Steam puff given!', appearance: 'success' });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'The puff drifted away.');
    } finally {
      setPuffing(false);
    }
  };

  if (error) {
    return (
      <div className="empty">
        <p>{error}</p>
        <button type="button" className="btn btn-secondary" onClick={onBack}>
          Back to springs
        </button>
      </div>
    );
  }
  if (!detail) return <p className="empty">Filling the spring...</p>;

  const own = me.username !== null && detail.spring.author === me.username;

  return (
    <>
      <PlayView puzzle={detail.puzzle} wide={wide} hints={hints} onSolved={onSolved} />
      {done && (
        <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="spring-done">
          <div className="sheet result-card">
            <header className="result-head">
              <OnsenMark size={34} />
              <div>
                <h2 id="spring-done">{detail.spring.title} is full of happy guests!</h2>
                <p>
                  Built by u/{detail.spring.author} · <SteamLevel level={detail.spring.difficulty.level} />{' '}
                  {detail.spring.difficulty.label}
                </p>
              </div>
            </header>
            <dl className="stats">
              <div className="stat">
                <dt>Time</dt>
                <dd>{formatDuration(done.timeMs)}</dd>
              </div>
              <div className="stat">
                <dt>Moves</dt>
                <dd>{done.moves}</dd>
              </div>
              <div className="stat">
                <dt>Hints</dt>
                <dd>{done.hints}</dd>
              </div>
            </dl>
            <div className="result-actions">
              {own ? (
                <p className="fine">This is your spring. Others can give it steam puffs.</p>
              ) : !me.loggedIn ? (
                <p className="fine">Log in to give this spring a steam puff.</p>
              ) : (
                <button type="button" className="btn btn-primary" disabled={puffed || puffing} onClick={() => void givePuff()}>
                  {puffed ? (
                    <>
                      <CheckIcon size={18} /> Puffed ({puffs})
                    </>
                  ) : (
                    <>
                      <PuffIcon size={18} /> Give a steam puff ({puffs})
                    </>
                  )}
                </button>
              )}
              <button type="button" className="btn btn-secondary" onClick={onBack}>
                More community springs
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
