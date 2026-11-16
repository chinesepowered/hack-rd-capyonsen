// Inline view in the feed: today's pools with the guests waiting beside them,
// the day number, solvers so far, the player's streak, and one button.
// Tap-only and fixed-size so the feed always scrolls past it.

import { useEffect, useState, type MouseEvent } from 'react';
import { context, requestExpandedMode } from '@devvit/web/client';
import type { InitResponse } from '../shared/api';
import { shortDate } from '../shared/dates';
import { formatDuration, ordinal } from '../shared/scoring';
import { FlameIcon, OnsenMark, SteamLevel } from './art/icons';
import { SvgDefs } from './art/SvgDefs';
import { Board } from './game/Board';
import { useBoard } from './game/useBoard';
import { api } from './lib/api';
import { useElementSize } from './lib/hooks';

function MiniBoard({ data }: { data: InitResponse }) {
  const board = useBoard(data.puzzle);
  const [ref, size] = useElementSize<HTMLDivElement>();
  return (
    <div className="inline-board" ref={ref}>
      {size.width > 0 && size.height > 0 && (
        <Board
          puzzle={data.puzzle}
          api={board}
          width={size.width}
          height={size.height}
          interactive={false}
          minSeat={24}
          maxSeat={50}
          labels={false}
        />
      )}
    </div>
  );
}

export function InlineView() {
  const [data, setData] = useState<InitResponse | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api
      .init()
      .then(setData)
      .catch(() => setFailed(true));
  }, []);

  const open = (event: MouseEvent<HTMLButtonElement>): void => {
    requestExpandedMode(event.nativeEvent, 'game');
  };

  const result = data?.progress.result ?? null;
  const streak = data?.me.streak ?? 0;

  return (
    <div className="inline">
      <SvgDefs />
      <header className="inline-head">
        <OnsenMark size={30} />
        <div className="inline-title">
          <h1>Capybara Onsen</h1>
          <p>
            {data ? (
              <>
                {data.post.kind === 'daily' ? `#${data.post.number} · ` : ''}
                {shortDate(data.post.dateKey)} · <SteamLevel level={data.post.difficulty.level} />{' '}
                {data.post.difficulty.label}
              </>
            ) : (
              'A daily logic spring'
            )}
          </p>
        </div>
      </header>

      {data ? <MiniBoard data={data} /> : <div className="inline-board inline-placeholder" aria-hidden="true" />}

      <p className="inline-desc">
        {data?.post.springTitle && data.post.builtBy ? (
          <>
            <strong>{data.post.springTitle}</strong>, built by u/{data.post.builtBy}
          </>
        ) : (
          'Seat every capybara so all their wishes come true.'
        )}
      </p>

      <div className="inline-stats" aria-live="polite">
        {failed && <span>The onsen is closed for cleaning. Try again soon.</span>}
        {data && (
          <>
            <span>
              <strong>{data.solvers}</strong> soaked so far
            </span>
            {streak > 0 && (
              <span className="inline-streak">
                <FlameIcon size={16} /> {streak}-day streak
              </span>
            )}
            {!data.me.loggedIn && <span>Playable without an account</span>}
            {result && (
              <span>
                You: {formatDuration(result.timeMs)}
                {result.rank !== null ? `, ${ordinal(result.rank)}` : ''}
              </span>
            )}
          </>
        )}
      </div>

      <button type="button" className="btn btn-primary btn-big" onClick={open} disabled={!data && !failed}>
        {result ? 'See your soak' : 'Open the onsen'}
      </button>
      <p className="sr-only">Signed in as {context.username ?? 'a guest'}.</p>
    </div>
  );
}
