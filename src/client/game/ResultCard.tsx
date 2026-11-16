// The one end screen: time, moves, hints, rank, streak, the share line, and
// separate, clearly labeled buttons for commenting and subscribing.

import { useState } from 'react';
import { navigateTo, showToast } from '@devvit/web/client';
import type { ClockInfo, MeInfo, PostInfo, ResultInfo } from '../../shared/api';
import { formatDuration, hintsPhrase, ordinal } from '../../shared/scoring';
import { BuildIcon, ClockIcon, FlameIcon, LanternIcon, OnsenMark, PawIcon, RankIcon, SpringsIcon } from '../art/icons';
import { formatCountdown, useCountdown } from '../lib/hooks';

type Props = {
  post: PostInfo;
  result: ResultInfo;
  me: MeInfo;
  clock: ClockInfo;
  /** Server time minus local time, measured when the post loaded. */
  skewMs: number;
  subredditName: string;
  countsForStreak: boolean;
  /** Posts the share line as a comment; resolves to the comment's URL. */
  onComment: () => Promise<string | null>;
  onSubscribe: () => Promise<void>;
  onLogin: () => void;
  onSprings: () => void;
  onBuild: () => void;
  onClose: () => void;
};

export function ResultCard(props: Props) {
  const { post, result, me, clock, subredditName, countsForStreak } = props;
  const [commenting, setCommenting] = useState(false);
  const [commented, setCommented] = useState(result.commented);
  const [commentUrl, setCommentUrl] = useState<string | null>(null);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribed, setSubscribed] = useState(me.subscribed);
  const left = useCountdown(clock.nextResetAt, props.skewMs);

  const rankText =
    result.rank !== null
      ? `${ordinal(result.rank)} of ${result.solvers}`
      : result.wouldRank !== null
        ? `Would be ${ordinal(result.wouldRank)}`
        : 'Unranked';
  const rankSub =
    result.rank !== null
      ? result.rank === 1 && result.solvers === 1
        ? 'First soak today!'
        : `Top ${result.topPercent ?? 100}%`
      : 'Log in to join the board';

  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(result.shareLine);
      showToast({ text: 'Result copied', appearance: 'success' });
    } catch {
      showToast('Copy did not work here. You can still comment it.');
    }
  };

  const comment = async (): Promise<void> => {
    setCommenting(true);
    try {
      setCommentUrl(await props.onComment());
      setCommented(true);
    } finally {
      setCommenting(false);
    }
  };

  const subscribe = async (): Promise<void> => {
    setSubscribing(true);
    try {
      await props.onSubscribe();
      setSubscribed(true);
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="result-title">
      <div className="sheet result-card">
        <header className="result-head">
          <OnsenMark size={34} />
          <div>
            <h2 id="result-title">Everyone is soaking happily!</h2>
            <p>
              {post.label} · {post.weekday}
              {post.builtBy ? ` · built by u/${post.builtBy}` : ''}
            </p>
          </div>
        </header>

        <dl className="stats">
          <div className="stat">
            <dt>
              <ClockIcon size={16} /> Time
            </dt>
            <dd>{formatDuration(result.timeMs)}</dd>
          </div>
          <div className="stat">
            <dt>
              <PawIcon size={16} /> Moves
            </dt>
            <dd>{result.moves}</dd>
          </div>
          <div className="stat">
            <dt>
              <LanternIcon size={16} /> Hints
            </dt>
            <dd>{result.hints}</dd>
          </div>
          <div className="stat stat-wide">
            <dt>
              <RankIcon size={16} /> Today's rank
            </dt>
            <dd>
              {rankText}
              <small>{rankSub}</small>
            </dd>
          </div>
          <div className="stat stat-wide">
            <dt>
              <FlameIcon size={16} /> Streak
            </dt>
            <dd>
              {me.loggedIn ? `${result.streak} day${result.streak === 1 ? '' : 's'}` : 'Not saved'}
              <small>
                {!me.loggedIn
                  ? 'Log in to keep your streak'
                  : countsForStreak || result.streakCounted
                    ? `Best ${Math.max(result.best, result.streak)}`
                    : "Only today's spring counts"}
              </small>
            </dd>
          </div>
        </dl>

        {result.flair && <p className="flair-note">Your flair here now reads {result.flair}</p>}

        <div className="share">
          <code className="share-line">{result.shareLine}</code>
          <button type="button" className="btn btn-ghost btn-small" onClick={() => void copy()}>
            Copy
          </button>
        </div>

        <div className="result-actions">
          {me.loggedIn ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={commented || commenting}
                onClick={() => void comment()}
              >
                {commented ? 'Result commented' : commenting ? 'Commenting...' : `Comment my result as u/${me.username ?? 'you'}`}
              </button>
              {!commented && <p className="fine">Posts the line above as a reply in this post's comments, from your account.</p>}
              {commentUrl && (
                <button type="button" className="link-btn" onClick={() => navigateTo(commentUrl)}>
                  See your comment
                </button>
              )}
              {!subscribed && (
                <button type="button" className="btn btn-secondary" disabled={subscribing} onClick={() => void subscribe()}>
                  {subscribing ? 'Subscribing...' : `Subscribe to r/${subredditName} for tomorrow's spring`}
                </button>
              )}
            </>
          ) : (
            <>
              <button type="button" className="btn btn-primary" onClick={props.onLogin}>
                Log in to keep your streak
              </button>
              <p className="fine">Your result is saved on this device and added to your account after you log in.</p>
            </>
          )}
        </div>

        <p className="countdown" aria-live="off">
          Next spring opens in <strong>{formatCountdown(left)}</strong>
        </p>

        <nav className="result-links" aria-label="More to do">
          <button type="button" className="link-btn" onClick={props.onSprings}>
            <SpringsIcon size={18} /> Community springs
          </button>
          <button type="button" className="link-btn" onClick={props.onBuild}>
            <BuildIcon size={18} /> Build a spring
          </button>
          <button type="button" className="link-btn" onClick={props.onClose}>
            See the onsen
          </button>
        </nav>
        <p className="sr-only">
          Solved in {formatDuration(result.timeMs)} with {hintsPhrase(result.hints)}.
        </p>
      </div>
    </div>
  );
}
