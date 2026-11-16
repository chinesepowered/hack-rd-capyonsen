// The wishes, each with an icon and a live state: neutral, satisfied (soft
// check) or broken (gentle red outline). Tapping one lights up its guests.

import { guestById } from '../../shared/cast';
import { POOL_NAME } from '../../shared/layout';
import { wishText, wishTokens, type Wish, type WishStatus } from '../../shared/wishes';
import { AlertIcon, CheckIcon, WishIcon } from '../art/icons';

type Props = {
  wishes: readonly Wish[];
  statuses: readonly WishStatus[];
  active: number | null;
  flagged: number | null;
  onToggle: (index: number) => void;
  /** Two columns when one column of 44 px rows would not fit under the board. */
  columns?: 1 | 2;
};

function WishSentence({ wish }: { wish: Wish }) {
  return (
    <>
      {wishTokens(wish).map((t, i) => {
        if (t.k === 'text') return <span key={i}>{t.text}</span>;
        if (t.k === 'guest') {
          const g = guestById(t.id);
          return (
            <span key={i} className={`wish-guest towel-edge-${g.towel}`}>
              {g.name}
            </span>
          );
        }
        if (t.k === 'pool') {
          return (
            <span key={i} className={`wish-pool wish-pool-${t.id}`}>
              {POOL_NAME[t.id]}
            </span>
          );
        }
        return (
          <span key={i} className="wish-group">
            {t.g.kind === 'towel' && <span className={`swatch towel-${t.g.value}`} aria-hidden="true" />}
            {t.text}
          </span>
        );
      })}
    </>
  );
}

export function WishList({ wishes, statuses, active, flagged, onToggle, columns = 1 }: Props) {
  const done = statuses.filter((s) => s === 'ok').length;
  return (
    <section className={`wishes${columns === 2 ? ' is-two-col' : ''}`} aria-label="Wishes">
      <header className="wishes-head">
        <h2>Wishes</h2>
        <span className="wishes-count" aria-live="polite">
          {done} of {wishes.length} happy
        </span>
      </header>
      <ul className="wish-list">
        {wishes.map((w, i) => {
          const status = statuses[i] ?? 'neutral';
          const label = status === 'ok' ? 'Wish granted' : status === 'broken' ? 'Wish broken' : 'Wish open';
          return (
            <li key={i}>
              <button
                type="button"
                className={`wish wish-${status}${active === i ? ' is-active' : ''}${flagged === i ? ' is-flagged' : ''}`}
                aria-pressed={active === i}
                aria-label={`${wishText(w)} ${label}.`}
                onClick={() => onToggle(i)}
              >
                <span className="wish-icon">
                  <WishIcon type={w.t} size={18} />
                </span>
                <span className="wish-text">
                  <WishSentence wish={w} />
                </span>
                <span className="wish-state" aria-hidden="true">
                  {status === 'ok' && <CheckIcon size={18} />}
                  {status === 'broken' && <AlertIcon size={18} />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
